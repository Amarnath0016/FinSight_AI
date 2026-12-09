const Transaction = require("../models/Transaction");
const { calculateHealthScore } = require("./contextBuilder.service");
const { computeFinancialFeatures } = require("./featureEngineering.service");
const {
  DISCRETIONARY_CATEGORIES,
  requestRiskClassification,
  requestMlSegmentation,
  requestSpendingForecast,
} = require("./ml.service");

/**
 * Calculates monthly baseline metrics from a user's transaction records.
 * Pure function: Does not mutate inputs or database records.
 *
 * @param {Array} transactions - Array of transaction objects
 * @returns {Object} Baseline financial metrics
 */
function calculateBaselineMetrics(transactions = []) {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return {
      hasData: false,
      monthCount: 1,
      totalIncome: 0,
      totalExpenses: 0,
      totalDebt: 0,
      totalSavings: 0,
      monthlyIncome: 0,
      monthlyExpenses: 0,
      monthlyDebt: 0,
      monthlySavings: 0,
      savingsRate: 0,
      categories: [],
      categoryMap: {},
      health: { score: null, label: "Not enough data" },
    };
  }

  let totalIncome = 0;
  let totalExpenses = 0;
  let totalDebt = 0;
  const categoryMap = {};
  let earliestDate = null;
  let latestDate = null;

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    if (amt <= 0) continue;

    // Track dates to estimate historical time span
    if (tx.date) {
      const d = new Date(tx.date);
      if (!isNaN(d.getTime())) {
        if (!earliestDate || d < earliestDate) earliestDate = d;
        if (!latestDate || d > latestDate) latestDate = d;
      }
    }

    if (tx.type === "income") {
      totalIncome += amt;
    } else if (tx.type === "debt") {
      totalDebt += amt;
    } else if (tx.type === "expense") {
      totalExpenses += amt;
      const cat = tx.category ? String(tx.category).trim() : "Uncategorized";
      categoryMap[cat] = (categoryMap[cat] || 0) + amt;
    }
  }

  // Estimate number of months spanned by data (minimum 1 month)
  let monthCount = 1;
  if (earliestDate && latestDate) {
    const diffMs = latestDate.getTime() - earliestDate.getTime();
    const diffDays = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)));
    if (diffDays >= 20) {
      monthCount = Math.max(1, Math.round(diffDays / 30.4375));
    }
  }

  const totalSavings = totalIncome - totalExpenses - totalDebt;
  const monthlyIncome = Math.round(totalIncome / monthCount);
  const monthlyExpenses = Math.round(totalExpenses / monthCount);
  const monthlyDebt = Math.round(totalDebt / monthCount);
  const monthlySavings = monthlyIncome - monthlyExpenses - monthlyDebt;
  const savingsRate =
    monthlyIncome > 0
      ? Number(((monthlySavings / monthlyIncome) * 100).toFixed(1))
      : 0;

  const categories = Object.entries(categoryMap)
    .map(([category, totalAmount]) => {
      const monthlyAmount = Math.round(totalAmount / monthCount);
      const percentage =
        totalExpenses > 0 ? Math.round((totalAmount / totalExpenses) * 100) : 0;
      return {
        category,
        totalAmount: Math.round(totalAmount),
        monthlyAmount,
        percentage,
      };
    })
    .sort((a, b) => b.monthlyAmount - a.monthlyAmount);

  // Health score for the normalized monthly cash flow
  const health = calculateHealthScore(monthlyIncome, monthlyExpenses + monthlyDebt);

  return {
    hasData: true,
    monthCount,
    totalIncome: Math.round(totalIncome),
    totalExpenses: Math.round(totalExpenses),
    totalDebt: Math.round(totalDebt),
    totalSavings: Math.round(totalSavings),
    monthlyIncome,
    monthlyExpenses,
    monthlyDebt,
    monthlySavings,
    savingsRate,
    categories,
    categoryMap,
    health,
  };
}

/**
 * Computes what-if simulation deltas based on baseline metrics and hypothetical user adjustments.
 * Pure mathematical projection: Zero modifications to database or baseline.
 *
 * @param {Object} baseline - Output of calculateBaselineMetrics
 * @param {Object} adjustments - Hypothetical scenario inputs
 * @returns {Object} Comprehensive baseline vs simulated comparison
 */
