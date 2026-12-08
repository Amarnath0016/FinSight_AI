const mongoose = require("mongoose");
const Transaction = require("../models/Transaction");
const UserCategoryRule = require("../models/UserCategoryRule");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { transactionSchema, updateTransactionSchema } = require("../validators/transaction.validator");
const { normalizeMerchantKey } = require("../services/csv.service");
const { invalidateUserDerivedData } = require("../services/derivedDataCache.service");

// Helper function backed by Zod schema for test and backward compatibility
function validateTransaction(body = {}) {
  const result = transactionSchema.safeParse(body);
  return result.success;
}

function buildTransactionData(body) {
  const parsed = transactionSchema.safeParse(body);
  if (parsed.success) {
    const data = {
      title: parsed.data.title,
      amount: parsed.data.amount,
      type: parsed.data.type,
      category: parsed.data.category,
      date: parsed.data.date,
    };
    if (parsed.data.merchant) {
      data.merchant = parsed.data.merchant;
    }
    return data;
  }

  // Fallback if called with raw object in legacy tests
  const data = {
    title: typeof body.title === "string" ? body.title.trim() : "",
    amount: Number(body.amount),
    type: body.type,
    category: typeof body.category === "string" ? body.category.trim() : "",
    date: body.date,
  };
  if (body.merchant) {
    data.merchant = String(body.merchant).trim();
  }
  return data;
}

// GET /api/transactions (User-scoped with filtering, sorting, and pagination)
const getTransactions = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { page, limit, sortBy, order, search, from, to, category, type } = req.query;

  const query = { userId };

  // Filter by transaction type (income, expense, debt)
  if (type && ["income", "expense", "debt"].includes(type.toLowerCase())) {
    query.type = type.toLowerCase();
  }

  // Filter by category
  if (category && category !== "all") {
    const escapedCat = String(category).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.category = { $regex: new RegExp(`^${escapedCat}$`, "i") };
  }

  // Date range filtering (from, to in YYYY-MM-DD format)
  if (from || to) {
    query.date = {};
    if (from) query.date.$gte = String(from).trim();
    if (to) query.date.$lte = String(to).trim();
  }

  // Free-text search on title, merchant, or category
  if (search && String(search).trim()) {
    const escapedSearch = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const searchRegex = new RegExp(escapedSearch, "i");
    query.$or = [
      { title: searchRegex },
      { merchant: searchRegex },
      { category: searchRegex },
    ];
  }

  // Sort configuration
  const validSortFields = ["date", "amount", "title", "category", "merchant", "type", "createdAt"];
  const sortField = validSortFields.includes(sortBy) ? sortBy : "date";
  const sortDirection = order && String(order).toLowerCase() === "asc" ? 1 : -1;
  const sortObj = { [sortField]: sortDirection };
  if (sortField !== "createdAt") {
    sortObj.createdAt = -1;
  }

  const total = await Transaction.countDocuments(query);

  let transactions;
  let pageNum = Math.max(1, parseInt(page, 10) || 1);
  let limitNum;
  let totalPages;

  if (limit === "all") {
    transactions = await Transaction.find(query).sort(sortObj);
    limitNum = total;
    pageNum = 1;
    totalPages = 1;
  } else {
    limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;
    transactions = await Transaction.find(query).sort(sortObj).skip(skip).limit(limitNum);
    totalPages = Math.ceil(total / limitNum) || (total === 0 ? 0 : 1);
  }

  return res.status(200).json({
    success: true,
    count: transactions.length,
    data: transactions,
    meta: {
      total,
      page: pageNum,
      pages: totalPages,
      limit: limitNum,
    },
  });
});

// POST /api/transactions (Associated with authenticated user)
const addTransaction = asyncHandler(async (req, res) => {
  const parseResult = transactionSchema.safeParse(req.body);
  if (!parseResult.success) {
    const issues = parseResult.error.issues || [];
    const errorMsg = issues.map((e) => e.message).join("; ");
    throw ApiError.badRequest(`Please provide valid transaction details: ${errorMsg}`);
  }

  const transactionData = {
    ...parseResult.data,
    userId: req.user.id,
  };

  const transaction = await Transaction.create(transactionData);
  await invalidateUserDerivedData(req.user.id);

  return res.status(201).json({
    success: true,
    data: transaction,
  });
});

