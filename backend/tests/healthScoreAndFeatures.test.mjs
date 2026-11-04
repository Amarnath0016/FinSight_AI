import test from "node:test";
import assert from "node:assert/strict";
import {
  computeFinancialFeatures,
  isEssentialCategory,
  toValidAmount,
} from "../src/services/featureEngineering.service.js";
import {
  computeHealthScore,
  evaluateSavings,
  evaluateDebt,
  evaluateEmergencyFund,
  evaluateVolatility,
  evaluateSpendingBalance,
} from "../src/services/healthScore.service.js";

// --- Fixture 1: High Saver & Stable (User A) ---
const userA_Transactions = [
  // Month 1
  { title: "Salary", amount: 100000, type: "income", category: "Salary", date: "2026-08-01" },
  { title: "Rent", amount: 18000, type: "expense", category: "Housing", date: "2026-08-02" },
  { title: "Groceries", amount: 8000, type: "expense", category: "Food", date: "2026-08-05" },
  { title: "Electricity", amount: 4000, type: "expense", category: "Utilities", date: "2026-08-10" },

  // Month 2
  { title: "Salary", amount: 100000, type: "income", category: "Salary", date: "2026-09-01" },
  { title: "Rent", amount: 18000, type: "expense", category: "Housing", date: "2026-09-02" },
  { title: "Groceries", amount: 10000, type: "expense", category: "Food", date: "2026-09-05" },
  { title: "Electricity", amount: 4000, type: "expense", category: "Utilities", date: "2026-09-10" },

  // Month 3
  { title: "Salary", amount: 100000, type: "income", category: "Salary", date: "2026-10-01" },
  { title: "Rent", amount: 18000, type: "expense", category: "Housing", date: "2026-10-02" },
  { title: "Groceries", amount: 6000, type: "expense", category: "Food", date: "2026-10-05" },
  { title: "Electricity", amount: 4000, type: "expense", category: "Utilities", date: "2026-10-10" },
];

test("User A (High Saver): accurately computes features and full 100 score", () => {
  const features = computeFinancialFeatures(userA_Transactions);

  assert.equal(features.totalIncome, 300000);
  assert.equal(features.totalExpense, 90000);
  assert.equal(features.totalDebt, 0);
  assert.equal(features.netSavings, 210000);
  assert.equal(features.activeMonthsCount, 3);
  assert.equal(features.monthlyIncome, 100000);
  assert.equal(features.monthlyExpense, 30000);
  assert.equal(features.savingsRate, 0.7);
  assert.equal(features.debtToIncomeRatio, 0);
  assert.equal(features.emergencyFundRatio, 7); // 210000 / 30000
  assert.ok(features.expenseVolatility <= 0.1, "CV should be ~0.054");

  const scoreResult = computeHealthScore(features);
  assert.equal(scoreResult.totalScore, 100);
  assert.equal(scoreResult.label, "Excellent");
  assert.equal(scoreResult.components.length, 5);
  assert.ok(scoreResult.components.every((c) => c.score === c.maxScore));
});

// --- Fixture 2: Moderate Earner with Heavy Debt & Volatile Spending (User B) ---
const userB_Transactions = [
  // Month 1
  { title: "Salary", amount: 50000, type: "income", category: "Salary", date: "2026-09-01" },
  { title: "Food", amount: 15000, type: "expense", category: "Food", date: "2026-09-05" },
  { title: "Car Loan", amount: 20000, type: "debt", category: "Loans", date: "2026-09-10" },

  // Month 2
  { title: "Salary", amount: 50000, type: "income", category: "Salary", date: "2026-10-01" },
  { title: "Shopping & Dining", amount: 35000, type: "expense", category: "Shopping", date: "2026-10-08" },
  { title: "Car Loan", amount: 20000, type: "debt", category: "Loans", date: "2026-10-10" },
];

test("User B (Moderate Earner with Heavy Debt): evaluates DTI penalty and volatility", () => {
  const features = computeFinancialFeatures(userB_Transactions);

  assert.equal(features.totalIncome, 100000);
  assert.equal(features.totalExpense, 50000);
  assert.equal(features.totalDebt, 40000);
  assert.equal(features.netSavings, 10000);
  assert.equal(features.savingsRate, 0.1); // 10%
  assert.equal(features.debtToIncomeRatio, 0.4); // 40%

  const scoreResult = computeHealthScore(features);
  assert.equal(scoreResult.totalScore, 45);
  assert.equal(scoreResult.label, "Needs Attention");

  const debtComp = scoreResult.components.find((c) => c.key === "debt");
  assert.equal(debtComp.score, 8, "40% DTI should receive 8 points");

  const savingsComp = scoreResult.components.find((c) => c.key === "savings");
  assert.equal(savingsComp.score, 15, "10% savings rate should receive 15 points");
});