function computeScenarioSimulation(baseline, adjustments = {}) {
  const {
    monthlyIncomeDelta = 0,
    incomePercentChange = 0,
    categoryAdjustments = {},
    additionalMonthlyExpense = 0,
    targetGoal = null,
  } = adjustments;

  const incomeDeltaNum = Number(monthlyIncomeDelta) || 0;
  const incomePctNum = Number(incomePercentChange) || 0;
  const addlExpenseNum = Math.max(0, Number(additionalMonthlyExpense) || 0);

  // 1. Calculate Simulated Monthly Income
  const baselineMonthlyIncome = baseline.monthlyIncome || 0;
  const incomeFromPct = baselineMonthlyIncome * (1 + incomePctNum / 100);
  const simulatedMonthlyIncome = Math.max(
    0,
    Math.round(incomeFromPct + incomeDeltaNum)
  );

  // 2. Calculate Simulated Category Spending
  const categoryComparison = (baseline.categories || []).map((cat) => {
    const rawAdjustment = categoryAdjustments[cat.category];
    // Adjustment can be negative (reduction like -20%) or positive (increase like +10%)
    const pctChange =
      rawAdjustment !== undefined && rawAdjustment !== null
        ? Number(rawAdjustment)
        : 0;

    // Spending cannot be reduced below 0 (-100% max cut)
    const effectivePct = Math.max(-100, pctChange);
    const simulatedAmount = Math.max(
      0,
      Math.round(cat.monthlyAmount * (1 + effectivePct / 100))
    );
    const deltaAmount = simulatedAmount - cat.monthlyAmount;

    return {
      category: cat.category,
      baselineAmount: cat.monthlyAmount,
      simulatedAmount,
      deltaAmount,
      percentChange: effectivePct,
    };
  });

  // Calculate sum of simulated categories
  const simulatedCategoryTotal = categoryComparison.reduce(
    (sum, c) => sum + c.simulatedAmount,
    0
  );

  // Simulated total expenses includes adjusted categories plus any new fixed expenses (EMI, rent, loans)
  const simulatedMonthlyExpenses = simulatedCategoryTotal + Math.round(addlExpenseNum);

  // 3. Calculate Simulated Net Savings and Savings Rate
  const simulatedMonthlySavings =
    simulatedMonthlyIncome - simulatedMonthlyExpenses;
  const simulatedSavingsRate =
    simulatedMonthlyIncome > 0
      ? Number(
          (
            (simulatedMonthlySavings / simulatedMonthlyIncome) *
            100
          ).toFixed(1)
        )
      : 0;

  // 4. Calculate Simulated Health Score
  const simulatedHealth = calculateHealthScore(
    simulatedMonthlyIncome,
    simulatedMonthlyExpenses
  );

  // 5. Calculate Deltas
  const baselineMonthlyExpenses = baseline.monthlyExpenses || 0;
  const baselineMonthlySavings = baseline.monthlySavings || 0;
  const baselineSavingsRate = baseline.savingsRate || 0;
  const baselineScore = baseline.health?.score ?? null;
  const simScore = simulatedHealth.score ?? null;

  const deltaIncome = simulatedMonthlyIncome - baselineMonthlyIncome;
  const deltaExpenses = simulatedMonthlyExpenses - baselineMonthlyExpenses;
  const deltaSavings = simulatedMonthlySavings - baselineMonthlySavings;
  const deltaSavingsRate = Number(
    (simulatedSavingsRate - baselineSavingsRate).toFixed(1)
  );
  const deltaScore =
    baselineScore !== null && simScore !== null ? simScore - baselineScore : null;

  const annualBaselineSavings = baselineMonthlySavings * 12;
  const annualSimulatedSavings = simulatedMonthlySavings * 12;
  const annualSavingsDelta = deltaSavings * 12;

  // 6. Target Goal Feasibility Analysis
  let goalFeasibility = null;
  const goalTargetAmount = Number(targetGoal?.targetAmount) || 0;
  if (goalTargetAmount > 0) {
    const goalName = targetGoal?.name ? String(targetGoal.name).trim() : "Target Goal";

    const monthsToGoalBase =
      baselineMonthlySavings > 0
        ? Math.ceil(goalTargetAmount / baselineMonthlySavings)
        : null;

    const monthsToGoalSim =
      simulatedMonthlySavings > 0
        ? Math.ceil(goalTargetAmount / simulatedMonthlySavings)
        : null;

    const monthsSaved =
      monthsToGoalBase !== null && monthsToGoalSim !== null
        ? monthsToGoalBase - monthsToGoalSim
        : null;

    goalFeasibility = {
      name: goalName,
      targetAmount: goalTargetAmount,
      monthsToGoalBase,
      monthsToGoalSim,
      monthsSaved,
      isReachableSimulated: monthsToGoalSim !== null,
    };
  }

  // 7. Prescriptive Scenario Insights
  const insights = [];

  // Monthly and Annual Savings impact
  if (deltaSavings > 0) {
    insights.push({
      type: "positive",
      text: `Your scenario frees up an additional ₹${deltaSavings.toLocaleString(
        "en-IN"
      )} per month, generating a projected annual surplus of +₹${annualSavingsDelta.toLocaleString(
        "en-IN"
      )}.`,
    });
  } else if (deltaSavings < 0) {
    insights.push({
      type: "warning",
      text: `This scenario reduces your monthly net cash flow by ₹${Math.abs(
        deltaSavings
      ).toLocaleString("en-IN")}, decreasing your yearly savings cushion by ₹${Math.abs(
        annualSavingsDelta
      ).toLocaleString("en-IN")}.`,
    });
  } else {
    insights.push({
      type: "neutral",
      text: "Net monthly cash flow remains unchanged under this configuration.",
    });
  }

  // Health Score change
  if (deltaScore !== null) {
    if (deltaScore > 0) {
      insights.push({
        type: "positive",
        text: `Your Financial Health Score improves by +${deltaScore} points, moving from ${baseline.health?.label} (${baselineScore}) to ${simulatedHealth.label} (${simScore}).`,
      });
    } else if (deltaScore < 0) {
      insights.push({
        type: "warning",
        text: `Your Financial Health Score decreases by ${Math.abs(
          deltaScore
        )} points (${baselineScore} → ${simScore}), reflecting higher expense obligations.`,
      });
    }
  }

  // Category expense cuts highlights
  const reducedCategories = categoryComparison.filter((c) => c.deltaAmount < 0);
  if (reducedCategories.length > 0) {
    const bestCut = [...reducedCategories].sort(
      (a, b) => a.deltaAmount - b.deltaAmount
    )[0];
    insights.push({
      type: "info",
      text: `Your largest spending reduction is in "${
        bestCut.category
      }" (${bestCut.percentChange}%), saving ₹${Math.abs(
        bestCut.deltaAmount
      ).toLocaleString("en-IN")}/month.`,
    });
  }

  // Goal timeline insight
  if (goalFeasibility) {
    if (goalFeasibility.monthsSaved !== null && goalFeasibility.monthsSaved > 0) {
      insights.push({
        type: "positive",
        text: `You will reach your "${goalFeasibility.name}" goal in ${goalFeasibility.monthsToGoalSim} months instead of ${goalFeasibility.monthsToGoalBase} months (${goalFeasibility.monthsSaved} months faster!).`,
      });
    } else if (
      goalFeasibility.monthsToGoalBase === null &&
      goalFeasibility.monthsToGoalSim !== null
    ) {
      insights.push({
        type: "positive",
        text: `Your "${goalFeasibility.name}" goal becomes achievable in ${goalFeasibility.monthsToGoalSim} months (previously unreachable due to zero or negative surplus).`,
      });
    } else if (
      goalFeasibility.monthsSaved !== null &&
      goalFeasibility.monthsSaved < 0
    ) {
      insights.push({
        type: "warning",
        text: `Reaching your "${goalFeasibility.name}" goal will take ${Math.abs(
          goalFeasibility.monthsSaved
        )} months longer due to reduced monthly surplus.`,
      });
    }
  }

  // Deficit warning
  if (simulatedMonthlySavings < 0) {
    insights.push({
      type: "danger",
      text: `Warning: Expenses exceed income by ₹${Math.abs(
        simulatedMonthlySavings
      ).toLocaleString("en-IN")}/month under this scenario. Consider lowering new expenses or limiting category increases.`,
    });
  }

  // Default fallback risk, cluster, and forecast models
  const baseRiskHeuristic = getHeuristicRisk(baselineSavingsRate);
  const simRiskHeuristic = getHeuristicRisk(simulatedSavingsRate);
  const baseClusterHeuristic = getHeuristicCluster(
    baselineSavingsRate,
    baselineMonthlyIncome > 0 ? (baselineMonthlyExpenses / baselineMonthlyIncome) * 100 : 100
  );
  const simClusterHeuristic = getHeuristicCluster(
    simulatedSavingsRate,
    simulatedMonthlyIncome > 0 ? (simulatedMonthlyExpenses / simulatedMonthlyIncome) * 100 : 100
  );
  const baseForecastHeuristic = getHeuristicForecast(baselineMonthlyExpenses);
  const simForecastHeuristic = getHeuristicForecast(simulatedMonthlyExpenses);

  const defaultComparisonPoints = [0, 1, 2].map((idx) => {
    const b = baseForecastHeuristic[idx];
    const s = simForecastHeuristic[idx];
    return {
      month: b.month,
      Baseline: b.predicted_expense,
      Simulated: s.predicted_expense,
      deltaExpense: s.predicted_expense - b.predicted_expense,
    };
  });

  return {
    baseline: {
      monthlyIncome: baselineMonthlyIncome,
      monthlyExpenses: baselineMonthlyExpenses,
      monthlySavings: baselineMonthlySavings,
      savingsRate: baselineSavingsRate,
      annualSavings: annualBaselineSavings,
      health: baseline.health,
    },
    simulated: {
      monthlyIncome: simulatedMonthlyIncome,
      monthlyExpenses: simulatedMonthlyExpenses,
      monthlySavings: simulatedMonthlySavings,
      savingsRate: simulatedSavingsRate,
      annualSavings: annualSimulatedSavings,
      health: simulatedHealth,
    },
    deltas: {
      income: deltaIncome,
      expenses: deltaExpenses,
      savings: deltaSavings,
      savingsRate: deltaSavingsRate,
      score: deltaScore,
      annualSavings: annualSavingsDelta,
    },
    riskComparison: {
      baseline: {
        predicted_class: baseRiskHeuristic.predicted_class,
        risk_score: baseRiskHeuristic.risk_score,
        probabilities: baseRiskHeuristic.probabilities,
        isEstimated: true,
        source: "heuristic-fallback",
      },
      simulated: {
        predicted_class: simRiskHeuristic.predicted_class,
        risk_score: simRiskHeuristic.risk_score,
        probabilities: simRiskHeuristic.probabilities,
        isEstimated: true,
        source: "heuristic-fallback",
      },
      isEstimated: true,
      source: "heuristic-fallback",
    },
    clusterComparison: {
      baseline: {
        cluster_id: baseClusterHeuristic.cluster_id,
        cluster_name: baseClusterHeuristic.cluster_name,
        description: baseClusterHeuristic.description,
        recommendation: baseClusterHeuristic.recommendation,
        pca_coordinates: null,
        isEstimated: true,
        source: "heuristic-fallback",
      },
      simulated: {
        cluster_id: simClusterHeuristic.cluster_id,
        cluster_name: simClusterHeuristic.cluster_name,
        description: simClusterHeuristic.description,
        recommendation: simClusterHeuristic.recommendation,
        pca_coordinates: null,
        isEstimated: true,
        source: "heuristic-fallback",
      },
      isEstimated: true,
      source: "heuristic-fallback",
    },
    forecastComparison: {
      baseline: baseForecastHeuristic,
      simulated: simForecastHeuristic,
      comparison: defaultComparisonPoints,
      modelName: "3-Month Moving Average (Heuristic)",
      isEstimated: true,
      source: "heuristic-fallback",
    },
    isEstimated: true,
    categoryComparison,
    goalFeasibility,
    insights,
    adjustments: {
      monthlyIncomeDelta: incomeDeltaNum,
      incomePercentChange: incomePctNum,
      categoryAdjustments,
      additionalMonthlyExpense: addlExpenseNum,
      targetGoal: targetGoal || null,
    },
  };
}

