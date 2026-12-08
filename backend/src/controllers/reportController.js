const Transaction = require("../models/Transaction");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { computeFinancialFeatures } = require("../services/featureEngineering.service");
const { computeHealthScore } = require("../services/healthScore.service");
const { getUserSubscriptions } = require("../services/subscription.service");
const { generateMonthlyReportPdf } = require("../services/pdfReport.service");

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

// GET /api/reports/monthly?month=YYYY-MM
const getMonthlyPdfReport = asyncHandler(async (req, res) => {
  const rawMonth = req.query.month
    ? String(req.query.month).trim()
    : new Date().toISOString().slice(0, 7);

  if (!MONTH_REGEX.test(rawMonth)) {
    throw ApiError.badRequest("Invalid month parameter. Expected format YYYY-MM.");
  }

  const userId = req.user.id;
  const monthTransactions = await Transaction.find({
    userId,
    date: { $regex: new RegExp(`^${rawMonth}-`) },
  })
    .sort({ date: 1 })
    .lean();

  if (!monthTransactions || monthTransactions.length === 0) {
    throw ApiError.notFound(`No transaction data found for ${rawMonth}.`);
  }

  const features = computeFinancialFeatures(monthTransactions);
  const healthScore = computeHealthScore(features);

  // Top 5 spending categories (expenses + debt) for the selected month
  const categoryTotals = new Map();
  let totalOutflow = 0;
  for (const tx of monthTransactions) {
    if (tx.type === "expense" || tx.type === "debt") {
      const cat = String(tx.category || "Uncategorized").trim() || "Uncategorized";
      const amt = Number(tx.amount) || 0;
      categoryTotals.set(cat, (categoryTotals.get(cat) || 0) + amt);
      totalOutflow += amt;
    }
  }

  const topCategories = Array.from(categoryTotals.entries())
    .map(([category, amount]) => ({
      category,
      amount: Number(amount.toFixed(2)),
      percentage: totalOutflow > 0 ? Number(((amount / totalOutflow) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const anomalies = monthTransactions
    .filter((tx) => tx.isAnomaly)
    .sort((a, b) => (b.anomalyScore || 0) - (a.anomalyScore || 0));

  const subResult = await getUserSubscriptions(userId);
  const subscriptions = subResult?.subscriptions || [];

  const pdfBuffer = generateMonthlyReportPdf({
    month: rawMonth,
    user: req.user,
    features,
    healthScore,
    topCategories,
    anomalies,
    subscriptions,
    transactionCount: monthTransactions.length,
  });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="finsight-report-${rawMonth}.pdf"`
  );
  res.setHeader("Content-Length", pdfBuffer.length);

  return res.status(200).send(pdfBuffer);
});

module.exports = {
  getMonthlyPdfReport,
};
