const mongoose = require("mongoose");
const Goal = require("../models/Goal");
const Transaction = require("../models/Transaction");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { computeFinancialFeatures } = require("../services/featureEngineering.service");
const { evaluateGoalProgress } = require("../services/goal.service");
const { normalizeDate } = require("../services/csv.service");

function validateGoalPayload(body = {}) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const targetAmount = Number(body.targetAmount);
  const savedSoFar =
    body.savedSoFar === undefined || body.savedSoFar === null || body.savedSoFar === ""
      ? 0
      : Number(body.savedSoFar);
  const rawDate = typeof body.targetDate === "string" ? body.targetDate.trim() : "";
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? normalizeDate(rawDate) : null;

  if (!name || name.length > 120) {
    return { error: "Goal name is required and must be 120 characters or fewer" };
  }
  if (!Number.isFinite(targetAmount) || targetAmount <= 0 || targetAmount > 1_000_000_000_000) {
    return { error: "Target amount must be a positive finite number" };
  }
  if (!Number.isFinite(savedSoFar) || savedSoFar < 0 || savedSoFar > 1_000_000_000_000) {
    return { error: "Saved so far must be a non-negative finite number" };
  }
  if (!validDate) {
    return { error: "Target date must be a valid calendar date in YYYY-MM-DD format" };
  }

  return {
    data: {
      name,
      targetAmount: Number(targetAmount.toFixed(2)),
      savedSoFar: Number(savedSoFar.toFixed(2)),
      targetDate: validDate,
    },
  };
}

// GET /api/goals
const getGoals = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const [goals, transactions] = await Promise.all([
    Goal.find({ userId }).sort({ createdAt: -1 }).lean(),
    Transaction.find({ userId }).lean(),
  ]);

  const features = computeFinancialFeatures(transactions);
  const hasIncomeData = Boolean(
    features.transactionCount > 0 && Number(features.totalIncome) > 0
  );
  const averageMonthlySurplus = hasIncomeData
    ? Number((features.monthlySavings || 0).toFixed(2))
    : null;

  const enrichedGoals = goals.map((goal) => evaluateGoalProgress(goal, features));

  return res.status(200).json({
    success: true,
    count: enrichedGoals.length,
    hasIncomeData,
    averageMonthlySurplus,
    data: enrichedGoals,
  });
});

// POST /api/goals
const createGoal = asyncHandler(async (req, res) => {
  const { error, data } = validateGoalPayload(req.body);
  if (error) {
    throw ApiError.badRequest(error);
  }

  const userId = req.user.id;
  const [goal, transactions] = await Promise.all([
    Goal.create({ ...data, userId }),
    Transaction.find({ userId }).lean(),
  ]);

  const features = computeFinancialFeatures(transactions);
  const enriched = evaluateGoalProgress(goal.toObject(), features);

  return res.status(201).json({
    success: true,
    data: enriched,
  });
});

// PUT /api/goals/:id
const updateGoal = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw ApiError.badRequest("Invalid goal ID");
  }

  const { error, data } = validateGoalPayload(req.body);
  if (error) {
    throw ApiError.badRequest(error);
  }

  const userId = req.user.id;
  const goal = await Goal.findOneAndUpdate(
    { _id: req.params.id, userId },
    data,
    { returnDocument: "after", runValidators: true }
  ).lean();

  if (!goal) {
    throw ApiError.notFound("Goal not found");
  }

  const transactions = await Transaction.find({ userId }).lean();
  const features = computeFinancialFeatures(transactions);

  return res.status(200).json({
    success: true,
    data: evaluateGoalProgress(goal, features),
  });
});

// DELETE /api/goals/:id
const deleteGoal = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw ApiError.badRequest("Invalid goal ID");
  }

  const goal = await Goal.findOneAndDelete({
    _id: req.params.id,
    userId: req.user.id,
  });

  if (!goal) {
    throw ApiError.notFound("Goal not found");
  }

  return res.status(200).json({
    success: true,
    message: "Goal deleted successfully",
    id: req.params.id,
  });
});

module.exports = {
  getGoals,
  createGoal,
  updateGoal,
  deleteGoal,
};
