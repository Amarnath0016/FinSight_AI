const { parse } = require("csv-parse/sync");

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const MONTH_NAME_MAP = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function formatValidCalendarDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Standardize header key variations
function normalizeHeader(header) {
  const clean = String(header || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  if (["date", "transactiondate", "txdate", "time"].includes(clean)) return "date";
  if (["title", "description", "desc", "name"].includes(clean)) return "title";
  if (["merchant", "vendor", "store", "payee", "seller"].includes(clean)) return "merchant";
  if (["amount", "sum", "cost", "value", "price"].includes(clean)) return "amount";
  if (["type", "transactiontype", "txtype"].includes(clean)) return "type";
  if (["category", "tag", "group", "class"].includes(clean)) return "category";

  return clean;
}

// Convert supported date formats (YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD-MMM-YYYY) to ISO YYYY-MM-DD
function normalizeDate(rawDate) {
  if (!rawDate || typeof rawDate !== "string") return null;
  const trimmed = rawDate.trim();
  if (!trimmed) return null;

  // YYYY-MM-DD (never fall through if well-formed but impossible calendar date)
  if (DATE_REGEX.test(trimmed)) {
    const [year, month, day] = trimmed.split("-").map(Number);
    return formatValidCalendarDate(year, month, day);
  }

  // DD/MM/YYYY or DD-MM-YYYY (never fall through if well-formed but impossible calendar date)
  const dmyMatch = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    return formatValidCalendarDate(year, month, day);
  }

  // Explicit allowlist for named months (e.g. "5-Oct-2026" or "05 Oct 2026")
  const namedMonthMatch = trimmed.match(/^(\d{1,2})[\s-]([A-Za-z]{3,9})[\s-](\d{4})$/);
  if (namedMonthMatch) {
    const day = Number(namedMonthMatch[1]);
    const month = MONTH_NAME_MAP[namedMonthMatch[2].toLowerCase()];
    const year = Number(namedMonthMatch[3]);
    if (!month) return null;
    return formatValidCalendarDate(year, month, day);
  }

  return null;
}

function parseAndValidateCsv(bufferString) {
  let records;
  try {
    records = parse(bufferString, {
      columns: (headers) => headers.map(normalizeHeader),
      skip_empty_lines: true,
      trim: true,
    });
  } catch (parseError) {
    throw new Error(`CSV Parsing failed: ${parseError.message}`);
  }

  if (!records || records.length === 0) {
    return {
      totalRows: 0,
      validTransactions: [],
      invalidRows: [],
      duplicateCount: 0,
    };
  }

  const validTransactions = [];
  const invalidRows = [];
  const seenRowSignatures = new Set();
  let duplicateCount = 0;

  records.forEach((row, index) => {
    const rowNumber = index + 2; // +1 for 0-index, +1 for header line
    const errors = [];

    // Title and Merchant extraction
    const rawTitle = row.title || row.description || row.merchant;
    const rawMerchant = row.merchant || "";
    if (!rawTitle || typeof rawTitle !== "string" || !rawTitle.trim()) {
      errors.push("Missing or empty transaction title");
    } else if (rawTitle.trim().length > 150) {
      errors.push("Title exceeds maximum length of 150 characters");
    }

    if (rawMerchant && String(rawMerchant).trim().length > 150) {
      errors.push("Merchant exceeds maximum length of 150 characters");
    }

    // Amount validation
    const rawAmount = String(row.amount || "").replace(/[^0-9.-]/g, "");
    const parsedAmount = Number(rawAmount);
    if (!rawAmount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      errors.push("Amount must be a positive finite number greater than zero");
    } else if (parsedAmount > 1_000_000_000_000) {
      errors.push("Amount exceeds maximum allowed limit (1 trillion)");
    }

    // Type validation
    let rawType = (row.type || "").toLowerCase().trim();
    if (["emi", "loan", "debt", "repayment"].includes(rawType)) {
      rawType = "debt";
    } else if (!rawType) {
      // Default to expense if not specified
      rawType = "expense";
    }
    if (!["income", "expense", "debt"].includes(rawType)) {
      errors.push(`Invalid transaction type '${row.type}'. Expected 'income', 'expense', or 'debt'`);
    }

    // Category validation
    const rawCategory = row.category || "Uncategorized";
    if (typeof rawCategory !== "string" || !rawCategory.trim()) {
      errors.push("Category must be a non-empty string");
    } else if (rawCategory.trim().length > 100) {
      errors.push("Category exceeds maximum length of 100 characters");
    }

    // Date validation
    const normalizedDate = normalizeDate(row.date);
    if (!normalizedDate) {
      errors.push(`Invalid or unparseable date format: '${row.date}'. Expected YYYY-MM-DD or DD/MM/YYYY`);
    }

    if (errors.length > 0) {
      invalidRows.push({
        rowNumber,
        data: row,
        reasons: errors,
      });
      return;
    }

    const title = rawTitle.trim();
    const merchant = String(rawMerchant || "").trim();
    const category = rawCategory.trim();
    const amount = Number(parsedAmount.toFixed(2));
    const type = rawType;
    const date = normalizedDate;

    // In-file duplicate detection (same date, amount, type, title, category)
    const signature = `${date}|${amount}|${type}|${title.toLowerCase()}|${category.toLowerCase()}`;
    if (seenRowSignatures.has(signature)) {
      duplicateCount++;
      invalidRows.push({
        rowNumber,
        data: row,
        reasons: ["Duplicate transaction detected in this CSV file"],
      });
      return;
    }
    seenRowSignatures.add(signature);

    validTransactions.push({
      title,
      merchant,
      amount,
      type,
      category,
      date,
    });
  });

  return {
    totalRows: records.length,
    validTransactions,
    invalidRows,
    duplicateCount,
  };
}

module.exports = {
  normalizeHeader,
  normalizeDate,
  parseAndValidateCsv,
};
