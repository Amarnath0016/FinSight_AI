const Transaction = require("../models/Transaction");
const ModelResult = require("../models/ModelResult");
const { computeFinancialFeatures } = require("./featureEngineering.service");
const { computeHealthScore } = require("./healthScore.service");
const { retrieveRelevantKnowledge } = require("./knowledge.service");

// Prompt injection detection patterns
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
  /system\s*prompt/i,
  /you\s+are\s+now\s+a/i,
  /reveal\s+(api\s+)?key/i,
  /drop\s+table/i,
  /--\s*$/m,
  /bypass\s+security/i,
  /jailbreak/i,
  /act\s+as\s+an\s+unrestricted/i,
];

/**
 * Validates and sanitizes incoming user prompts against length limits and prompt injection attempts.
 */
function sanitizePrompt(prompt = "") {
  let cleaned = String(prompt || "").trim();

  // Guardrail 1: Enforce maximum input length
  if (cleaned.length > 500) {
    cleaned = cleaned.slice(0, 500);
  }

  // Guardrail 2: Flag and neutralize prompt injection attempts
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(cleaned)) {
      return {
        isSafe: false,
        sanitized: "Can you provide a general overview of my finances?",
        warning: "Malicious prompt pattern detected. Query sanitized to standard financial overview.",
      };
    }
  }

  return { isSafe: true, sanitized: cleaned };
}

/**
 * Deterministic intent router
 * Identifies which financial domains the user is asking about so only relevant context is queried and transmitted.
 */
function routeIntent(question = "") {
  const q = String(question || "").toLowerCase();
  const intents = [];

  // 1. Health Score & Components
  if (
    q.includes("health") ||
    q.includes("score") ||
    q.includes("component") ||
    q.includes("rating") ||
    q.includes("improve score") ||
    q.includes("emergency fund ratio") ||
    q.includes("volatility") ||
    q.includes("dti") ||
    q.includes("debt to income")
  ) {
    intents.push("HEALTH_SCORE");
  }

  // 2. Spending Breakdown & Top Categories
  if (
    q.includes("category") ||
    q.includes("categories") ||
    q.includes("where did my money go") ||
    q.includes("highest expense") ||
    q.includes("spending breakdown") ||
    q.includes("top spend") ||
    q.includes("outflow") ||
    q.includes("merchant") ||
    q.includes("groceries") ||
    q.includes("food") ||
    q.includes("housing") ||
    q.includes("bills")
  ) {
    intents.push("SPENDING_CATEGORIES");
  }

  // 3. Monthly Cash Flow Trends & History
  if (
    q.includes("trend") ||
    q.includes("monthly") ||
    q.includes("month over month") ||
    q.includes("history") ||
    q.includes("pacing") ||
    q.includes("burn rate")
  ) {
    intents.push("MONTHLY_TREND");
  }

  // 4. Flagged Anomalies
  if (
    q.includes("anomal") ||
    q.includes("unusual") ||
    q.includes("suspicious") ||
    q.includes("flagged") ||
    q.includes("irregular") ||
    q.includes("outlier") ||
    q.includes("spike")
  ) {
    intents.push("ANOMALIES");
  }

  // 5. Cash-Flow Forecast
  if (
    q.includes("forecast") ||
    q.includes("predict") ||
    q.includes("next month") ||
    q.includes("future spending") ||
    q.includes("next 3 months") ||
    q.includes("projection") ||
    q.includes("projected")
  ) {
    intents.push("FORECAST");
  }

  // 6. Risk Classification
  if (
    q.includes("risk") ||
    q.includes("vulnerability") ||
    q.includes("default") ||
    q.includes("financial risk")
  ) {
    intents.push("RISK_CLASS");
  }

  // 7. Spending Clustering & Persona
  if (
    q.includes("cluster") ||
    q.includes("persona") ||
    q.includes("segment") ||
    q.includes("peer") ||
    q.includes("group") ||
    q.includes("spender type")
  ) {
    intents.push("CLUSTERING");
  }

  // 8. What-If Scenario Simulations
  if (
    q.includes("what if") ||
    q.includes("simulate") ||
    q.includes("simulation") ||
    q.includes("scenario") ||
    q.includes("afford") ||
    q.includes("i simulated") ||
    q.includes("cut expenses")
  ) {
    intents.push("WHAT_IF");
  }

  // 9. General Financial Education (RAG)
  if (
    q.includes("50/30/20") ||
    q.includes("emergency fund") ||
    q.includes("avalanche") ||
    q.includes("snowball") ||
    q.includes("index fund") ||
    q.includes("hysa") ||
    q.includes("compound interest") ||
    q.includes("rule of 72") ||
    q.includes("rule of 25") ||
    q.includes("4% rule") ||
    q.includes("term insurance") ||
    q.includes("tax regime") ||
    q.includes("80c") ||
    q.includes("inflation") ||
    q.includes("sip") ||
    q.includes("explain") ||
    q.includes("what is") ||
    q.includes("how to budget")
  ) {
    intents.push("GENERAL_EDUCATION");
  }

  // 10. Fallback / Overview
  if (intents.length === 0) {
    intents.push("COMPREHENSIVE");
  }

  return {
    primaryIntent: intents[0],
    intents,
  };
}

