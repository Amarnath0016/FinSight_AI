const { HEALTH_SCORE_CONSTANTS } = require("../config/constants");

/**
 * Normalizes an amount safely.
 */
function toValidAmount(value) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

/**
 * Checks if a category name represents essential living expenses.
 */
function isEssentialCategory(category) {
  if (!category || typeof category !== "string") return false;
  const clean = category.trim().toLowerCase();
  return HEALTH_SCORE_CONSTANTS.ESSENTIAL_CATEGORIES.some((keyword) =>
    clean.includes(keyword)
  );
}

/**
 * Pure function: Extracts and computes feature vector from raw transactions.
 * Never returns NaN or Infinity. Safe for zero income, zero debt, single month, or empty arrays.
 *
 * @param {Array<Object>} transactions
 * @returns {Object} Feature dictionary
 */
function computeFinancialFeatures(transactions = []) {
  const safeList = Array.isArray(transactions) ? transactions : [];

  if (safeList.length === 0) {
    return {
      totalIncome: 0,
      totalExpense: 0,
      totalDebt: 0,
      netSavings: 0,
      monthlyIncome: 0,
      monthlyExpense: 0,
      monthlyDebt: 0,
      monthlySavings: 0,
      savingsRate: 0,
      debtToIncomeRatio: 0,
      emergencyFundRatio: 0,
      expenseVolatility: 0,
      categoryPercentages: {},
      averageTransactionSize: 0,
      transactionsPerMonth: 0,
      activeMonthsCount: 0,
      monthlyBreakdown: [],
      transactionCount: 0,
    };
  }

  let totalIncome = 0;
  let totalExpense = 0;
  let totalDebt = 0;
  let totalEssentialExpense = 0;
  let totalAmountSum = 0;

  const categoryExpenseMap = new Map();
  const monthlyMap = new Map(); // "YYYY-MM" -> { income, expense, debt, essential }

  for (const tx of safeList) {
    const amount = toValidAmount(tx.amount);
    const type = String(tx.type || "").trim().toLowerCase();
    const rawCategory = typeof tx.category === "string" && tx.category.trim()
      ? tx.category.trim()
      : "Uncategorized";
    const date = typeof tx.date === "string" ? tx.date.trim() : "";
    const month = date.length >= 7 ? date.slice(0, 7) : "Unknown";

    totalAmountSum += amount;

    // Init month container
    if (!monthlyMap.has(month)) {
      monthlyMap.set(month, { income: 0, expense: 0, debt: 0, essential: 0, count: 0 });
    }
    const mData = monthlyMap.get(month);
    mData.count += 1;

    if (type === "income") {
      totalIncome += amount;
      mData.income += amount;
    } else if (type === "debt") {
      totalDebt += amount;
      mData.debt += amount;
      mData.essential += amount; // Debt repayments / EMIs are mandatory obligations
    } else {
      // Default to expense
      totalExpense += amount;
      mData.expense += amount;

      if (isEssentialCategory(rawCategory)) {
        totalEssentialExpense += amount;
        mData.essential += amount;
      }

      categoryExpenseMap.set(
        rawCategory,
        (categoryExpenseMap.get(rawCategory) || 0) + amount
      );
    }
  }

  // Active months count
  const validMonths = Array.from(monthlyMap.keys()).filter((m) => m !== "Unknown");
  const activeMonthsCount = Math.max(1, validMonths.length);

  // Monthly averages
  const monthlyIncome = Number((totalIncome / activeMonthsCount).toFixed(2));
  const monthlyExpense = Number((totalExpense / activeMonthsCount).toFixed(2));
  const monthlyDebt = Number((totalDebt / activeMonthsCount).toFixed(2));
  const netSavings = Number((totalIncome - (totalExpense + totalDebt)).toFixed(2));
  const monthlySavings = Number((netSavings / activeMonthsCount).toFixed(2));

  // Savings rate: netSavings / totalIncome (clamped [-1, 1], 0 if totalIncome <= 0)
  let savingsRate = 0;
  if (totalIncome > 0) {
    savingsRate = Number(
      Math.max(-1, Math.min(1, (totalIncome - (totalExpense + totalDebt)) / totalIncome)).toFixed(4)
    );
  }

  // Debt-To-Income (DTI): monthlyDebt / monthlyIncome (or totalDebt / totalIncome)
  let debtToIncomeRatio = 0;
  if (totalIncome > 0) {
    debtToIncomeRatio = Number((totalDebt / totalIncome).toFixed(4));
  } else if (totalDebt > 0) {
    debtToIncomeRatio = 1.0; // Has debt but zero income
  }

  // Emergency Fund Ratio: savings / avg monthly essential expenses
  // Essential baseline: if user hasn't explicitly categorized essentials, fall back to 60% of avg monthly expense + debt
  const avgMonthlyEssential = totalEssentialExpense > 0
    ? totalEssentialExpense / activeMonthsCount + monthlyDebt
    : Math.max(1, monthlyExpense * 0.6 + monthlyDebt);

  let emergencyFundRatio = 0;
  if (netSavings > 0 && avgMonthlyEssential > 0) {
    emergencyFundRatio = Number((netSavings / avgMonthlyEssential).toFixed(2));
  }

  // Expense Volatility: Coefficient of Variation (CV = stdDev / mean) of monthly expenses
  let expenseVolatility = 0;
  if (validMonths.length > 1) {
    const monthlyExpenseValues = validMonths.map(
      (m) => monthlyMap.get(m).expense + monthlyMap.get(m).debt
    );
    const mean = monthlyExpenseValues.reduce((s, v) => s + v, 0) / monthlyExpenseValues.length;
    if (mean > 0) {
      const variance =
        monthlyExpenseValues.reduce((s, v) => s + Math.pow(v - mean, 2), 0) /
        monthlyExpenseValues.length;
      const stdDev = Math.sqrt(variance);
      expenseVolatility = Number((stdDev / mean).toFixed(4));
    }
  }

  // Category percentages
  const categoryPercentages = {};
  if (totalExpense > 0) {
    for (const [cat, amt] of categoryExpenseMap.entries()) {
      categoryPercentages[cat] = Number(((amt / totalExpense) * 100).toFixed(1));
    }
  }

  // Average transaction size & frequency
  const transactionCount = safeList.length;
  const averageTransactionSize =
    transactionCount > 0 ? Number((totalAmountSum / transactionCount).toFixed(2)) : 0;
  const transactionsPerMonth = Number((transactionCount / activeMonthsCount).toFixed(1));

  // Monthly breakdown sorted chronologically
  const monthlyBreakdown = validMonths.sort().map((m) => {
    const d = monthlyMap.get(m);
    return {
      month: m,
      income: Number(d.income.toFixed(2)),
      expense: Number(d.expense.toFixed(2)),
      debt: Number(d.debt.toFixed(2)),
      net: Number((d.income - (d.expense + d.debt)).toFixed(2)),
      transactionCount: d.count,
    };
  });

  return {
    totalIncome: Number(totalIncome.toFixed(2)),
    totalExpense: Number(totalExpense.toFixed(2)),
    totalDebt: Number(totalDebt.toFixed(2)),
    netSavings,
    monthlyIncome,
    monthlyExpense,
    monthlyDebt,
    monthlySavings,
    savingsRate,
    debtToIncomeRatio,
    emergencyFundRatio,
    expenseVolatility,
    categoryPercentages,
    averageTransactionSize,
    transactionsPerMonth,
    activeMonthsCount,
    monthlyBreakdown,
    transactionCount,
  };
}

module.exports = {
  computeFinancialFeatures,
  isEssentialCategory,
  toValidAmount,
};
