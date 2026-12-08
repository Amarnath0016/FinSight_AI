const crypto = require("crypto");
const Transaction = require("../models/Transaction");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { parseAndValidateCsv } = require("../services/csv.service");
const { validateTransaction } = require("./transactionController");
const { invalidateUserDerivedData } = require("../services/derivedDataCache.service");

// Generates a deterministic hash for duplicate detection: userId + date + amount + title + type
function computeTransactionHash(userId, date, amount, title, type) {
  const normalized = [
    String(userId || ""),
    String(date || "").trim(),
    Number(amount).toFixed(2),
    String(title || "").trim().toLowerCase(),
    String(type || "").trim().toLowerCase(),
  ].join("|");

  return crypto.createHash("sha256").update(normalized).digest("hex");
}

// POST /api/upload/preview
const previewCsv = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw ApiError.badRequest("Please select and upload a CSV file.");
  }

  const csvContent = req.file.buffer.toString("utf-8");
  if (!csvContent.trim()) {
    throw ApiError.badRequest("The uploaded CSV file is empty.");
  }

  const result = parseAndValidateCsv(csvContent);

  // Check against existing transactions in DB for duplicates using deterministic hash
  const existingTransactions = await Transaction.find({
    userId: req.user.id,
  }).select("userId date amount type title");

  const existingSignatures = new Set(
    existingTransactions.map((tx) =>
      computeTransactionHash(tx.userId, tx.date, tx.amount, tx.title, tx.type)
    )
  );

  const flaggedValid = result.validTransactions.map((tx) => {
    const signature = computeTransactionHash(
      req.user.id,
      tx.date,
      tx.amount,
      tx.title,
      tx.type
    );
    return {
      ...tx,
      isExistingDuplicate: existingSignatures.has(signature),
    };
  });

  return res.status(200).json({
    success: true,
    filename: req.file.originalname,
    summary: {
      totalRows: result.totalRows,
      validCount: result.validTransactions.length,
      invalidCount: result.invalidRows.length,
      duplicateCount: result.duplicateCount,
      existingDuplicatesCount: flaggedValid.filter((tx) => tx.isExistingDuplicate).length,
    },
    validTransactions: flaggedValid,
    invalidRows: result.invalidRows,
  });
});

// POST /api/upload/commit
const commitCsv = asyncHandler(async (req, res) => {
  const { transactions } = req.body;

  if (!Array.isArray(transactions) || transactions.length === 0) {
    throw ApiError.badRequest("No valid transactions provided for import.");
  }

  // Retrieve existing user transactions to detect duplicates using deterministic hash
  const existingRecords = await Transaction.find({ userId: req.user.id })
    .select("userId date amount title type")
    .lean();

  const existingHashes = new Set(
    existingRecords.map((tx) =>
      computeTransactionHash(tx.userId, tx.date, tx.amount, tx.title, tx.type)
    )
  );

  const seenInBatchHashes = new Set();
  const toInsert = [];
  let skippedCount = 0;

  for (const item of transactions) {
    if (!validateTransaction(item)) {
      throw ApiError.badRequest(
        `Invalid transaction data encountered: ${item.title || "Untitled"}`
      );
    }

    const rowHash = computeTransactionHash(
      req.user.id,
      item.date,
      item.amount,
      item.title,
      item.type
    );

    if (existingHashes.has(rowHash) || seenInBatchHashes.has(rowHash)) {
      skippedCount++;
    } else {
      seenInBatchHashes.add(rowHash);
      toInsert.push({
        title: item.title.trim(),
        amount: Number(item.amount),
        type: item.type,
        category: item.category.trim(),
        merchant: item.merchant ? String(item.merchant).trim() : "",
        date: item.date,
        userId: req.user.id,
      });
    }
  }

  let insertedCount = 0;
  if (toInsert.length > 0) {
    const inserted = await Transaction.insertMany(toInsert, { ordered: false });
    insertedCount = inserted.length;
  }

  if (insertedCount > 0) {
    await invalidateUserDerivedData(req.user.id);
  }

  return res.status(200).json({
    success: true,
    message: `Import processed: ${insertedCount} inserted, ${skippedCount} skipped.`,
    insertedCount,
    skippedCount,
    counts: {
      inserted: insertedCount,
      skipped: skippedCount,
    },
  });
});

module.exports = {
  computeTransactionHash,
  previewCsv,
  commitCsv,
};