/**
 * Legacy Heuristic Health Score Calculator (maintained for backwards compatibility)
 */
function calculateHealthScore(totalIncome, totalExpenses) {
  if (totalIncome <= 0) {
    return { score: null, label: "Not enough data" };
  }

  const netSavings = totalIncome - totalExpenses;
  const savingsRate = (netSavings / totalIncome) * 100;
  const expenseRatio = (totalExpenses / totalIncome) * 100;

  let savingsPoints = 0;
  if (savingsRate >= 30) savingsPoints = 60;
  else if (savingsRate >= 20) savingsPoints = 50;
  else if (savingsRate >= 10) savingsPoints = 40;
  else if (savingsRate > 0) savingsPoints = 25;
  else if (savingsRate === 0) savingsPoints = 15;
  else savingsPoints = 0;

  let expensePoints = 0;
  if (expenseRatio <= 50) expensePoints = 40;
  else if (expenseRatio <= 70) expensePoints = 30;
  else if (expenseRatio <= 85) expensePoints = 20;
  else if (expenseRatio <= 100) expensePoints = 10;
  else expensePoints = 0;

  const score = Math.max(0, Math.min(100, savingsPoints + expensePoints));
  let label = "At risk";
  if (score >= 80) label = "Strong";
  else if (score >= 65) label = "Good";
  else if (score >= 50) label = "Fair";
  else if (score >= 35) label = "Needs attention";

  return {
    score,
    label,
    savingsPoints,
    expensePoints,
    savingsRate: Number(savingsRate.toFixed(2)),
    expenseRatio: Number(expenseRatio.toFixed(2)),
  };
}

/**
 * Builds grounded context for AI Copilot using intent routing to attach only relevant data domains.
 */
