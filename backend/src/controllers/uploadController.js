const crypto = require("crypto");
const Transaction = require("../models/Transaction");
const UserCategoryRule = require("../models/UserCategoryRule");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { parseAndValidateCsv, normalizeMerchantKey } = require("../services/csv.service");
const { categorizeTransactions } = require("../services/categorization.service");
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

  // Run layered auto-categorization (user rules -> keyword rules -> ML -> Uncategorized)
  const categorizedValid = await categorizeTransactions(result.validTransactions, {
    userId: req.user.id,
  });

  // Check against existing transactions in DB for duplicates using deterministic hash
  const existingTransactions = await Transaction.find({
    userId: req.user.id,
  }).select("userId date amount type title");

  const existingSignatures = new Set(
    existingTransactions.map((tx) =>
      computeTransactionHash(tx.userId, tx.date, tx.amount, tx.title, tx.type)
    )
  );

  const flaggedValid = categorizedValid.map((tx) => {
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
    detectedFormat: result.detectedFormat,
    columnMapping: result.columnMapping,
    summary: {
      totalRows: result.totalRows,
      validCount: categorizedValid.length,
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
  const editedRuleOps = [];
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
      const validSource = ["csv", "user_rule", "rule", "ml", "default"].includes(
        item.categorySource
      )
        ? item.categorySource
        : "csv";
      const parsedConfidence =
        item.categoryConfidence !== undefined &&
        item.categoryConfidence !== null &&
        Number.isFinite(Number(item.categoryConfidence))
          ? Math.min(1, Math.max(0, Number(item.categoryConfidence)))
          : null;

      toInsert.push({
        title: item.title.trim(),
        amount: Number(item.amount),
        type: item.type,
        category: item.category.trim(),
        merchant: item.merchant ? String(item.merchant).trim() : "",
        rawDescription: item.rawDescription ? String(item.rawDescription).trim() : "",
        categorySource: validSource,
        categoryConfidence: parsedConfidence,
        date: item.date,
        userId: req.user.id,
      });

      if (item.categoryEdited) {
        const merchantKey = normalizeMerchantKey(item.merchant, item.title);
        if (merchantKey) {
          editedRuleOps.push({
            updateOne: {
              filter: { userId: req.user.id, merchantKey },
              update: { $set: { category: item.category.trim() } },
              upsert: true,
            },
          });
        }
      }
    }
  }

  let insertedCount = 0;
  if (toInsert.length > 0) {
    const inserted = await Transaction.insertMany(toInsert, { ordered: false });
    insertedCount = inserted.length;
  }

  if (editedRuleOps.length > 0) {
    await UserCategoryRule.bulkWrite(editedRuleOps);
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
