const { HEALTH_SCORE_CONSTANTS } = require("../config/constants");

/**
 * Evaluates savings rate (weight: 30)
 */
function evaluateSavings(savingsRate) {
  const maxScore = HEALTH_SCORE_CONSTANTS.WEIGHTS.SAVINGS;
  let score = 0;
  let explanation = "No savings recorded; expenses meet or exceed income.";

  if (savingsRate <= 0) {
    score = 0;
  } else {
    for (const tier of HEALTH_SCORE_CONSTANTS.SAVINGS_RATE_THRESHOLDS) {
      if (savingsRate >= tier.min) {
        score = tier.score;
        explanation = `Healthy savings rate of ${(savingsRate * 100).toFixed(1)}% (${tier.label}).`;
        break;
      }
    }
  }

  return {
    key: "savings",
    name: "Savings Rate",
    weight: maxScore,
    maxScore,
    score,
    value: `${(savingsRate * 100).toFixed(1)}%`,
    explanation,
  };
}

/**
 * Evaluates debt-to-income ratio (weight: 25)
 */
function evaluateDebt(debtToIncomeRatio, totalDebt, totalIncome) {
  const maxScore = HEALTH_SCORE_CONSTANTS.WEIGHTS.DEBT;
  let score = 2; // base score if exceeding 45%
  let explanation = `Debt-to-income ratio is elevated at ${(debtToIncomeRatio * 100).toFixed(1)}%.`;

  if (totalDebt === 0) {
    score = maxScore;
    explanation = "Zero debt load detected. Excellent debt-free standing.";
  } else if (totalIncome <= 0 && totalDebt > 0) {
    score = 0;
    explanation = "Recorded debt with no recorded income.";
  } else {
    for (const tier of HEALTH_SCORE_CONSTANTS.DTI_THRESHOLDS) {
      if (debtToIncomeRatio <= tier.max) {
        score = tier.score;
        explanation = `Manageable debt obligation at ${(debtToIncomeRatio * 100).toFixed(1)}% of income (${tier.label}).`;
        break;
      }
    }
  }

  return {
    key: "debt",
    name: "Debt Burden (DTI)",
    weight: maxScore,
    maxScore,
    score,
    value: `${(debtToIncomeRatio * 100).toFixed(1)}%`,
    explanation,
  };
}

/**
 * Evaluates emergency fund buffer (weight: 20)
 */
function evaluateEmergencyFund(emergencyFundRatio) {
  const maxScore = HEALTH_SCORE_CONSTANTS.WEIGHTS.EMERGENCY_FUND;
  let score = 0;
  let explanation = "No emergency cushion identified; build a 1-month initial buffer.";

  if (emergencyFundRatio <= 0) {
    score = 0;
  } else {
    for (const tier of HEALTH_SCORE_CONSTANTS.EMERGENCY_FUND_THRESHOLDS) {
      if (emergencyFundRatio >= tier.min) {
        score = tier.score;
        explanation = `Current savings can cover ${emergencyFundRatio.toFixed(1)} months of essential living costs (${tier.label}).`;
        break;
      }
    }
  }

  return {
    key: "emergencyFund",
    name: "Emergency Fund Buffer",
    weight: maxScore,
    maxScore,
    score,
    value: `${emergencyFundRatio.toFixed(1)} mo`,
    explanation,
  };
}

/**
 * Evaluates expense predictability / volatility (weight: 15)
 */
function evaluateVolatility(expenseVolatility, activeMonthsCount) {
  const maxScore = HEALTH_SCORE_CONSTANTS.WEIGHTS.VOLATILITY;
  let score = 2;
  let explanation = "Spending varies significantly from month to month.";

  if (activeMonthsCount <= 1) {
    score = maxScore;
    explanation = "Baseline expenditure profile established with 1 month of records.";
  } else {
    for (const tier of HEALTH_SCORE_CONSTANTS.VOLATILITY_THRESHOLDS) {
      if (expenseVolatility <= tier.max) {
        score = tier.score;
        explanation = `Low expense volatility (CV ${(expenseVolatility * 100).toFixed(1)}%), indicating disciplined budgeting.`;
        break;
      }
    }
  }

  return {
    key: "volatility",
    name: "Spending Stability",
    weight: maxScore,
    maxScore,
    score,
    value: activeMonthsCount <= 1 ? "Baseline" : `CV ${(expenseVolatility * 100).toFixed(1)}%`,
    explanation,
  };
}

/**
 * Evaluates spending balance (weight: 10)
 */
function evaluateSpendingBalance(totalExpense, totalIncome) {
  const maxScore = HEALTH_SCORE_CONSTANTS.WEIGHTS.SPENDING_BALANCE;
  let score = 0;
  let explanation = "Living at or above total income.";

  if (totalIncome <= 0) {
    return {
      key: "spendingBalance",
      name: "Spending Balance",
      weight: maxScore,
      maxScore,
      score: 0,
      value: "N/A",
      explanation: "Income not yet recorded.",
    };
  }

  const expenseRatio = totalExpense / totalIncome;

  for (const tier of HEALTH_SCORE_CONSTANTS.SPENDING_BALANCE_THRESHOLDS) {
    if (expenseRatio <= tier.max) {
      score = tier.score;
      explanation = `Expenditures consume ${(expenseRatio * 100).toFixed(1)}% of income (${tier.label}).`;
      break;
    }
  }

  return {
    key: "spendingBalance",
    name: "Spending Balance",
    weight: maxScore,
    maxScore,
    score,
    value: `${(expenseRatio * 100).toFixed(1)}%`,
    explanation,
  };
}