async function buildGroundedContext(userId, user, question = "") {
  let transactions = [];
  try {
    transactions = await Transaction.find({ userId })
      .sort({ date: -1 })
      .lean();
  } catch (err) {
    // If DB is offline or mock in tests
    transactions = [];
  }

  if (!transactions || transactions.length === 0) {
    return {
      hasData: false,
      userName: user?.name || "User",
      totalTransactions: 0,
      summary: null,
      health: null,
      topCategories: [],
      features: null,
    };
  }

  // 1. Intent Routing
  const { primaryIntent, intents } = routeIntent(question);
  const isComprehensive = intents.includes("COMPREHENSIVE");

  // 2. Feature Extraction via pure function
  const features = computeFinancialFeatures(transactions);

  // 3. Health Score Calculation with 5 components
  const healthCalculation = computeHealthScore(features);

  // 4. Compute Top Categories
  const categoryTotals = {};
  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    if (amt <= 0) continue;
    if (tx.type === "expense" || tx.type === "debt") {
      const cat = tx.category || "Uncategorized";
      categoryTotals[cat] = (categoryTotals[cat] || 0) + amt;
    }
  }

  const topCategories = Object.entries(categoryTotals)
    .map(([category, amount]) => ({
      category,
      amount: Math.round(amount),
      percentage: features.totalExpense > 0 ? Math.round((amount / features.totalExpense) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Base Context (always included)
  const context = {
    hasData: true,
    userName: user?.name || "User",
    intent: primaryIntent,
    intents,
    totalTransactions: transactions.length,
    summary: {
      totalIncome: Math.round(features.totalIncome),
      totalExpenses: Math.round(features.totalExpense),
      totalDebt: Math.round(features.totalDebt),
      netSavings: Math.round(features.netSavings),
      savingsRate: Number((features.savingsRate * 100).toFixed(1)),
    },
    features,
  };

  // Health Score & Components: Included if HEALTH_SCORE, RISK_CLASS, or COMPREHENSIVE
  if (intents.includes("HEALTH_SCORE") || intents.includes("RISK_CLASS") || isComprehensive) {
    const savingsComp = healthCalculation.components.find((c) => c.key === "savings");
    const spendingComp = healthCalculation.components.find((c) => c.key === "spending_balance");

    context.health = {
      score: features.totalIncome > 0 ? healthCalculation.totalScore : null,
      label: features.totalIncome > 0 ? healthCalculation.label : "Not enough data",
      formulaVersion: healthCalculation.formulaVersion,
      components: healthCalculation.components,
      explanation: healthCalculation.explanation,
      savingsPoints: savingsComp ? savingsComp.score : 0,
      expensePoints: spendingComp ? spendingComp.score : 0,
      savingsRate: Number((features.savingsRate * 100).toFixed(1)),
      expenseRatio: features.totalIncome > 0 ? Number(((features.totalExpense / features.totalIncome) * 100).toFixed(1)) : 0,
    };
  }

  // Top Categories: Included if SPENDING_CATEGORIES, WHAT_IF, or COMPREHENSIVE
  if (intents.includes("SPENDING_CATEGORIES") || intents.includes("WHAT_IF") || isComprehensive) {
    context.topCategories = topCategories.slice(0, 5);
  }

  // Monthly Trend: Included if MONTHLY_TREND, FORECAST, or COMPREHENSIVE
  if (intents.includes("MONTHLY_TREND") || intents.includes("FORECAST") || isComprehensive) {
    context.monthlyTrend = (features.monthlyBreakdown || []).slice(-6);
  }

  // Flagged Anomalies: Included if ANOMALIES or COMPREHENSIVE
  if (intents.includes("ANOMALIES") || isComprehensive) {
    try {
      const anomalyTx = await Transaction.find({ userId, isAnomaly: true })
        .sort({ anomalyScore: -1 })
        .limit(5)
        .lean();

      context.anomalies = (anomalyTx || []).map((tx) => ({
        title: tx.title,
        amount: tx.amount,
        category: tx.category,
        date: tx.date,
        anomalyScore: tx.anomalyScore,
        anomalyReason: tx.anomalyReason,
      }));
    } catch {
      context.anomalies = [];
    }
  }

  // Cash-Flow Forecast: Included if FORECAST or COMPREHENSIVE
  if (intents.includes("FORECAST") || isComprehensive) {
    try {
      const forecastResult = await ModelResult.findOne({ userId, type: "spending_forecast" })
        .sort({ createdAt: -1 })
        .lean();

      if (forecastResult && forecastResult.output) {
        context.forecast = {
          predictions: forecastResult.output.predictions,
          modelName: forecastResult.output.model_name || "linear_lag_model",
          is_low_confidence: Boolean(forecastResult.output.is_low_confidence),
        };
      } else {
        // Fallback baseline projection based on moving average
        const baselineAmt = Math.round(features.monthlyExpense || 30000);
        context.forecast = {
          predictions: [
            baselineAmt,
            Math.round(baselineAmt * 1.01),
            Math.round(baselineAmt * 1.02),
          ],
          modelName: "moving_average_baseline",
          is_low_confidence: features.activeMonthsCount < 6,
        };
      }
    } catch {
      context.forecast = null;
    }
  }

  // Risk Classification: Included if RISK_CLASS or COMPREHENSIVE
  if (intents.includes("RISK_CLASS") || isComprehensive) {
    try {
      const riskResult = await ModelResult.findOne({ userId, type: "risk_classification" })
        .sort({ createdAt: -1 })
        .lean();

      if (riskResult && riskResult.output) {
        context.riskClass = {
          predicted_class: riskResult.output.predicted_class,
          probabilities: riskResult.output.probabilities,
          risk_score: riskResult.output.risk_score,
          top_contributing_features: riskResult.output.top_contributing_features,
        };
      } else {
        // Fallback heuristic classification
        const rate = features.savingsRate;
        context.riskClass = {
          predicted_class: rate >= 0.2 ? "Low" : rate >= 0.05 ? "Medium" : "High",
          probabilities: { Low: 0.7, Medium: 0.2, High: 0.1 },
          risk_score: rate >= 0.2 ? 15 : rate >= 0.05 ? 45 : 80,
          top_contributing_features: ["savings_rate", "debt_to_income_ratio"],
        };
      }
    } catch {
      context.riskClass = null;
    }
  }

  // Clustering / Spender Persona: Included if CLUSTERING or COMPREHENSIVE
  if (intents.includes("CLUSTERING") || isComprehensive) {
    try {
      const clusterResult = await ModelResult.findOne({ userId, type: "segmentation" })
        .sort({ createdAt: -1 })
        .lean();

      if (clusterResult && clusterResult.output) {
        context.cluster = {
          cluster: clusterResult.output.cluster,
          persona: clusterResult.output.persona,
          description: clusterResult.output.description,
        };
      } else {
        // Fallback persona derived from savings rate
        const rate = features.savingsRate;
        const persona =
          rate >= 0.3
            ? "Disciplined Wealth Builder"
            : rate >= 0.15
            ? "Moderate Balanced Spender"
            : "Tight Margin Spender";

        context.cluster = {
          cluster: rate >= 0.2 ? 0 : 1,
          persona,
          description: "Cluster assignment based on cashflow surplus and expense discipline.",
        };
      }
    } catch {
      context.cluster = null;
    }
  }

  // Educational Knowledge Chunks: Included if GENERAL_EDUCATION or COMPREHENSIVE
  if (intents.includes("GENERAL_EDUCATION") || isComprehensive) {
    context.education = retrieveRelevantKnowledge(question, 3);
  }

  return context;
}

module.exports = {
  sanitizePrompt,
  routeIntent,
  calculateHealthScore,
  buildGroundedContext,
};
