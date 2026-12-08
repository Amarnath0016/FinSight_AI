const asyncHandler = require("../utils/asyncHandler");
const Transaction = require("../models/Transaction");
const ModelResult = require("../models/ModelResult");
const { computeFinancialFeatures } = require("../services/featureEngineering.service");
const { computeTransactionFingerprint } = require("../services/derivedDataCache.service");
const {
  DISCRETIONARY_CATEGORIES,
  requestRiskClassification,
  requestRiskModelInfo,
  requestAnomalyDetection,
  requestSpendingForecast,
} = require("../services/ml.service");

const EMPTY_RISK_DATA = Object.freeze({
  hasData: false,
  predicted_class: null,
  risk_score: null,
  probabilities: null,
  has_transactions: false,
  total_transactions: 0,
});

/**
 * Extracts and normalizes the 5 risk features from user transactions.
 */
function extractRiskFeaturesFromTransactions(transactions = []) {
  const features = computeFinancialFeatures(transactions);

  let discretionaryRatio = 0.30;
  if (features.totalExpense > 0 && features.categoryPercentages) {
    let discPercent = 0;
    for (const [cat, pct] of Object.entries(features.categoryPercentages)) {
      if (DISCRETIONARY_CATEGORIES.has(String(cat).trim().toLowerCase())) {
        discPercent += pct;
      }
    }
    discretionaryRatio = Number((Math.min(1.0, Math.max(0.0, discPercent / 100))).toFixed(4));
  }

  return {
    rawFeatures: features,
    riskInput: {
      savings_rate: features.savingsRate,
      debt_ratio: features.debtToIncomeRatio,
      emergency_fund_ratio: features.emergencyFundRatio,
      expense_volatility: features.expenseVolatility,
      discretionary_ratio: discretionaryRatio,
    },
  };
}

/**
 * @route   POST /api/ml/risk
 * @desc    Compute risk features from user's transactions, run ML classifier, store in ModelResult
 * @access  Private (JWT protected)
 */
const classifyUserRisk = asyncHandler(async (req, res) => {
  const transactions = await Transaction.find({ userId: req.user.id }).lean();

  if (!transactions || transactions.length === 0) {
    return res.status(200).json({
      success: true,
      data: { ...EMPTY_RISK_DATA },
    });
  }

  const transactionFingerprint = computeTransactionFingerprint(transactions);
  const { riskInput } = extractRiskFeaturesFromTransactions(transactions);

  // Call Python ML Microservice (or resilient fallback)
  const mlOutput = await requestRiskClassification(riskInput);

  // Store in ModelResult collection
  const storedResult = await ModelResult.create({
    userId: req.user.id,
    type: "risk_classification",
    output: {
      hasData: true,
      predicted_class: mlOutput.predicted_class,
      probabilities: mlOutput.probabilities,
      risk_score: mlOutput.risk_score,
      top_contributing_features: mlOutput.top_contributing_features,
      recommendations: mlOutput.recommendations,
      input_features: riskInput,
      has_transactions: true,
      total_transactions: transactions.length,
      transactionFingerprint,
      source: mlOutput.source || "python-ml",
      warning: mlOutput.warning,
    },
    modelVersion: mlOutput.model_version || "risk-v1.0",
  });

  return res.status(200).json({
    success: true,
    data: storedResult.output,
    modelVersion: storedResult.modelVersion,
    createdAt: storedResult.createdAt,
    features: riskInput,
  });
});

/**
 * @route   GET /api/ml/risk
 * @desc    Retrieve the latest risk classification for the authenticated user, or compute fresh
 * @access  Private (JWT protected)
 */
const getLatestUserRisk = asyncHandler(async (req, res) => {
  const transactions = await Transaction.find({ userId: req.user.id }).lean();

  if (!transactions || transactions.length === 0) {
    return res.status(200).json({
      success: true,
      data: { ...EMPTY_RISK_DATA },
      isCached: false,
    });
  }

  const currentFingerprint = computeTransactionFingerprint(transactions);
  const latestResult = await ModelResult.findOne({
    userId: req.user.id,
    type: "risk_classification",
  })
    .sort({ createdAt: -1 })
    .lean();

  const isFreshCache =
    latestResult &&
    latestResult.output?.has_transactions === true &&
    latestResult.output?.transactionFingerprint === currentFingerprint;

  if (isFreshCache && latestResult.output?.source !== "heuristic-fallback") {
    return res.status(200).json({
      success: true,
      data: { hasData: true, ...latestResult.output },
      modelVersion: latestResult.modelVersion,
      createdAt: latestResult.createdAt,
      isCached: true,
    });
  }

  // Recompute dynamically when no valid cache exists, fingerprint changed, or cached result was heuristic fallback
  const { riskInput } = extractRiskFeaturesFromTransactions(transactions);
  const mlOutput = await requestRiskClassification(riskInput);

  if (isFreshCache && mlOutput.source === "heuristic-fallback") {
    return res.status(200).json({
      success: true,
      data: { hasData: true, ...latestResult.output },
      modelVersion: latestResult.modelVersion,
      createdAt: latestResult.createdAt,
      isCached: true,
    });
  }

  const newStored = await ModelResult.create({
    userId: req.user.id,
    type: "risk_classification",
    output: {
      hasData: true,
      predicted_class: mlOutput.predicted_class,
      probabilities: mlOutput.probabilities,
      risk_score: mlOutput.risk_score,
      top_contributing_features: mlOutput.top_contributing_features,
      recommendations: mlOutput.recommendations,
      input_features: riskInput,
      has_transactions: true,
      total_transactions: transactions.length,
      transactionFingerprint: currentFingerprint,
      source: mlOutput.source || "python-ml",
      warning: mlOutput.warning,
    },
    modelVersion: mlOutput.model_version || "risk-v1.0",
  });

  return res.status(200).json({
    success: true,
    data: newStored.output,
    modelVersion: newStored.modelVersion,
    createdAt: newStored.createdAt,
    isCached: false,
  });
});