// PUT /api/transactions/:id (Owner-only update, IDOR protected)
const updateTransaction = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw ApiError.badRequest("Invalid transaction ID");
  }

  const parseResult = updateTransactionSchema.safeParse(req.body);
  if (!parseResult.success) {
    const issues = parseResult.error.issues || [];
    const errorMsg = issues.map((e) => e.message).join("; ");
    throw ApiError.badRequest(`Please provide valid transaction details: ${errorMsg}`);
  }

  const existing = await Transaction.findOne({
    _id: req.params.id,
    userId: req.user.id,
  }).lean();

  if (!existing) {
    throw ApiError.notFound("Transaction not found");
  }

  const { applyToSimilar, ...updateFields } = parseResult.data;
  const categoryChanged =
    String(existing.category || "").trim() !== String(updateFields.category || "").trim();

  if (categoryChanged) {
    updateFields.categorySource = "user_rule";
    updateFields.categoryConfidence = 1;
  }

  const transaction = await Transaction.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id },
    updateFields,
    {
      returnDocument: "after",
      runValidators: true,
    }
  );

  if (!transaction) {
    throw ApiError.notFound("Transaction not found");
  }

  let updatedSimilarCount = 0;

  if (categoryChanged || applyToSimilar) {
    const merchantKey = normalizeMerchantKey(transaction.merchant, transaction.title);
    if (merchantKey) {
      await UserCategoryRule.findOneAndUpdate(
        { userId: req.user.id, merchantKey },
        { $set: { category: transaction.category } },
        { upsert: true, returnDocument: "after" }
      );

      if (applyToSimilar) {
        const others = await Transaction.find({
          userId: req.user.id,
          _id: { $ne: transaction._id },
        })
          .select("_id merchant title")
          .lean();

        const matchingIds = others
          .filter((tx) => normalizeMerchantKey(tx.merchant, tx.title) === merchantKey)
          .map((tx) => tx._id);

        if (matchingIds.length > 0) {
          const bulkRes = await Transaction.updateMany(
            { _id: { $in: matchingIds }, userId: req.user.id },
            {
              $set: {
                category: transaction.category,
                categorySource: "user_rule",
                categoryConfidence: 1,
              },
            }
          );
          updatedSimilarCount = bulkRes.modifiedCount ?? matchingIds.length;
        }
      }
    }
  }

  await invalidateUserDerivedData(req.user.id);

  return res.status(200).json({
    success: true,
    data: transaction,
    updatedSimilarCount,
  });
});

// DELETE /api/transactions/:id (Owner-only delete, IDOR protected)
const deleteTransaction = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw ApiError.badRequest("Invalid transaction ID");
  }

  const transaction = await Transaction.findOneAndDelete({
    _id: req.params.id,
    userId: req.user.id,
  });

  if (!transaction) {
    throw ApiError.notFound("Transaction not found");
  }

  await invalidateUserDerivedData(req.user.id);

  return res.status(200).json({
    success: true,
    message: "Transaction deleted successfully",
  });
});

// PATCH /api/transactions/:id/anomaly-feedback (Mark transaction as normal / give feedback, IDOR protected)
const updateAnomalyFeedback = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw ApiError.badRequest("Invalid transaction ID");
  }

  const { feedback = "marked_normal" } = req.body || {};

  const transaction = await Transaction.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id },
    {
      $set: {
        isAnomaly: false,
        anomalyFeedback: String(feedback).trim() || "marked_normal",
        anomalyReason: "Marked as normal by user",
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    }
  );

  if (!transaction) {
    throw ApiError.notFound("Transaction not found");
  }

  return res.status(200).json({
    success: true,
    message: "Transaction marked as normal",
    data: transaction,
  });
});

module.exports = {
  validateTransaction,
  buildTransactionData,
  getTransactions,
  addTransaction,
  updateTransaction,
  deleteTransaction,
  updateAnomalyFeedback,
};