/**
 * Calculates proportion of expenditures allocated to non-essential/discretionary categories.
 */
function calculateDiscretionaryRatio(categories = [], key = "monthlyAmount") {
  let total = 0;
  let disc = 0;
  for (const cat of categories) {
    const amt = Number(cat[key] ?? cat.simulatedAmount ?? cat.monthlyAmount ?? cat.totalAmount) || 0;
    if (amt <= 0) continue;
    total += amt;
    const catName = String(cat.category || "").trim().toLowerCase();
    if (DISCRETIONARY_CATEGORIES && DISCRETIONARY_CATEGORIES.has(catName)) {
      disc += amt;
    }
  }
  if (total <= 0) return 0.30;
  return Number(Math.min(1.0, Math.max(0.0, disc / total)).toFixed(4));
}

/**
 * Heuristic risk calculation fallback.
 */
function getHeuristicRisk(savingsRatePct, debtRatio = 0, emergencyFundMonths = 0) {
  const sr = (Number(savingsRatePct) || 0) / 100;
  if (sr >= 0.25 && debtRatio <= 0.25 && emergencyFundMonths >= 3) {
    return {
      predicted_class: "Low",
      risk_score: 18.5,
      probabilities: { Low: 0.85, Medium: 0.12, High: 0.03 },
    };
  }
  if (sr < 0.10 || debtRatio > 0.40) {
    return {
      predicted_class: "High",
      risk_score: 82.0,
      probabilities: { Low: 0.05, Medium: 0.15, High: 0.80 },
    };
  }
  return {
    predicted_class: "Medium",
    risk_score: 50.0,
    probabilities: { Low: 0.20, Medium: 0.60, High: 0.20 },
  };
}

