const Budget = require("../models/Budget");
const Transaction = require("../models/Transaction");

/**
 * Calculates budget pacing, burn rate, and projected end-of-month status.
 * Pure function: Zero mutations to database or inputs.
 *
 * @param {Array} budgets - Array of budget objects ({ category, monthlyLimit })
 * @param {Array} currentMonthTransactions - Array of expense transactions for the current calendar month
 * @param {Date} asOfDate - Date to evaluate against (defaults to now)
 * @returns {Object} Comprehensive category pacing report
 */
function calculateBudgetPacing(
  budgets = [],
  currentMonthTransactions = [],
  asOfDate = new Date()
) {
  const date = asOfDate instanceof Date && !isNaN(asOfDate.getTime()) ? asOfDate : new Date();
  const currentDay = date.getDate();
  const daysInMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const monthElapsedPercent = Number(((currentDay / daysInMonth) * 100).toFixed(1));

  // Aggregate current month expense spending by category
  const spentByCategory = {};
  for (const tx of currentMonthTransactions) {
    if (tx && tx.type === "expense" && Number(tx.amount) > 0) {
      const cat = String(tx.category || "Uncategorized").trim();
      spentByCategory[cat] = (spentByCategory[cat] || 0) + Number(tx.amount);
    }
  }

  let totalBudget = 0;
  let totalSpent = 0;

  const categoryReports = (budgets || []).map((b) => {
    const category = b.category;
    const monthlyLimit = Number(b.monthlyLimit) || 0;
    const spent = Math.round(spentByCategory[category] || 0);
    const remaining = Math.max(0, monthlyLimit - spent);
    const percentUsed = monthlyLimit > 0 ? Number(((spent / monthlyLimit) * 100).toFixed(1)) : 0;

    // Daily burn rate & end-of-month projection
    const dailyVelocity = currentDay > 0 ? spent / currentDay : 0;
    const projectedMonthEnd = Math.round(dailyVelocity * daysInMonth);
    const projectedOverspend = projectedMonthEnd - monthlyLimit;

    let status = "on_track";
    let statusLabel = "On Track";

    if (spent > monthlyLimit) {
      status = "exceeded";
      statusLabel = "Over Budget";
    } else if (projectedMonthEnd > monthlyLimit) {
      status = "at_risk";
      statusLabel = "Pacing Fast (At Risk)";
    }

    totalBudget += monthlyLimit;
    totalSpent += spent;

    return {
      id: b._id || category,
      category,
      monthlyLimit,
      spent,
      remaining,
      percentUsed,
      dailyVelocity: Math.round(dailyVelocity),
      projectedMonthEnd,
      projectedOverspend,
      status,
      statusLabel,
    };
  });

  const totalRemaining = Math.max(0, totalBudget - totalSpent);
  const totalPercentUsed = totalBudget > 0 ? Number(((totalSpent / totalBudget) * 100).toFixed(1)) : 0;

  return {
    asOfDay: currentDay,
    daysInMonth,
    daysRemaining: daysInMonth - currentDay,
    monthElapsedPercent,
    totalBudget,
    totalSpent,
    totalRemaining,
    totalPercentUsed,
    categoryBudgets: categoryReports,
  };
}

/**
 * Loads user budgets and selected/current month's transactions to generate real-time pacing.
 */
async function getUserBudgetPacing(userId, month = null) {
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  let targetMonth =
    month && /^\d{4}-(0[1-9]|1[0-2])$/.test(String(month).trim())
      ? String(month).trim()
      : null;

  if (!targetMonth) {
    const latestExpense = await Transaction.findOne({
      userId,
      type: "expense",
    })
      .sort({ date: -1 })
      .select("date")
      .lean();

    if (latestExpense?.date && /^\d{4}-\d{2}/.test(latestExpense.date)) {
      targetMonth = latestExpense.date.slice(0, 7);
    } else {
      targetMonth = currentMonth;
    }
  }

  const [y, m] = targetMonth.split("-").map(Number);
  const startStr = `${targetMonth}-01`;
  const endStr = `${targetMonth}-31`;

  let asOfDate = now;
  if (targetMonth < currentMonth) {
    asOfDate = new Date(y, m, 0); // End of historical month
  } else if (targetMonth > currentMonth) {
    asOfDate = new Date(y, m - 1, 1); // Start of future month
  }

  const [budgets, transactions] = await Promise.all([
    Budget.find({ userId }).lean(),
    Transaction.find({
      userId,
      type: "expense",
      date: { $gte: startStr, $lte: endStr },
    }).lean(),
  ]);

  const pacing = calculateBudgetPacing(budgets, transactions, asOfDate);
  return {
    month: targetMonth,
    ...pacing,
  };
}

module.exports = {
  calculateBudgetPacing,
  getUserBudgetPacing,
};
