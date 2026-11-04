import test from "node:test";
import assert from "node:assert/strict";
import {
  extractRiskFeaturesFromTransactions,
} from "../src/controllers/mlController.js";
import {
  requestRiskClassification,
  requestRiskModelInfo,
} from "../src/services/ml.service.js";

test("extractRiskFeaturesFromTransactions accurately extracts 5 risk features", () => {
  const transactions = [
    { type: "income", amount: 100000, date: "2026-08-01", category: "Salary" },
    { type: "expense", amount: 20000, date: "2026-08-05", category: "Rent" },
    { type: "expense", amount: 10000, date: "2026-08-10", category: "Groceries" },
    { type: "expense", amount: 15000, date: "2026-08-15", category: "Dining" },
    { type: "debt", amount: 15000, date: "2026-08-20", category: "Car Loan" },
    { type: "income", amount: 100000, date: "2026-09-01", category: "Salary" },
    { type: "expense", amount: 20000, date: "2026-09-05", category: "Rent" },
    { type: "expense", amount: 12000, date: "2026-09-10", category: "Groceries" },
    { type: "expense", amount: 18000, date: "2026-09-15", category: "Dining" },
    { type: "debt", amount: 15000, date: "2026-09-20", category: "Car Loan" },
  ];

  const { rawFeatures, riskInput } = extractRiskFeaturesFromTransactions(transactions);

  assert.equal(typeof riskInput.savings_rate, "number");
  assert.equal(typeof riskInput.debt_ratio, "number");
  assert.equal(typeof riskInput.emergency_fund_ratio, "number");
  assert.equal(typeof riskInput.expense_volatility, "number");
  assert.equal(typeof riskInput.discretionary_ratio, "number");

  assert.ok(riskInput.savings_rate > 0.3); // High saver
  assert.ok(riskInput.debt_ratio <= 0.2); // Low debt ratio (15k/100k)
  assert.ok(riskInput.discretionary_ratio > 0);
  assert.ok(!Number.isNaN(riskInput.expense_volatility));
});

test("extractRiskFeaturesFromTransactions handles empty transaction list safely", () => {
  const { riskInput } = extractRiskFeaturesFromTransactions([]);
  assert.equal(riskInput.savings_rate, 0);
  assert.equal(riskInput.debt_ratio, 0);
  assert.equal(riskInput.emergency_fund_ratio, 0);
  assert.equal(riskInput.expense_volatility, 0);
  assert.equal(riskInput.discretionary_ratio, 0.3);
});

test("requestRiskClassification provides graceful fallback when Python service is offline", async () => {
  const offlineUrl = "http://127.0.0.1:59998"; // Dedicated unused port

  const safeFeatures = {
    savings_rate: 0.40,
    debt_ratio: 0.10,
    emergency_fund_ratio: 5.0,
    expense_volatility: 0.10,
    discretionary_ratio: 0.20,
  };

  const result = await requestRiskClassification(safeFeatures, offlineUrl);
  assert.equal(result.available, false);
  assert.equal(result.source, "heuristic-fallback");
  assert.equal(result.predicted_class, "Low");
  assert.ok(result.probabilities.Low > 0.7);
  assert.ok(result.risk_score < 30);
  assert.ok(Array.isArray(result.top_contributing_features));
  assert.ok(Array.isArray(result.recommendations));
});

test("requestRiskClassification evaluates High risk fallback for deficit spender", async () => {
  const offlineUrl = "http://127.0.0.1:59998";

  const highRiskFeatures = {
    savings_rate: -0.10,
    debt_ratio: 0.60,
    emergency_fund_ratio: 0.2,
    expense_volatility: 0.40,
    discretionary_ratio: 0.50,
  };

  const result = await requestRiskClassification(highRiskFeatures, offlineUrl);
  assert.equal(result.available, false);
  assert.equal(result.predicted_class, "High");
  assert.ok(result.probabilities.High > 0.7);
  assert.ok(result.risk_score > 70);
});

test("requestRiskModelInfo returns cached fallback diagnostics when service is offline", async () => {
  const offlineUrl = "http://127.0.0.1:59998";
  const result = await requestRiskModelInfo(offlineUrl);

  assert.equal(result.success, true);
  assert.equal(result.model_version, "risk-v1.0");
  assert.ok(result.evaluation_metrics.accuracy > 0.85);
  assert.ok(Array.isArray(result.evaluation_metrics.confusion_matrix));
  assert.equal(result.evaluation_metrics.confusion_matrix.length, 3);
  assert.ok(Array.isArray(result.feature_importance_ranking));
});