/**
 * Heuristic segmentation cluster fallback.
 */
function getHeuristicCluster(savingsRatePct, expenseRatioPct = 100) {
  const sr = Number(savingsRatePct) || 0;
  const er = Number(expenseRatioPct) || 100;
  if (sr >= 30) {
    return {
      cluster_id: 1,
      cluster_name: "Disciplined Saver",
      description: "Consistent high surplus, strong savings allocation, and disciplined discretionary spending.",
      recommendation: "Great financial resilience! Consider exploring medium-term growth assets.",
    };
  }
  if (sr < 15 || er > 85) {
    return {
      cluster_id: 2,
      cluster_name: "High-Outflow Spender",
      description: "Expenses consume most total income, leaving minimal reserve for unexpected events.",
      recommendation: "Conduct a category audit to identify non-essential discretionary costs.",
    };
  }
  return {
    cluster_id: 0,
    cluster_name: "Balanced Spender",
    description: "Stable financial rhythm with moderate savings and managed daily living expenses.",
    recommendation: "Healthy baseline. Look for opportunities to trim recurring subscriptions.",
  };
}

/**
 * Heuristic forecast trajectory fallback.
 */
function getHeuristicForecast(monthlyExpense = 0, horizon = 3) {
  const base = Math.max(0, Math.round(Number(monthlyExpense) || 0));
  return [1, 2, 3].slice(0, horizon).map((h) => ({
    month: `Month +${h}`,
    predicted_expense: Math.round(base * (1 + (h - 1) * 0.01)),
    lower_bound: Math.max(0, Math.round(base * 0.92)),
    upper_bound: Math.round(base * 1.08),
    confidence_level: 0.95,
  }));
}

