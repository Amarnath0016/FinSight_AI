const Transaction = require("../models/Transaction");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { computeFinancialFeatures } = require("../services/featureEngineering.service");
const { computeHealthScore } = require("../services/healthScore.service");
const { getUserSubscriptions } = require("../services/subscription.service");
const { requestAnomalyDetection } = require("../services/ml.service");
const {
  generateMonthlyReportPdf,
  formatMonthLabelUtc,
} = require("../services/pdfReport.service");

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

// GET /api/reports/monthly?month=YYYY-MM | month=all
const getMonthlyPdfReport = asyncHandler(async (req, res) => {
  const rawMonth = req.query.month !== undefined ? String(req.query.month).trim() : "";

  if (!rawMonth) {
    throw ApiError.badRequest("Month parameter is required. Expected YYYY-MM or 'all'.");
  }

  const isAllMonths = rawMonth.toLowerCase() === "all";
  if (!isAllMonths && !MONTH_REGEX.test(rawMonth)) {
    throw ApiError.badRequest("Invalid month parameter. Expected format YYYY-MM or 'all'.");
  }

  const userId = req.user.id;
  const query = isAllMonths
    ? { userId }
    : { userId, date: { $regex: new RegExp(`^${rawMonth}-`) } };

  const periodTransactions = await Transaction.find(query)
    .sort({ date: 1, createdAt: 1 })
    .lean();

  if (!periodTransactions || periodTransactions.length === 0) {
    throw ApiError.notFound(
      isAllMonths
        ? "No transaction data found for this account."
        : `No transaction data found for ${rawMonth}.`
    );
  }

  const features = computeFinancialFeatures(periodTransactions);
  const healthScore = computeHealthScore(features);

  // Top 5 expense categories (expenses only, matching Dashboard breakdown)
  const categoryTotals = new Map();
  let totalExpensesOnly = 0;
  for (const tx of periodTransactions) {
    if (tx.type === "expense") {
      const cat = String(tx.category || "Uncategorized").trim() || "Uncategorized";
      const amt = Number(tx.amount) || 0;
      if (amt > 0) {
        categoryTotals.set(cat, (categoryTotals.get(cat) || 0) + amt);
        totalExpensesOnly += amt;
      }
    }
  }

  const topCategories = Array.from(categoryTotals.entries())
    .map(([category, amount]) => ({
      category,
      amount: Number(amount.toFixed(2)),
      percentage:
        totalExpensesOnly > 0 ? Number(((amount / totalExpensesOnly) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const largestExpenses = periodTransactions
    .filter((tx) => tx.type === "expense")
    .sort((a, b) => Number(b.amount) - Number(a.amount))
    .slice(0, 5);

  // Combine persisted DB anomalies with period anomaly detection (respecting marked_normal feedback)
  const anomalyMap = new Map();
  for (const tx of periodTransactions) {
    if (tx.isAnomaly && tx.anomalyFeedback !== "marked_normal") {
      anomalyMap.set(String(tx._id), {
        date: tx.date,
        title: tx.title,
        amount: tx.amount,
        anomalyScore: tx.anomalyScore || 0,
        anomalyReason: tx.anomalyReason || "",
      });
    }
  }

  const markedNormalIds = new Set(
    periodTransactions
      .filter((tx) => tx.anomalyFeedback === "marked_normal")
      .map((tx) => String(tx._id))
  );

  if (periodTransactions.length >= 4) {
    const txPayload = periodTransactions.map((tx) => ({
      id: String(tx._id),
      amount: tx.amount,
      category: tx.category,
      date: tx.date,
      merchant: tx.merchant || "",
      title: tx.title || "",
      type: tx.type || "expense",
    }));
    const detected = await requestAnomalyDetection(txPayload);
    for (const item of detected?.flagged_transactions || []) {
      const id = String(item.id);
      if (!markedNormalIds.has(id) && !anomalyMap.has(id)) {
        anomalyMap.set(id, {
          date: item.date,
          title: item.title || item.merchant || "Transaction",
          amount: item.amount,
          anomalyScore: item.anomaly_score || 0,
          anomalyReason: item.reason || "",
        });
      }
    }
  }

  const anomalies = Array.from(anomalyMap.values()).sort(
    (a, b) => (b.anomalyScore || 0) - (a.anomalyScore || 0)
  );

  const subResult = await getUserSubscriptions(userId);
  const subscriptions = subResult?.subscriptions || [];

  const uniqueMonths = Array.from(
    new Set(
      periodTransactions
        .map((t) => (typeof t.date === "string" ? t.date.slice(0, 7) : ""))
        .filter((m) => MONTH_REGEX.test(m))
    )
  ).sort();

  const periodLabel = isAllMonths
    ? uniqueMonths.length > 1
      ? `All Months (${formatMonthLabelUtc(uniqueMonths[0])} - ${formatMonthLabelUtc(uniqueMonths[uniqueMonths.length - 1])})`
      : uniqueMonths.length === 1
      ? `All Months (${formatMonthLabelUtc(uniqueMonths[0])})`
      : "All Months"
    : `${formatMonthLabelUtc(rawMonth)} (${rawMonth})`;

  const pdfBuffer = generateMonthlyReportPdf({
    month: rawMonth,
    isAllMonths,
    periodLabel,
    user: req.user,
    features,
    healthScore,
    topCategories,
    largestExpenses,
    anomalies,
    subscriptions,
    transactions: periodTransactions,
    transactionCount: periodTransactions.length,
  });

  const filename = isAllMonths
    ? "finsight-report-all-months.pdf"
    : `finsight-report-${rawMonth}.pdf`;

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Length", pdfBuffer.length);

  return res.status(200).send(pdfBuffer);
});

module.exports = {
  getMonthlyPdfReport,
};
