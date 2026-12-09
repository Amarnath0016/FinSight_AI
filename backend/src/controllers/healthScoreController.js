const Transaction = require("../models/Transaction");
const HealthScore = require("../models/HealthScore");
const FinancialProfile = require("../models/FinancialProfile");
const asyncHandler = require("../utils/asyncHandler");
const { computeFinancialFeatures } = require("../services/featureEngineering.service");
const { computeHealthScore } = require("../services/healthScore.service");

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

// GET /api/health-score (Calculate, cache in FinancialProfile, store in HealthScore, return)
const getHealthScore = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const requestedMonth =
    req.query?.month && MONTH_REGEX.test(String(req.query.month).trim())
      ? String(req.query.month).trim()
      : null;

  if (requestedMonth) {
    const monthTransactions = await Transaction.find({
      userId,
      date: { $regex: new RegExp(`^${requestedMonth}-`) },
    }).lean();

    if (!monthTransactions || monthTransactions.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          hasData: false,
          month: requestedMonth,
          score: null,
          label: null,
          components: [],
          improvementTips: [],
          transactionCount: 0,
        },
      });
    }

    const features = computeFinancialFeatures(monthTransactions);
    const healthResult = computeHealthScore(features);

    return res.status(200).json({
      success: true,
      data: {
        hasData: true,
        month: requestedMonth,
        score: healthResult.totalScore,
        label: healthResult.label,
        formulaVersion: healthResult.formulaVersion,
        components: healthResult.components,
        features,
        explanation: healthResult.explanation,
        improvementTips: healthResult.improvementTips,
        transactionCount: monthTransactions.length,
      },
    });
  }

  // 1. Fetch user transactions
  const transactions = await Transaction.find({ userId }).lean();

  if (!transactions || transactions.length === 0) {
    return res.status(200).json({
      success: true,
      data: {
        hasData: false,
        score: null,
        label: null,
        components: [],
        improvementTips: [],
        transactionCount: 0,
      },
    });
  }

  // 2. Extract features
  const features = computeFinancialFeatures(transactions);

  // 3. Compute score and component breakdown
  const healthResult = computeHealthScore(features);

  // 4. Cache features in FinancialProfile for the current monthly period
  const currentPeriod = new Date().toISOString().slice(0, 7);
  await FinancialProfile.findOneAndUpdate(
    { userId, period: currentPeriod },
    {
      userId,
      period: currentPeriod,
      features,
      calculatedAt: new Date(),
    },
    { upsert: true, returnDocument: 'after' }
  );

  // 5. Store snapshot in HealthScore model only if changed from latest snapshot
  const latestSnapshot = await HealthScore.findOne({ userId })
    .sort({ createdAt: -1 })
    .lean();

  const isDuplicateSnapshot =
    latestSnapshot &&
    latestSnapshot.totalScore === healthResult.totalScore &&
    latestSnapshot.formulaVersion === healthResult.formulaVersion &&
    JSON.stringify(latestSnapshot.components || []) ===
      JSON.stringify(healthResult.components || []);

  const healthRecord = isDuplicateSnapshot
    ? latestSnapshot
    : await HealthScore.create({
        userId,
        totalScore: healthResult.totalScore,
        components: healthResult.components,
        formulaVersion: healthResult.formulaVersion,
        explanation: healthResult.explanation,
        createdAt: new Date(),
      });

  return res.status(200).json({
    success: true,
    data: {
      hasData: true,
      score: healthResult.totalScore,
      label: healthResult.label,
      formulaVersion: healthResult.formulaVersion,
      components: healthResult.components,
      features,
      explanation: healthResult.explanation,
      improvementTips: healthResult.improvementTips,
      calculatedAt: healthRecord.createdAt,
      transactionCount: transactions.length,
    },
  });
});

// GET /api/health-score/history (Retrieve user's historical score trajectory)
const getHealthScoreHistory = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const history = await HealthScore.find({ userId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return res.status(200).json({
    success: true,
    count: history.length,
    data: history,
  });
});

module.exports = {
  getHealthScore,
  getHealthScoreHistory,
};