/**
 * Enriches simulation metrics with live Python ML calls (risk classifier, K-Means clustering,
 * and spending forecasting) using the simulated financial features.
 * Falls back safely to heuristics if the ML service is down or unreachable.
 *
 * @param {Object} simResult - Output of computeScenarioSimulation
 * @param {Array} transactions - User's real transactions (read-only)
 * @param {Object} customServices - Optional dependency injection for unit testing
 * @returns {Promise<Object>} Enriched simulation result with riskComparison, clusterComparison, forecastComparison
 */
async function enrichSimulationWithML(simResult, transactions = [], customServices = {}) {
  const riskClient = customServices.requestRiskClassification || requestRiskClassification;
  const segClient = customServices.requestMlSegmentation || requestMlSegmentation;
  const forecastClient = customServices.requestSpendingForecast || requestSpendingForecast;

  const rawFeatures = computeFinancialFeatures(transactions);
  const baselineCat = simResult.categoryComparison || [];

  const baseDiscretionaryRatio = calculateDiscretionaryRatio(baselineCat, "baselineAmount");
  const simDiscretionaryRatio = calculateDiscretionaryRatio(baselineCat, "simulatedAmount");

  const baseSavingsRateFrac = Number((simResult.baseline.savingsRate / 100).toFixed(4));
  const simSavingsRateFrac = Number((simResult.simulated.savingsRate / 100).toFixed(4));

  const baseDebtRatio = Number((rawFeatures.debtToIncomeRatio || 0).toFixed(4));
  const simDebtRatio =
    simResult.simulated.monthlyIncome > 0
      ? Number(((rawFeatures.monthlyDebt || 0) / simResult.simulated.monthlyIncome).toFixed(4))
      : 0;

  const baseEmergencyRatio = Number((rawFeatures.emergencyFundRatio || 0).toFixed(2));
  const totalReserve =
    baseEmergencyRatio * (rawFeatures.monthlyExpense || simResult.baseline.monthlyExpenses || 1);
  const simEmergencyRatio =
    simResult.simulated.monthlyExpenses > 0
      ? Number((totalReserve / simResult.simulated.monthlyExpenses).toFixed(2))
      : 0;

  const expenseVolatility = Number((rawFeatures.expenseVolatility || 0.15).toFixed(4));

  // 1. Prepare ML inputs
  const baselineRiskInput = {
    savings_rate: baseSavingsRateFrac,
    debt_ratio: baseDebtRatio,
    emergency_fund_ratio: baseEmergencyRatio,
    expense_volatility: expenseVolatility,
    discretionary_ratio: baseDiscretionaryRatio,
  };

  const simulatedRiskInput = {
    savings_rate: simSavingsRateFrac,
    debt_ratio: simDebtRatio,
    emergency_fund_ratio: simEmergencyRatio,
    expense_volatility: expenseVolatility,
    discretionary_ratio: simDiscretionaryRatio,
  };

  const baselineSegInput = {
    monthly_income: simResult.baseline.monthlyIncome,
    monthly_expense: simResult.baseline.monthlyExpenses,
    savings_rate: simResult.baseline.savingsRate,
    expense_ratio:
      simResult.baseline.monthlyIncome > 0
        ? Number(((simResult.baseline.monthlyExpenses / simResult.baseline.monthlyIncome) * 100).toFixed(2))
        : 100,
    discretionary_ratio: baseDiscretionaryRatio,
  };

  const simulatedSegInput = {
    monthly_income: simResult.simulated.monthlyIncome,
    monthly_expense: simResult.simulated.monthlyExpenses,
    savings_rate: simResult.simulated.savingsRate,
    expense_ratio:
      simResult.simulated.monthlyIncome > 0
        ? Number(((simResult.simulated.monthlyExpenses / simResult.simulated.monthlyIncome) * 100).toFixed(2))
        : 100,
    discretionary_ratio: simDiscretionaryRatio,
  };

  const baselineSeries = (rawFeatures.monthlyBreakdown || []).map((m) => ({
    month: m.month,
    expense: m.expense + m.debt,
    income: m.income,
    net: m.net,
  }));

  const spendRatio =
    simResult.baseline.monthlyExpenses > 0
      ? simResult.simulated.monthlyExpenses / simResult.baseline.monthlyExpenses
      : 1;

  const simulatedSeries = baselineSeries.map((m) => ({
    ...m,
    expense: Math.round(m.expense * spendRatio),
  }));

  // 2. Invoke ML microservice in parallel with fault tolerance
  const [
    baseRiskRes,
    simRiskRes,
    baseSegRes,
    simSegRes,
    baseForecastRes,
    simForecastRes,
  ] = await Promise.all([
    riskClient(baselineRiskInput).catch(() => null),
    riskClient(simulatedRiskInput).catch(() => null),
    segClient(baselineSegInput).catch(() => null),
    segClient(simulatedSegInput).catch(() => null),
    forecastClient(baselineSeries).catch(() => null),
    forecastClient(simulatedSeries).catch(() => null),
  ]);

  // 3. Resolve Risk Comparison
  const isBaseRiskFallback =
    !baseRiskRes || !baseRiskRes.available || baseRiskRes.source === "heuristic-fallback" || !baseRiskRes.predicted_class;
  const isSimRiskFallback =
    !simRiskRes || !simRiskRes.available || simRiskRes.source === "heuristic-fallback" || !simRiskRes.predicted_class;

  const baseRiskHeuristic = getHeuristicRisk(simResult.baseline.savingsRate, baseDebtRatio, baseEmergencyRatio);
  const simRiskHeuristic = getHeuristicRisk(simResult.simulated.savingsRate, simDebtRatio, simEmergencyRatio);

  const riskComparison = {
    baseline: {
      predicted_class: !isBaseRiskFallback ? baseRiskRes.predicted_class : baseRiskHeuristic.predicted_class,
      risk_score: !isBaseRiskFallback ? baseRiskRes.risk_score : baseRiskHeuristic.risk_score,
      probabilities: !isBaseRiskFallback ? baseRiskRes.probabilities : baseRiskHeuristic.probabilities,
      isEstimated: isBaseRiskFallback,
      source: isBaseRiskFallback ? "heuristic-fallback" : (baseRiskRes.source || "python-ml"),
    },
    simulated: {
      predicted_class: !isSimRiskFallback ? simRiskRes.predicted_class : simRiskHeuristic.predicted_class,
      risk_score: !isSimRiskFallback ? simRiskRes.risk_score : simRiskHeuristic.risk_score,
      probabilities: !isSimRiskFallback ? simRiskRes.probabilities : simRiskHeuristic.probabilities,
      isEstimated: isSimRiskFallback,
      source: isSimRiskFallback ? "heuristic-fallback" : (simRiskRes.source || "python-ml"),
    },
    isEstimated: isBaseRiskFallback || isSimRiskFallback,
    source: (!isBaseRiskFallback && !isSimRiskFallback) ? "python-ml" : "heuristic-fallback",
  };

  // 4. Resolve Cluster Comparison
  const isBaseSegFallback =
    !baseSegRes || !baseSegRes.available || baseSegRes.source === "heuristic-fallback" || !baseSegRes.cluster_name;
  const isSimSegFallback =
    !simSegRes || !simSegRes.available || simSegRes.source === "heuristic-fallback" || !simSegRes.cluster_name;

  const baseClusterHeuristic = getHeuristicCluster(simResult.baseline.savingsRate, baselineSegInput.expense_ratio);
  const simClusterHeuristic = getHeuristicCluster(simResult.simulated.savingsRate, simulatedSegInput.expense_ratio);

  const clusterComparison = {
    baseline: {
      cluster_id: !isBaseSegFallback ? baseSegRes.cluster_id : baseClusterHeuristic.cluster_id,
      cluster_name: !isBaseSegFallback ? baseSegRes.cluster_name : baseClusterHeuristic.cluster_name,
      description: !isBaseSegFallback ? baseSegRes.description : baseClusterHeuristic.description,
      recommendation: !isBaseSegFallback ? baseSegRes.recommendation : baseClusterHeuristic.recommendation,
      pca_coordinates: !isBaseSegFallback ? (baseSegRes.pca_coordinates || null) : null,
      isEstimated: isBaseSegFallback,
      source: isBaseSegFallback ? "heuristic-fallback" : (baseSegRes.source || "python-kmeans"),
    },
    simulated: {
      cluster_id: !isSimSegFallback ? simSegRes.cluster_id : simClusterHeuristic.cluster_id,
      cluster_name: !isSimSegFallback ? simSegRes.cluster_name : simClusterHeuristic.cluster_name,
      description: !isSimSegFallback ? simSegRes.description : simClusterHeuristic.description,
      recommendation: !isSimSegFallback ? simSegRes.recommendation : simClusterHeuristic.recommendation,
      pca_coordinates: !isSimSegFallback ? (simSegRes.pca_coordinates || null) : null,
      isEstimated: isSimSegFallback,
      source: isSimSegFallback ? "heuristic-fallback" : (simSegRes.source || "python-kmeans"),
    },
    isEstimated: isBaseSegFallback || isSimSegFallback,
    source: (!isBaseSegFallback && !isSimSegFallback) ? "python-kmeans" : "heuristic-fallback",
  };

  // 5. Resolve Forecast Comparison
  const isBaseForecastFallback =
    !baseForecastRes || !baseForecastRes.available || baseForecastRes.source === "heuristic-fallback" || !Array.isArray(baseForecastRes.predictions);
  const isSimForecastFallback =
    !simForecastRes || !simForecastRes.available || simForecastRes.source === "heuristic-fallback" || !Array.isArray(simForecastRes.predictions);

  const basePreds = !isBaseForecastFallback
    ? baseForecastRes.predictions
    : getHeuristicForecast(simResult.baseline.monthlyExpenses, 3);
  const simPreds = !isSimForecastFallback
    ? simForecastRes.predictions
    : getHeuristicForecast(simResult.simulated.monthlyExpenses, 3);

  const comparisonPoints = [0, 1, 2].map((idx) => {
    const b = basePreds[idx] || { month: `Month +${idx + 1}`, predicted_expense: simResult.baseline.monthlyExpenses };
    const s = simPreds[idx] || { month: b.month || `Month +${idx + 1}`, predicted_expense: simResult.simulated.monthlyExpenses };
    const bAmt = Math.round(Number(b.predicted_expense) || 0);
    const sAmt = Math.round(Number(s.predicted_expense) || 0);
    return {
      month: b.month || `Month +${idx + 1}`,
      Baseline: bAmt,
      Simulated: sAmt,
      deltaExpense: sAmt - bAmt,
    };
  });

  const forecastComparison = {
    baseline: basePreds,
    simulated: simPreds,
    comparison: comparisonPoints,
    modelName: !isSimForecastFallback
      ? simForecastRes.model_name
      : (!isBaseForecastFallback ? baseForecastRes.model_name : "3-Month Moving Average (Estimated)"),
    isEstimated: isBaseForecastFallback || isSimForecastFallback,
    source: (!isBaseForecastFallback && !isSimForecastFallback) ? "python-ml" : "heuristic-fallback",
  };

  return {
    ...simResult,
    riskComparison,
    clusterComparison,
    forecastComparison,
    isEstimated: riskComparison.isEstimated || clusterComparison.isEstimated || forecastComparison.isEstimated,
  };
}

