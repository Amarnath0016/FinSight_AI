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

const PRIMARY_DATE_ALIASES = new Set([
  "date",
  "transactiondate",
  "txdate",
  "txndate",
  "time",
]);

const BALANCE_ALIASES = new Set([
  "balance",
  "closingbalance",
  "availablebalance",
  "runningbalance",
  "openingbalance",
  "bal",
]);

const REFERENCE_ALIASES = new Set([
  "chqrefno",
  "chqno",
  "chequeno",
  "refno",
  "referenceno",
  "referencenumber",
  "utr",
  "txnid",
  "transactionid",
  "instrumentno",
]);

// Canonical merchant dictionary (ordered longest-first when matching)
const KNOWN_MERCHANTS = [
  { pattern: /\bcafe\s+coffee\s+day\b/i, name: "Cafe Coffee Day" },
  { pattern: /\bapollo\s+pharmacy\b/i, name: "Apollo Pharmacy" },
  { pattern: /\bbajaj\s+finserv\b/i, name: "Bajaj Finserv" },
  { pattern: /\bamazon\s+pay\b/i, name: "Amazon Pay" },
  { pattern: /\bbook\s*my\s*show\b|\bbookmyshow\b/i, name: "BookMyShow" },
  { pattern: /\bcult[\s.]*fit\b|\bcultfit\b/i, name: "Cult.fit" },
  { pattern: /\bbig\s*basket\b|\bbigbasket\b/i, name: "BigBasket" },
  { pattern: /\bd[\s-]*mart\b|\bdmart\b/i, name: "D-Mart" },
  { pattern: /\bbharat\s+petroleum\b|\bbpcl\b/i, name: "BPCL" },
  { pattern: /\bindian\s+oil\b|\biocl\b/i, name: "IOCL" },
  { pattern: /\bhindustan\s+petroleum\b|\bhpcl\b/i, name: "HPCL" },
  { pattern: /\bbses\s+rajdhani\b|\bbses\b/i, name: "BSES" },
  { pattern: /\bswiggy\b/i, name: "Swiggy" },
  { pattern: /\bzomato\b/i, name: "Zomato" },
  { pattern: /\bblinkit\b/i, name: "Blinkit" },
  { pattern: /\bzepto\b/i, name: "Zepto" },
  { pattern: /\binstamart\b/i, name: "Instamart" },
  { pattern: /\buber\b/i, name: "Uber" },
  { pattern: /\bola\b/i, name: "Ola" },
  { pattern: /\brapido\b/i, name: "Rapido" },
  { pattern: /\birctc\b/i, name: "IRCTC" },
  { pattern: /\bnetflix\b/i, name: "Netflix" },
  { pattern: /\bspotify\b/i, name: "Spotify" },
  { pattern: /\bhotstar\b/i, name: "Hotstar" },
  { pattern: /\bairtel\b/i, name: "Airtel" },
  { pattern: /\bjio\b/i, name: "Jio" },
  { pattern: /\bamazon\b/i, name: "Amazon" },
  { pattern: /\bflipkart\b/i, name: "Flipkart" },
  { pattern: /\bmyntra\b/i, name: "Myntra" },
  { pattern: /\bzerodha\b/i, name: "Zerodha" },
  { pattern: /\bgroww\b/i, name: "Groww" },
  { pattern: /\b1mg\b/i, name: "1mg" },
  { pattern: /\bpharmeasy\b/i, name: "PharmEasy" },
  { pattern: /\bnykaa\b/i, name: "Nykaa" },
  { pattern: /\bpvr\b/i, name: "PVR" },
  { pattern: /\binfosys\b/i, name: "Infosys" },
  { pattern: /\btcs\b/i, name: "TCS" },
  { pattern: /\bwipro\b/i, name: "Wipro" },
  { pattern: /\bhdfc\b/i, name: "HDFC" },
  { pattern: /\bicici\b/i, name: "ICICI" },
  { pattern: /\bsbi\b/i, name: "SBI" },
];

