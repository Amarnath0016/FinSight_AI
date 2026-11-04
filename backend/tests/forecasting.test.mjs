import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { requestSpendingForecast } from "../src/services/ml.service.js";
import { computeFinancialFeatures } from "../src/services/featureEngineering.service.js";
import { getUserForecast } from "../src/controllers/mlController.js";
import Transaction from "../src/models/Transaction.js";
import ModelResult from "../src/models/ModelResult.js";

const sample16Months = [
  { month: "2025-07", expense: 38500, income: 65000, debt: 8500, net: 18000 },
  { month: "2025-08", expense: 41200, income: 65000, debt: 8500, net: 15300 },
  { month: "2025-09", expense: 39800, income: 70000, debt: 8500, net: 21700 },
  { month: "2025-10", expense: 46500, income: 75000, debt: 8500, net: 20000 },
  { month: "2025-11", expense: 44200, income: 65000, debt: 8500, net: 12300 },
  { month: "2025-12", expense: 42100, income: 65000, debt: 8500, net: 14400 },
  { month: "2026-01", expense: 36800, income: 65000, debt: 8500, net: 19700 },
  { month: "2026-02", expense: 37200, income: 65000, debt: 8500, net: 19300 },
  { month: "2026-03", expense: 39100, income: 80000, debt: 8500, net: 32400 },
  { month: "2026-04", expense: 38400, income: 65000, debt: 8500, net: 18100 },
  { month: "2026-05", expense: 40100, income: 72000, debt: 8500, net: 23400 },
  { month: "2026-06", expense: 39900, income: 65000, debt: 8500, net: 16600 },
  { month: "2026-07", expense: 41500, income: 65000, debt: 8500, net: 15000 },
  { month: "2026-08", expense: 42300, income: 65000, debt: 8500, net: 14200 },
  { month: "2026-09", expense: 43100, income: 75000, debt: 8500, net: 23400 },
  { month: "2026-10", expense: 48900, income: 90000, debt: 8500, net: 32600 },
];

test("requestSpendingForecast returns resilient moving-average fallback when ML service is offline", async () => {
  // Pass an unreachable customUrl to force fallback execution
  const fallbackResult = await requestSpendingForecast(sample16Months, "http://127.0.0.1:29999");

  assert.equal(fallbackResult.success, true);
  assert.equal(fallbackResult.available, false);
  assert.equal(fallbackResult.source, "heuristic-fallback");
  assert.equal(fallbackResult.forecast_horizon, 3);
  assert.equal(fallbackResult.predictions.length, 3);
  assert.equal(fallbackResult.is_low_confidence, false); // 16 months >= 6
  assert.ok(fallbackResult.model_name.includes("Moving Average"));

  const p1 = fallbackResult.predictions[0];
  assert.equal(p1.month, "2026-11");
  assert.ok(p1.predicted_expense > 0);
  assert.ok(p1.lower_bound <= p1.predicted_expense);
  assert.ok(p1.upper_bound >= p1.predicted_expense);
  assert.ok(p1.lower_bound >= 0);
});

test("requestSpendingForecast tags short history with is_low_confidence=true and warning", async () => {
  const shortHistory = sample16Months.slice(0, 3);
  const fallbackResult = await requestSpendingForecast(shortHistory, "http://127.0.0.1:29999");

  assert.equal(fallbackResult.success, true);
  assert.equal(fallbackResult.is_low_confidence, true);
  assert.ok(fallbackResult.warning.includes("limited"));
  assert.equal(fallbackResult.predictions.length, 3);
});

test("requestSpendingForecast handles empty series safely", async () => {
  const fallbackResult = await requestSpendingForecast([], "http://127.0.0.1:29999");

  assert.equal(fallbackResult.success, true);
  assert.equal(fallbackResult.is_low_confidence, true);
  assert.equal(fallbackResult.predictions.length, 3);
  assert.equal(fallbackResult.predictions[0].predicted_expense, 0);
});

test("computeFinancialFeatures compiles monthly series for forecasting", () => {
  const transactions = [
    { amount: 15000, type: "income", date: "2026-01-05", category: "Salary" },
    { amount: 5000, type: "expense", date: "2026-01-10", category: "Housing" },
    { amount: 2000, type: "debt", date: "2026-01-15", category: "Loans" },
    { amount: 6000, type: "expense", date: "2026-02-12", category: "Food" },
  ];

  const features = computeFinancialFeatures(transactions);
  assert.ok(Array.isArray(features.monthlyBreakdown));
  assert.equal(features.monthlyBreakdown.length, 2);
  assert.equal(features.monthlyBreakdown[0].month, "2026-01");
  assert.equal(features.monthlyBreakdown[0].expense, 5000);
  assert.equal(features.monthlyBreakdown[0].debt, 2000);
  assert.equal(features.monthlyBreakdown[0].income, 15000);
  assert.equal(features.monthlyBreakdown[1].month, "2026-02");
  assert.equal(features.monthlyBreakdown[1].expense, 6000);
});

test("getUserForecast controller retrieves user data, runs forecast, and stores in ModelResult", async () => {
  const testUserId = new mongoose.Types.ObjectId();
  const mockTransactions = [
    { amount: 60000, type: "income", date: "2026-01-01", category: "Salary" },
    { amount: 25000, type: "expense", date: "2026-01-15", category: "Housing" },
    { amount: 60000, type: "income", date: "2026-02-01", category: "Salary" },
    { amount: 26000, type: "expense", date: "2026-02-15", category: "Housing" },
  ];

  const origMlUrl = process.env.ML_SERVICE_URL;
  process.env.ML_SERVICE_URL = "http://127.0.0.1:59998"; // Fast connection refuse for test

  // Mock Transaction.find
  const origTxFind = Transaction.find;
  Transaction.find = (query) => {
    assert.equal(String(query.userId), String(testUserId));
    return {
      sort: () => ({
        lean: async () => mockTransactions,
      }),
    };
  };

  // Mock ModelResult.create
  let capturedModelDoc = null;
  const origModelCreate = ModelResult.create;
  ModelResult.create = async (doc) => {
    capturedModelDoc = {
      ...doc,
      _id: new mongoose.Types.ObjectId(),
      createdAt: new Date(),
    };
    return capturedModelDoc;
  };

  const req = {
    user: { id: testUserId },
  };

  let responseStatus = null;
  let responseBody = null;

  try {
    await new Promise((resolve, reject) => {
      const res = {
        status(code) {
          responseStatus = code;
          return this;
        },
        json(body) {
          responseBody = body;
          resolve();
          return this;
        },
      };
      getUserForecast(req, res, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });

    assert.equal(responseStatus, 200);
    assert.equal(responseBody.success, true);
    assert.ok(responseBody.data);
    assert.equal(responseBody.data.forecast_horizon, 3);
    assert.ok(capturedModelDoc);
    assert.equal(String(capturedModelDoc.userId), String(testUserId));
    assert.equal(capturedModelDoc.type, "spending_forecast");
    assert.equal(capturedModelDoc.modelVersion, "forecast-v1.0");
  } finally {
    Transaction.find = origTxFind;
    ModelResult.create = origModelCreate;
    process.env.ML_SERVICE_URL = origMlUrl;
  }
});