/**
 * Runs a scenario simulation against the authenticated user's transaction history.
 * Strictly user-scoped and purely in-memory (zero database modifications).
 */
async function simulateUserTransactions(userId, adjustments = {}) {
  const id = userId?._id || userId?.id || userId;
  const transactions = await Transaction.find({ userId: id })
    .sort({ date: -1 })
    .lean();

  if (!transactions || transactions.length === 0) {
    return {
      hasData: false,
      transactionCount: 0,
      baseline: calculateBaselineMetrics([]),
      simulated: null,
      deltas: null,
      categoryComparison: [],
      goalFeasibility: null,
      insights: [],
      riskComparison: null,
      clusterComparison: null,
      forecastComparison: null,
    };
  }

  const baseline = calculateBaselineMetrics(transactions);
  const simResult = computeScenarioSimulation(baseline, adjustments);
  const enriched = await enrichSimulationWithML(simResult, transactions);
  return {
    hasData: true,
    transactionCount: transactions.length,
    ...enriched,
  };
}

module.exports = {
  calculateBaselineMetrics,
  computeScenarioSimulation,
  simulateUserTransactions,
  enrichSimulationWithML,
  calculateDiscretionaryRatio,
  getHeuristicRisk,
  getHeuristicCluster,
  getHeuristicForecast,
};