const INDIAN_CITY_SUFFIX_REGEX =
  /\s+(?:bangalore|bengaluru|mumbai|delhi|new\s+delhi|hyderabad|chennai|pune|kolkata|kanpur|gurugram|gurgaon|noida|jaipur|ahmedabad|lucknow|kochi|chandigarh)$/i;

const UPPERCASE_WORDS = new Set([
  "EMI",
  "HDFC",
  "ICICI",
  "SBI",
  "TCS",
  "BSES",
  "HPCL",
  "BPCL",
  "IOCL",
  "IRCTC",
  "SIP",
  "ATM",
  "UPI",
  "NEFT",
  "IMPS",
  "POS",
  "ACH",
  "PVT",
  "LTD",
  "DTH",
  "LIC",
  "PPF",
  "NPS",
  "ETF",
  "ELSS",
  "VI",
  "PVR",
  "INV",
]);

const CANONICAL_CASE_WORDS = {
  swiggy: "Swiggy",
  zomato: "Zomato",
  bigbasket: "BigBasket",
  blinkit: "Blinkit",
  zepto: "Zepto",
  dmart: "D-Mart",
  "d-mart": "D-Mart",
  bookmyshow: "BookMyShow",
  cultfit: "Cult.fit",
  "1mg": "1mg",
  pharmeasy: "PharmEasy",
  myntra: "Myntra",
  flipkart: "Flipkart",
  amazon: "Amazon",
  netflix: "Netflix",
  spotify: "Spotify",
  hotstar: "Hotstar",
  zerodha: "Zerodha",
  rapido: "Rapido",
  airtel: "Airtel",
  jio: "Jio",
  uber: "Uber",
  ola: "Ola",
};

const BANK_NARRATION_MARKER_REGEX =
  /(?:^(?:UPI|NEFT|IMPS|RTGS|POS|ACH|BILLPAY|NACH|ECS|ATM\s+WDL|INT\.?PD)\b|[\w.\-]+@[\w.\-]+|\b\d{2,6}[xX*]{4,}\d{2,6}\b)/i;

const DEBT_KEYWORD_REGEX =
  /\b(emi|loans?|credit\s*card\s*(?:payment|bill|repayment)|loan\s*repayment|mortgage)\b/i;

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

function expandTwoDigitYear(yy) {
  return yy <= 69 ? 2000 + yy : 1900 + yy;
}

// Standardize header key variations
function normalizeHeader(header) {
  const clean = String(header || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

  if (
    ["date", "transactiondate", "txdate", "txndate", "valuedate", "time"].includes(clean)
  ) {
    return "date";
  }
  if (
    [
      "title",
      "description",
      "desc",
      "name",
      "narration",
      "particulars",
      "transactionremarks",
      "remarks",
      "details",
      "transactiondetails",
    ].includes(clean)
  ) {
    return "title";
  }
  if (["merchant", "vendor", "store", "payee", "seller"].includes(clean)) return "merchant";
  if (
    ["amount", "sum", "cost", "value", "price", "txnamount", "transactionamount"].includes(clean)
  ) {
    return "amount";
  }
  if (
    [
      "debit",
      "withdrawal",
      "withdrawalamt",
      "dr",
      "debitamt",
      "debitamount",
      "withdrawalamount",
    ].includes(clean)
  ) {
    return "debit";
  }
  if (
    [
      "credit",
      "deposit",
      "depositamt",
      "cr",
      "creditamt",
      "creditamount",
      "depositamount",
    ].includes(clean)
  ) {
    return "credit";
  }
  if (["drcr", "crdr", "indicator", "debitcredit", "drorcr"].includes(clean)) return "drcr";
  if (["type", "transactiontype", "txtype", "txntype"].includes(clean)) return "type";
  if (["category", "tag", "group", "class"].includes(clean)) return "category";
  if (BALANCE_ALIASES.has(clean)) return "balance";
  if (REFERENCE_ALIASES.has(clean)) return "reference";

  return clean;
}

// Convert supported date formats (YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD/MM/YY, DD-MM-YY, DD-MMM-YYYY) to ISO YYYY-MM-DD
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
  const dmy4Match = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy4Match) {
    const day = Number(dmy4Match[1]);
    const month = Number(dmy4Match[2]);
    const year = Number(dmy4Match[3]);
    return formatValidCalendarDate(year, month, day);
  }

  // DD/MM/YY or DD-MM-YY
  const dmy2Match = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2})$/);
  if (dmy2Match) {
    const day = Number(dmy2Match[1]);
    const month = Number(dmy2Match[2]);
    const year = expandTwoDigitYear(Number(dmy2Match[3]));
    return formatValidCalendarDate(year, month, day);
  }

  // Explicit allowlist for named months (e.g. "5-Oct-2026", "05 Oct 2026", "05-Oct-26")
  const namedMonthMatch = trimmed.match(/^(\d{1,2})[\s-]([A-Za-z]{3,9})[\s-](\d{2}|\d{4})$/);
  if (namedMonthMatch) {
    const day = Number(namedMonthMatch[1]);
    const month = MONTH_NAME_MAP[namedMonthMatch[2].toLowerCase()];
    const rawYear = namedMonthMatch[3];
    const year = rawYear.length === 2 ? expandTwoDigitYear(Number(rawYear)) : Number(rawYear);
    if (!month) return null;
    return formatValidCalendarDate(year, month, day);
  }

  return null;
}

