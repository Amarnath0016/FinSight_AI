const mongoose = require("mongoose");
const Transaction = require("../models/Transaction");
const asyncHandler = require("../utils/asyncHandler");
const {
  computeUserSpendingFeatures,
  requestMlSegmentation,
  requestPcaPoints,
} = require("../services/ml.service");
const { getUserSubscriptions } = require("../services/subscription.service");
const { getUserBudgetPacing } = require("../services/budget.service");

// GET /api/analytics/segmentation
const getUserSegmentation = asyncHandler(async (req, res) => {
  const transactions = await Transaction.find({ userId: req.user.id }).lean();

  if (!transactions || transactions.length === 0) {
    return res.status(200).json({
      success: true,
      hasData: false,
      transactionCount: 0,
      features: null,
      segmentation: null,
      message: "Please record or import transactions to generate your ML spending segment.",
    });
  }

  const features = computeUserSpendingFeatures(transactions);
  const segmentation = await requestMlSegmentation(features);

  return res.status(200).json({
    success: true,
    hasData: true,
    transactionCount: transactions.length,
    features,
    segmentation,
  });
});

// GET /api/analytics/subscriptions
const getSubscriptions = asyncHandler(async (req, res) => {
  const [transactionCount, result] = await Promise.all([
    Transaction.countDocuments({ userId: req.user.id }),
    getUserSubscriptions(req.user.id),
  ]);
  res.status(200).json({
    success: true,
    hasData: transactionCount > 0,
    transactionCount,
    ...result,
  });
});

// GET /api/analytics/budget-pacing
const getBudgetPacing = asyncHandler(async (req, res) => {
  const month = req.query?.month ? String(req.query.month).trim() : null;
  const [transactionCount, result] = await Promise.all([
    Transaction.countDocuments({ userId: req.user.id }),
    getUserBudgetPacing(req.user.id, month),
  ]);
  res.status(200).json({
    success: true,
    hasData: transactionCount > 0,
    transactionCount,
    ...result,
  });
});

// GET /api/analytics/monthly (income / expense / debt / net per month using $match first)
const getMonthlyAnalytics = asyncHandler(async (req, res) => {
  const userIdObj = new mongoose.Types.ObjectId(req.user.id);

  const pipeline = [
    {
      $match: {
        userId: userIdObj,
      },
    },
    {
      $project: {
        month: { $substrCP: ["$date", 0, 7] },
        amount: 1,
        type: 1,
      },
    },
    {
      $group: {
        _id: "$month",
        income: {
          $sum: {
            $cond: [{ $eq: ["$type", "income"] }, "$amount", 0],
          },
        },
        expense: {
          $sum: {
            $cond: [{ $eq: ["$type", "expense"] }, "$amount", 0],
          },
        },
        debt: {
          $sum: {
            $cond: [{ $eq: ["$type", "debt"] }, "$amount", 0],
          },
        },
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        month: "$_id",
        income: { $round: ["$income", 2] },
        expense: { $round: ["$expense", 2] },
        debt: { $round: ["$debt", 2] },
        net: {
          $round: [
            {
              $subtract: ["$income", { $add: ["$expense", "$debt"] }],
            },
            2,
          ],
        },
        count: 1,
      },
    },
    {
      $sort: { month: 1 },
    },
  ];

  const results = await Transaction.aggregate(pipeline);

  return res.status(200).json({
    success: true,
    hasData: results.length > 0,
    count: results.length,
    data: results,
  });
});

// GET /api/analytics/categories (Aggregated breakdown by category using $match first)
const getCategoriesAnalytics = asyncHandler(async (req, res) => {
  const userIdObj = new mongoose.Types.ObjectId(req.user.id);
  const { type, from, to } = req.query;

  const matchQuery = { userId: userIdObj };
  if (type && ["income", "expense", "debt"].includes(type)) {
    matchQuery.type = type;
  } else if (!type || type !== "all") {
    // Default to expenses if not specified
    matchQuery.type = "expense";
  }

  if (from || to) {
    matchQuery.date = {};
    if (from) matchQuery.date.$gte = String(from).trim();
    if (to) matchQuery.date.$lte = String(to).trim();
  }

  const pipeline = [
    { $match: matchQuery },
    {
      $group: {
        _id: "$category",
        totalAmount: { $sum: "$amount" },
        count: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        category: "$_id",
        totalAmount: { $round: ["$totalAmount", 2] },
        count: 1,
      },
    },
    {
      $sort: { totalAmount: -1 },
    },
  ];

  const results = await Transaction.aggregate(pipeline);

  return res.status(200).json({
    success: true,
    hasData: results.length > 0,
    count: results.length,
    data: results,
  });
});

// GET /api/analytics/top-merchants (Aggregated top merchants by spend using $match first)
const getTopMerchantsAnalytics = asyncHandler(async (req, res) => {
  const userIdObj = new mongoose.Types.ObjectId(req.user.id);
  const limitNum = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));

  const pipeline = [
    {
      $match: {
        userId: userIdObj,
        type: { $in: ["expense", "debt"] },
      },
    },
    {
      $project: {
        merchantName: {
          $cond: [
            {
              $and: [
                { $ne: ["$merchant", null] },
                { $ne: ["$merchant", ""] },
              ],
            },
            "$merchant",
            "$title",
          ],
        },
        amount: 1,
        category: 1,
        date: 1,
      },
    },
    {
      $group: {
        _id: "$merchantName",
        totalSpent: { $sum: "$amount" },
        transactionCount: { $sum: 1 },
        categories: { $addToSet: "$category" },
        lastTransactionDate: { $max: "$date" },
      },
    },
    {
      $project: {
        _id: 0,
        merchant: "$_id",
        totalSpent: { $round: ["$totalSpent", 2] },
        transactionCount: 1,
        categories: 1,
        lastTransactionDate: 1,
      },
    },
    {
      $sort: { totalSpent: -1 },
    },
    {
      $limit: limitNum,
    },
  ];

  const results = await Transaction.aggregate(pipeline);

  return res.status(200).json({
    success: true,
    hasData: results.length > 0,
    count: results.length,
    data: results,
  });
});

// GET /api/analytics/cluster-pca (Retrieve PCA scatter points, explained variance & cluster metrics)
const getClusterPca = asyncHandler(async (req, res) => {
  const pcaData = await requestPcaPoints();
  return res.status(200).json(pcaData);
});

module.exports = {
  getUserSegmentation,
  getClusterPca,
  getSubscriptions,
  getBudgetPacing,
  getMonthlyAnalytics,
  getCategoriesAnalytics,
  getTopMerchantsAnalytics,
};