/**
 * Determines score grade label.
 */
function getScoreLabel(score) {
  if (score >= 80) return "Excellent";
  if (score >= 65) return "Good";
  if (score >= 50) return "Fair";
  if (score >= 35) return "Needs Attention";
  return "At Risk";
}

/**
 * Generates tailored, educational financial improvement tips.
 */
function generateImprovementTips(features, components) {
  const tips = [];

  const savingsComp = components.find((c) => c.key === "savings");
  const debtComp = components.find((c) => c.key === "debt");
  const emergencyComp = components.find((c) => c.key === "emergencyFund");
  const volatilityComp = components.find((c) => c.key === "volatility");

  if (features.totalIncome <= 0) {
    tips.push({
      priority: "high",
      title: "Record your primary income",
      advice: "Add recurring paycheck or income records to establish an accurate savings baseline.",
    });
  }

  if (savingsComp && savingsComp.score < 20) {
    tips.push({
      priority: "high",
      title: "Target the 50/30/20 savings rule",
      advice: "Aim to allocate at least 20% of net income toward savings and investments before non-essential purchases.",
    });
  }

  if (debtComp && debtComp.score < 18) {
    tips.push({
      priority: "high",
      title: "Accelerate debt paydown",
      advice: "Consider the avalanche or snowball method to lower your DTI below the recommended 36% threshold.",
    });
  }

  if (emergencyComp && emergencyComp.score < 14) {
    tips.push({
      priority: "medium",
      title: "Build a 3-month emergency safety net",
      advice: "Keep 3 to 6 months of mandatory living expenses liquid in a high-yield savings account or liquid fund.",
    });
  }

  if (volatilityComp && volatilityComp.score < 12) {
    tips.push({
      priority: "medium",
      title: "Smooth out discretionary spending",
      advice: "Cap impulse shopping and irregular expenses by setting category budget limits.",
    });
  }

  if (tips.length === 0) {
    tips.push({
      priority: "low",
      title: "Maintain financial discipline",
      advice: "Your financial indicators are strong. Review investment allocations and tax optimization for surplus capital.",
    });
  }

  return tips;
}

/**
 * Pure function: Computes the weighted financial health score (0-100) from features.
 *
 * @param {Object} features
 * @returns {Object} Comprehensive health score report
 */
function computeHealthScore(features) {
  if (!features || typeof features !== "object") {
    features = {};
  }

  const totalIncome = features.totalIncome || 0;
  const totalExpense = features.totalExpense || 0;
  const totalDebt = features.totalDebt || 0;
  const savingsRate = features.savingsRate || 0;
  const debtToIncomeRatio = features.debtToIncomeRatio || 0;
  const emergencyFundRatio = features.emergencyFundRatio || 0;
  const expenseVolatility = features.expenseVolatility || 0;
  const activeMonthsCount = features.activeMonthsCount || 1;

  const components = [
    evaluateSavings(savingsRate),
    evaluateDebt(debtToIncomeRatio, totalDebt, totalIncome),
    evaluateEmergencyFund(emergencyFundRatio),
    evaluateVolatility(expenseVolatility, activeMonthsCount),
    evaluateSpendingBalance(totalExpense, totalIncome),
  ];

  const totalScore = Math.min(
    100,
    Math.max(0, components.reduce((sum, comp) => sum + comp.score, 0))
  );

  const label = getScoreLabel(totalScore);

  // Plain-English explanation
  const strongest = [...components].sort((a, b) => b.score / b.maxScore - a.score / a.maxScore)[0];
  const weakest = [...components].sort((a, b) => a.score / a.maxScore - b.score / b.maxScore)[0];

  const explanation =
    `Your overall financial health is rated ${label} (${totalScore}/100). ` +
    `Your strongest area is ${strongest.name} (${strongest.score}/${strongest.maxScore} pts). ` +
    (weakest.score < weakest.maxScore
      ? `The primary opportunity for improvement is ${weakest.name} (${weakest.score}/${weakest.maxScore} pts).`
      : "All evaluated financial pillars meet or exceed target benchmarks.");

  const improvementTips = generateImprovementTips(features, components);

  return {
    totalScore,
    label,
    formulaVersion: HEALTH_SCORE_CONSTANTS.FORMULA_VERSION,
    components,
    explanation,
    improvementTips,
  };
}

module.exports = {
  computeHealthScore,
  evaluateSavings,
  evaluateDebt,
  evaluateEmergencyFund,
  evaluateVolatility,
  evaluateSpendingBalance,
  getScoreLabel,
};