function smartTitleCase(text) {
  if (!text) return "";
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const upper = word.toUpperCase();
      if (UPPERCASE_WORDS.has(upper)) return upper;
      const lower = word.toLowerCase();
      if (CANONICAL_CASE_WORDS[lower]) return CANONICAL_CASE_WORDS[lower];
      if (/^d-mart$/i.test(word)) return "D-Mart";
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function cleanNarration(rawNarration) {
  const rawDescription = String(rawNarration || "").trim();
  if (!rawDescription) {
    return { title: "", merchant: "", rawDescription: "" };
  }

  // Handle special bank-generated narrations directly
  if (/^ATM\s+WDL\b|^ATM\s+WITHDRAWAL\b/i.test(rawDescription)) {
    return {
      title: "ATM Withdrawal",
      merchant: "",
      rawDescription,
    };
  }

  if (/^INT\.?\s*PD\b/i.test(rawDescription)) {
    return {
      title: "Interest Paid",
      merchant: "",
      rawDescription,
    };
  }

  if (/^INTEREST\s+CREDITED\b/i.test(rawDescription)) {
    return {
      title: "Interest Credited",
      merchant: "",
      rawDescription,
    };
  }

  let cleaned = rawDescription;

  // Strip common payment channel prefixes (e.g., UPI-, NEFT CR-, IMPS-, POS, ACH D-, BILLPAY)
  cleaned = cleaned.replace(
    /^(?:UPI|NEFT(?:\s+(?:CR|DR))?|IMPS|RTGS|POS|ACH(?:\s+[DC])?|BILLPAY|NACH|ECS)[\s:-]+/i,
    ""
  );

  // Strip intermediary wallet prefixes when followed by a hyphenated payee (e.g. PHONEPE-ELECTRIC PLUMBER)
  cleaned = cleaned.replace(/^(?:PHONEPE|GPAY|PAYTM|BHIM)[\s-]+(?=[A-Z])/i, "");

  // Strip UPI handles (e.g., swiggy@ybl, r.sharma@okhdfc) — do not include '-' so hyphenated delimiters aren't swallowed
  cleaned = cleaned.replace(/\b[\w.]+@[\w.]+\b/gi, " ");

  // Strip masked card numbers (e.g., 4012XXXXXX1234)
  cleaned = cleaned.replace(/\b\d{2,6}[xX*]{4,}\d{2,6}\b/g, " ");

  // Strip alphanumeric bank reference codes like INFY0001234 and long numeric reference numbers (>= 6 digits)
  cleaned = cleaned.replace(/\b[A-Z]{3,6}\d{4,}\b/gi, " ");
  cleaned = cleaned.replace(/\b\d{6,}\b/g, " ");

  // Strip trailing -UPI / /UPI tokens
  cleaned = cleaned.replace(/(?:^|[-/\s])UPI\b/gi, " ");

  // Preserve D-MART hyphenation temporarily before normalizing separators
  cleaned = cleaned.replace(/\bD-MART\b/gi, "DMARTTOKEN");
  cleaned = cleaned.replace(/[-_/|:]+/g, " ");
  cleaned = cleaned.replace(/\bDMARTTOKEN\b/g, "D-Mart");
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  if (!cleaned) {
    cleaned = rawDescription;
  }

  // Detect known merchant first
  let merchant = "";
  for (const entry of KNOWN_MERCHANTS) {
    if (entry.pattern.test(cleaned) || entry.pattern.test(rawDescription)) {
      merchant = entry.name;
      break;
    }
  }

  // Clean trailing corporate / city noise when a known merchant was detected
  let titleText = cleaned;
  if (merchant) {
    // Strip city suffix on POS/store strings (e.g., "BIGBASKET BANGALORE" -> "BigBasket")
    const withoutCity = titleText.replace(INDIAN_CITY_SUFFIX_REGEX, "").trim();
    if (withoutCity) {
      titleText = withoutCity;
    }
    // Strip corporate suffixes like "INDIA PVT LTD", "PVT LTD", "DESIGNS" if title is essentially just merchant + noise
    const simplified = titleText
      .replace(/\b(?:PAY\s+)?INDIA\s+PVT\s+LTD\b/gi, "")
      .replace(/\bPVT\s+LTD\b/gi, "")
      .trim();
    if (simplified) {
      titleText = simplified;
    }
    // For "UBER INDIA" -> "Uber India" or "BigBasket" stays "BigBasket"
  } else {
    // Derive merchant from leading payee segment if hyphenated in original narration
    const segments = rawDescription
      .replace(
        /^(?:UPI|NEFT(?:\s+(?:CR|DR))?|IMPS|RTGS|POS|ACH(?:\s+[DC])?|BILLPAY|NACH|ECS)[\s:-]+/i,
        ""
      )
      .replace(/^(?:PHONEPE|GPAY|PAYTM|BHIM)[\s-]+(?=[A-Z])/i, "")
      .split("-")
      .map((s) => s.trim())
      .filter(
        (s) =>
          s &&
          !/^[\w.]+@[\w.]+$/.test(s) &&
          !/^\d{6,}$/.test(s) &&
          !/^[A-Z]{3,6}\d{4,}$/i.test(s) &&
          !/^UPI$/i.test(s)
      );

    if (segments.length > 0) {
      const candidate = segments[0].replace(/\s+/g, " ").trim();
      if (candidate && !/\b(?:salary|rent|interest)\b/i.test(candidate)) {
        merchant = smartTitleCase(candidate);
      } else if (/\blandlord\b/i.test(candidate)) {
        merchant = smartTitleCase(candidate);
      }
    }
  }

  let title = smartTitleCase(titleText);

  // Clean special case: "Amazon Pay" or "BigBasket" exact casing
  if (merchant === "BigBasket" && /^Bigbasket$/i.test(title)) {
    title = "BigBasket";
  }

  return {
    title: title || rawDescription,
    merchant,
    rawDescription,
  };
}

function normalizeMerchantKey(merchant, title = "") {
  const source = String(merchant || "").trim() || String(title || "").trim();
  if (!source) return "";
  return source
    .toLowerCase()
    .replace(/\b[\w.]+@[\w.]+\b/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isDebtNarration(text) {
  if (!text) return false;
  if (DEBT_KEYWORD_REGEX.test(text)) return true;
  if (/\bach\s*d\b/i.test(text) && /\b(loan|emi|finance|finserv|mortgage|repayment)\b/i.test(text)) {
    return true;
  }
  return false;
}

function parseNumericAmount(rawVal) {
  const str = String(rawVal ?? "").trim();
  if (!str) return { empty: true, value: NaN };
  const cleaned = str.replace(/[^0-9.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") {
    return { empty: false, value: NaN };
  }
  const num = Number(cleaned);
  return { empty: false, value: num };
}

function parseAndValidateCsv(bufferString) {
  let records;
  const columnMapping = {};
  const mappedRoles = new Set();

  try {
    records = parse(bufferString, {
      columns: (headers) => {
        const cleanHeaders = headers.map((h) =>
          String(h || "")
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "")
        );
        const hasPrimaryDate = cleanHeaders.some((c) => PRIMARY_DATE_ALIASES.has(c));

        return headers.map((rawHeader, idx) => {
          const clean = cleanHeaders[idx];
          let role = normalizeHeader(rawHeader);

          // Ignore Value Date when a primary Date column already exists
          if (clean === "valuedate" && hasPrimaryDate) {
            role = `_ignored_valueDate_${idx}`;
          } else if (role === "balance" || role === "reference") {
            if (!columnMapping[role]) {
              columnMapping[role] = String(rawHeader).trim();
            }
            role = `_ignored_${role}_${idx}`;
          } else if (mappedRoles.has(role)) {
            role = `_ignored_dup_${role}_${idx}`;
          } else {
            mappedRoles.add(role);
            columnMapping[role] = String(rawHeader).trim();
          }

          return role;
        });
      },
      skip_empty_lines: true,
      trim: true,
    });
  } catch (parseError) {
    throw new Error(`CSV Parsing failed: ${parseError.message}`);
  }

  const hasDebit = mappedRoles.has("debit");
  const hasCredit = mappedRoles.has("credit");
  const hasAmount = mappedRoles.has("amount");
  const hasType = mappedRoles.has("type");
  const hasDrCr = mappedRoles.has("drcr");

  let detectedFormat = "template";
  if (hasDebit || hasCredit) {
    detectedFormat = "debit-credit-columns";
  } else if (!hasType && !hasDebit && !hasCredit && hasAmount && hasDrCr) {
    detectedFormat = "dr-cr-indicator";
  } else if (!hasType && !hasDebit && !hasCredit && !hasDrCr && hasAmount) {
    detectedFormat = "signed-amount";
  }

  if (!records || records.length === 0) {
    return {
      totalRows: 0,
      validTransactions: [],
      invalidRows: [],
      duplicateCount: 0,
      detectedFormat,
      columnMapping,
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
    const rawTitleSource = row.title || row.description || row.merchant;
    const rawExplicitMerchant = row.merchant || "";
    const rawNarrationStr =
      typeof rawTitleSource === "string" ? rawTitleSource.trim() : "";

    let title = "";
    let merchant = String(rawExplicitMerchant || "").trim();
    let rawDescription;

    const shouldCleanNarration =
      detectedFormat !== "template" || BANK_NARRATION_MARKER_REGEX.test(rawNarrationStr);

    if (!rawNarrationStr) {
      errors.push("Missing or empty transaction title");
    } else if (shouldCleanNarration) {
      const cleaned = cleanNarration(rawNarrationStr);
      title = cleaned.title;
      if (!merchant) {
        merchant = cleaned.merchant;
      }
      if (detectedFormat !== "template" || cleaned.rawDescription !== title) {
        rawDescription = cleaned.rawDescription;
      }
    } else {
      title = rawNarrationStr;
    }

    if (title && title.length > 150) {
      errors.push("Title exceeds maximum length of 150 characters");
    }

    if (merchant && merchant.length > 150) {
      errors.push("Merchant exceeds maximum length of 150 characters");
    }

    // Amount and Type validation by detectedFormat
    let parsedAmount = NaN;
    let rawType = "";
    let typeExplicitlyProvided = false;

    if (detectedFormat === "debit-credit-columns") {
      const debitParsed = parseNumericAmount(row.debit);
      const creditParsed = parseNumericAmount(row.credit);

      if (!debitParsed.empty && !creditParsed.empty) {
        errors.push("Row has both debit and credit amounts; expected only one");
      } else if (debitParsed.empty && creditParsed.empty) {
        errors.push("Missing debit or credit amount");
      } else if (!debitParsed.empty) {
        parsedAmount = debitParsed.value;
        rawType = "expense";
      } else {
        parsedAmount = creditParsed.value;
        rawType = "income";
      }

      if (
        (errors.length === 0 || (!debitParsed.empty !== !creditParsed.empty)) &&
        (!Number.isFinite(parsedAmount) || parsedAmount <= 0)
      ) {
        errors.push("Amount must be a positive finite number greater than zero");
      } else if (parsedAmount > 1_000_000_000_000) {
        errors.push("Amount exceeds maximum allowed limit (1 trillion)");
      }
    } else if (detectedFormat === "dr-cr-indicator") {
      const amtParsed = parseNumericAmount(row.amount);
      parsedAmount = amtParsed.value;
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        errors.push("Amount must be a positive finite number greater than zero");
      } else if (parsedAmount > 1_000_000_000_000) {
        errors.push("Amount exceeds maximum allowed limit (1 trillion)");
      }

      const indicator = String(row.drcr || "").trim().toLowerCase();
      if (["dr", "d", "debit"].includes(indicator)) {
        rawType = "expense";
      } else if (["cr", "c", "credit"].includes(indicator)) {
        rawType = "income";
      } else {
        errors.push(`Invalid Dr/Cr indicator '${row.drcr}'. Expected 'DR' or 'CR'`);
      }
    } else if (detectedFormat === "signed-amount") {
      const amtParsed = parseNumericAmount(row.amount);
      if (amtParsed.empty || !Number.isFinite(amtParsed.value) || amtParsed.value === 0) {
        errors.push("Amount must be a non-zero finite number");
      } else if (Math.abs(amtParsed.value) > 1_000_000_000_000) {
        errors.push("Amount exceeds maximum allowed limit (1 trillion)");
      } else if (amtParsed.value < 0) {
        rawType = "expense";
        parsedAmount = Math.abs(amtParsed.value);
      } else {
        rawType = "income";
        parsedAmount = amtParsed.value;
      }
    } else {
      // Standard template format: preserve exact existing behavior
      const rawAmount = String(row.amount || "").replace(/[^0-9.-]/g, "");
      parsedAmount = Number(rawAmount);
      if (!rawAmount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
        errors.push("Amount must be a positive finite number greater than zero");
      } else if (parsedAmount > 1_000_000_000_000) {
        errors.push("Amount exceeds maximum allowed limit (1 trillion)");
      }

      rawType = (row.type || "").toLowerCase().trim();
      if (rawType) {
        typeExplicitlyProvided = true;
      }
      if (["emi", "loan", "debt", "repayment"].includes(rawType)) {
        rawType = "debt";
      } else if (!rawType) {
        rawType = "expense";
      }
      if (!["income", "expense", "debt"].includes(rawType)) {
        errors.push(
          `Invalid transaction type '${row.type}'. Expected 'income', 'expense', or 'debt'`
        );
      }
    }

    // Debt keyword classification for inferred outflows in bank statements
    if (
      errors.length === 0 &&
      !typeExplicitlyProvided &&
      rawType === "expense" &&
      isDebtNarration(`${rawNarrationStr} ${title} ${merchant}`)
    ) {
      rawType = "debt";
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
      errors.push(
        `Invalid or unparseable date format: '${row.date}'. Expected YYYY-MM-DD or DD/MM/YYYY`
      );
    }

    if (errors.length > 0) {
      invalidRows.push({
        rowNumber,
        data: row,
        reasons: errors,
      });
      return;
    }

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

    const txObj = {
      title,
      merchant,
      amount,
      type,
      category,
      date,
    };

    if (rawDescription !== undefined) {
      txObj.rawDescription = rawDescription;
    }

    validTransactions.push(txObj);
  });

  return {
    totalRows: records.length,
    validTransactions,
    invalidRows,
    duplicateCount,
    detectedFormat,
    columnMapping,
  };
}

module.exports = {
  normalizeHeader,
  normalizeDate,
  parseAndValidateCsv,
  cleanNarration,
  normalizeMerchantKey,
};