/**
 * @route   GET /api/ml/risk/model-info
 * @desc    Retrieve risk classifier model diagnostics, confusion matrix, ROC-AUC, and feature importances
 * @access  Private (JWT protected)
 */
const getRiskModelDiagnostics = asyncHandler(async (req, res) => {
  const diagnostics = await requestRiskModelInfo();
  return res.status(200).json(diagnostics);
});

/**
 * @route   POST /api/ml/anomalies
 * @desc    Reads user transactions, runs anomaly detection (IsolationForest or ZScore fallback),
 *          and updates isAnomaly, anomalyScore, anomalyReason on Transaction records.
 * @access  Private (JWT protected)
 */
const detectUserAnomalies = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const transactions = await Transaction.find({ userId }).lean();

  if (!transactions || transactions.length === 0) {
    return res.status(200).json({
      success: true,
      hasData: false,
      count: 0,
      total_analyzed: 0,
      anomalies: [],
      method: "None",
      message: "No transactions found to analyze.",
    });
  }

  const txPayload = transactions.map((tx) => ({
    id: tx._id.toString(),
    amount: tx.amount,
    category: tx.category,
    date: tx.date,
    merchant: tx.merchant || "",
    title: tx.title || "",
    type: tx.type || "expense",
  }));

  const mlResult = await requestAnomalyDetection(txPayload);

  const flaggedMap = new Map();
  for (const item of mlResult.flagged_transactions || []) {
    flaggedMap.set(String(item.id), item);
  }

  // Update transactions in DB while respecting user feedback
  const bulkOps = [];
  for (const tx of transactions) {
    const txIdStr = tx._id.toString();
    const isMarkedNormal = tx.anomalyFeedback === "marked_normal";

    if (flaggedMap.has(txIdStr) && !isMarkedNormal) {
      const flaggedInfo = flaggedMap.get(txIdStr);
      bulkOps.push({
        updateOne: {
          filter: { _id: tx._id, userId },
          update: {
            $set: {
              isAnomaly: true,
              anomalyScore: flaggedInfo.anomaly_score,
              anomalyReason: flaggedInfo.reason,
            },
          },
        },
      });
    } else if (!isMarkedNormal && tx.isAnomaly) {
      bulkOps.push({
        updateOne: {
          filter: { _id: tx._id, userId },
          update: {
            $set: {
              isAnomaly: false,
              anomalyScore: 0,
              anomalyReason: "",
            },
          },
        },
      });
    }
  }

  if (bulkOps.length > 0) {
    await Transaction.bulkWrite(bulkOps);
  }

  // Return currently flagged anomalies
  const currentFlagged = await Transaction.find({
    userId,
    isAnomaly: true,
  }).sort({ date: -1, anomalyScore: -1 }).lean();

  return res.status(200).json({
    success: true,
    hasData: true,
    method: mlResult.method || "IsolationForest",
    total_analyzed: transactions.length,
    count: currentFlagged.length,
    anomalies: currentFlagged,
    source: mlResult.source || "python-ml",
    warning: mlResult.warning,
  });
});

/**
 * @route   GET /api/ml/anomalies
 * @desc    Fetch flagged anomalies for the authenticated user
 * @access  Private (JWT protected)
 */
const getUserAnomalies = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const [totalTransactions, flagged] = await Promise.all([
    Transaction.countDocuments({ userId }),
    Transaction.find({
      userId,
      isAnomaly: true,
    }).sort({ date: -1, anomalyScore: -1 }).lean(),
  ]);

  return res.status(200).json({
    success: true,
    hasData: totalTransactions > 0,
    transactionCount: totalTransactions,
    count: flagged.length,
    anomalies: flagged,
  });
});

/**
 * @route   GET /api/ml/forecast
 * @desc    Build monthly series from DB, call forecasting engine, store in ModelResult
 * @access  Private (JWT protected)
 */
const getUserForecast = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const transactions = await Transaction.find({ userId }).sort({ date: 1 }).lean();

  if (!transactions || transactions.length === 0) {
    return res.status(200).json({
      success: true,
      data: {
        hasData: false,
        predictions: [],
        historical_series: [],
        historical_months_count: 0,
        forecast_horizon: 3,
        metrics: null,
        is_low_confidence: true,
        transactionCount: 0,
      },
    });
  }

  const features = computeFinancialFeatures(transactions);
  const monthlySeries = features.monthlyBreakdown || [];

  const forecastResult = await requestSpendingForecast(monthlySeries);
  const outputPayload = {
    hasData: true,
    transactionCount: transactions.length,
    ...forecastResult,
  };

  const storedResult = await ModelResult.create({
    userId,
    type: "spending_forecast",
    output: outputPayload,
    modelVersion: forecastResult.model_version || "forecast-v1.0",
  });

  return res.status(200).json({
    success: true,
    data: storedResult.output,
    modelVersion: storedResult.modelVersion,
    createdAt: storedResult.createdAt,
  });
});

module.exports = {
  classifyUserRisk,
  getLatestUserRisk,
  getRiskModelDiagnostics,
  extractRiskFeaturesFromTransactions,
  detectUserAnomalies,
  getUserAnomalies,
  getUserForecast,
};