// --- Fixture 3: Deficit Spender (User C) ---
const userC_Transactions = [
  { title: "Monthly Salary", amount: 40000, type: "income", category: "Salary", date: "2026-10-01" },
  { title: "Apartment Rent", amount: 25000, type: "expense", category: "Housing", date: "2026-10-02" },
  { title: "Credit Card Overspend", amount: 20000, type: "expense", category: "Shopping", date: "2026-10-15" },
  { title: "Personal Loan", amount: 5000, type: "debt", category: "Loans", date: "2026-10-20" },
];

test("User C (Deficit Spender): penalizes cash flow deficit and zero emergency fund", () => {
  const features = computeFinancialFeatures(userC_Transactions);

  assert.equal(features.totalIncome, 40000);
  assert.equal(features.totalExpense, 45000);
  assert.equal(features.totalDebt, 5000);
  assert.equal(features.netSavings, -10000);
  assert.equal(features.savingsRate, -0.25);
  assert.equal(features.emergencyFundRatio, 0);

  const scoreResult = computeHealthScore(features);
  assert.equal(scoreResult.totalScore, 37);

  const savingsComp = scoreResult.components.find((c) => c.key === "savings");
  assert.equal(savingsComp.score, 0, "Negative savings rate should score 0");

  const emergencyComp = scoreResult.components.find((c) => c.key === "emergencyFund");
  assert.equal(emergencyComp.score, 0, "Zero emergency fund should score 0");

  const spendingComp = scoreResult.components.find((c) => c.key === "spendingBalance");
  assert.equal(spendingComp.score, 0, "Spending exceeding income should score 0");
});

// --- Edge Cases ---
test("Edge case: Empty transactions array returns safe zeros and does not throw", () => {
  const features = computeFinancialFeatures([]);
  assert.equal(features.totalIncome, 0);
  assert.equal(features.totalExpense, 0);
  assert.equal(features.savingsRate, 0);
  assert.equal(features.debtToIncomeRatio, 0);
  assert.equal(features.emergencyFundRatio, 0);
  assert.equal(features.expenseVolatility, 0);

  const score = computeHealthScore(features);
  assert.equal(score.totalScore, 40); // 25 (zero debt) + 15 (baseline volatility) + 0 + 0 + 0
  assert.equal(score.label, "Needs Attention");
});

test("Edge case: Zero income with expenses handles division safely", () => {
  const features = computeFinancialFeatures([
    { title: "Food", amount: 5000, type: "expense", category: "Food", date: "2026-10-01" },
  ]);

  assert.equal(features.totalIncome, 0);
  assert.equal(features.totalExpense, 5000);
  assert.equal(features.savingsRate, 0);
  assert.equal(features.debtToIncomeRatio, 0);
  assert.ok(Number.isFinite(features.emergencyFundRatio));

  const score = computeHealthScore(features);
  assert.ok(Number.isFinite(score.totalScore));
});

test("Edge case: Single month with missing categories groups as Uncategorized without NaN", () => {
  const features = computeFinancialFeatures([
    { title: "Pay", amount: 50000, type: "income", category: "", date: "2026-10-01" },
    { title: "Misc Expense", amount: 20000, type: "expense", date: "2026-10-05" },
  ]);

  assert.equal(features.categoryPercentages["Uncategorized"], 100);
  assert.equal(features.expenseVolatility, 0); // 1 month of data = 0 variance
  assert.ok(Number.isFinite(features.savingsRate));
});

test("toValidAmount and isEssentialCategory helper functions validate properly", () => {
  assert.equal(toValidAmount("1500.50"), 1500.5);
  assert.equal(toValidAmount(-50), 0);
  assert.equal(toValidAmount(NaN), 0);
  assert.equal(toValidAmount("invalid"), 0);

  assert.equal(isEssentialCategory("Groceries & Food"), true);
  assert.equal(isEssentialCategory("Electricity & Power"), true);
  assert.equal(isEssentialCategory("Luxury Cruise Vacation"), false);
});
