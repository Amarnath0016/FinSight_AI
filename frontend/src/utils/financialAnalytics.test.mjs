
import test from "node:test";
import assert from "node:assert/strict";

import {
  filterTransactions,
  calculateFinancialSummary,
  getCategoryExpenseBreakdown,
  getUniqueCategories,
  formatMonthLabel,
} from "./financialAnalytics.js";

const transactions = [
  {
    title: "Monthly salary",
    amount: 40000,
    type: "income",
    category: "Salary",
    date: "2026-10-01",
  },
  {
    title: "Groceries",
    amount: 3000,
    type: "expense",
    category: "Food",
    date: "2026-10-03",
  },
  {
    title: "Vegetables",
    amount: 1000,
    type: "expense",
    category: "Food",
    date: "2026-10-05",
  },
  {
    title: "Internet bill",
    amount: 1000,
    type: "expense",
    category: "Utilities",
    date: "2026-10-10",
  },
];

test("calculates income, expenses, debt, net savings and savings rate", () => {
  assert.deepEqual(calculateFinancialSummary(transactions), {
    totalIncome: 40000,
    totalExpenses: 5000,
    totalDebt: 0,
    netSavings: 35000,
    savingsRate: 87.5,
  });

  const withDebt = [
    ...transactions,
    {
      _id: "tx-debt",
      title: "Home Loan EMI",
      amount: 10000,
      type: "debt",
      category: "EMI",
      date: "2026-09-04",
    },
  ];
  assert.deepEqual(calculateFinancialSummary(withDebt), {
    totalIncome: 40000,
    totalExpenses: 5000,
    totalDebt: 10000,
    netSavings: 25000,
    savingsRate: 62.5,
  });
});

test("searches transaction titles without case sensitivity", () => {
  const result = filterTransactions(transactions, {
    search: "GROCERIES",
  });

  assert.equal(result.length, 1);
  assert.equal(result[0].title, "Groceries");
});

test("searches transactions by merchant", () => {
  const txsWithMerchant = [
    ...transactions,
    { title: "Coffee", merchant: "Starbucks", amount: 250, type: "expense", category: "Food", date: "2026-10-12" },
  ];
  const result = filterTransactions(txsWithMerchant, {
    search: "STARBUCKS",
  });

  assert.equal(result.length, 1);
  assert.equal(result[0].title, "Coffee");
  assert.equal(result[0].merchant, "Starbucks");
});

test("filters by transaction type and category", () => {
  const result = filterTransactions(transactions, {
    type: "expense",
    category: "Food",
  });

  assert.equal(result.length, 2);
  assert.ok(result.every((item) => item.type === "expense"));
});

test("includes both date-range boundaries", () => {
  const result = filterTransactions(transactions, {
    startDate: "2026-10-03",
    endDate: "2026-10-05",
  });

  assert.deepEqual(
    result.map((item) => item.title),
    ["Groceries", "Vegetables"]
  );
});

test("returns no results for a reversed date range", () => {
  assert.deepEqual(
    filterTransactions(transactions, {
      startDate: "2026-10-10",
      endDate: "2026-10-01",
    }),
    []
  );
});

test("handles an empty dataset and zero income", () => {
  assert.deepEqual(calculateFinancialSummary([]), {
    totalIncome: 0,
    totalExpenses: 0,
    totalDebt: 0,
    netSavings: 0,
    savingsRate: null,
  });

  assert.equal(
    calculateFinancialSummary([
      {
        amount: 500,
        type: "expense",
      },
    ]).savingsRate,
    null
  );
});

test("formats YYYY-MM labels in UTC without timezone shift", () => {
  assert.equal(formatMonthLabel("2026-10", "long"), "October 2026");
  assert.equal(formatMonthLabel("2026-03", "short"), "Mar 2026");
});

test("aggregates category totals and percentages", () => {
  const result = getCategoryExpenseBreakdown(transactions);

  assert.deepEqual(result, [
    { category: "Food", amount: 4000, percentage: 80 },
    { category: "Utilities", amount: 1000, percentage: 20 },
  ]);
});

test("returns sorted unique categories", () => {
  assert.deepEqual(
    getUniqueCategories(transactions),
    ["Food", "Salary", "Utilities"]
  );
});

test("returns no category breakdown when there are no expenses", () => {
  assert.deepEqual(
    getCategoryExpenseBreakdown([
      {
        amount: 40000,
        type: "income",
        category: "Salary",
      },
    ]),
    []
  );
});
