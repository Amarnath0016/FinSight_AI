import test from "node:test";
import assert from "node:assert/strict";
import {
  formatCurrencyINR,
  calculateSpendDelta,
  isForecastLowConfidence,
  buildForecastChartSeries,
} from "./forecastUtils.js";

test("formatCurrencyINR formats numbers in Indian Rupee format", () => {
  assert.equal(formatCurrencyINR(50000).replace(/\s/g, " "), "₹50,000");
  assert.equal(formatCurrencyINR(0).replace(/\s/g, " "), "₹0");
});

test("calculateSpendDelta computes percentage delta correctly", () => {
  assert.equal(calculateSpendDelta(44000, 40000), 10);
  assert.equal(calculateSpendDelta(36000, 40000), -10);
  assert.equal(calculateSpendDelta(40000, 0), 0);
});

test("isForecastLowConfidence identifies short histories under 6 months", () => {
  assert.equal(isForecastLowConfidence(3), true);
  assert.equal(isForecastLowConfidence(5), true);
  assert.equal(isForecastLowConfidence(6), false);
  assert.equal(isForecastLowConfidence(14), false);
});

test("buildForecastChartSeries seamlessly stitches historical and forecast points", () => {
  const history = [
    { month: "2026-08", expense: 30000, income: 50000 },
    { month: "2026-09", expense: 32000, income: 50000 },
    { month: "2026-10", expense: 35000, income: 50000 },
  ];
  const predictions = [
    { month: "2026-11", predicted_expense: 36000, lower_bound: 32000, upper_bound: 40000 },
    { month: "2026-12", predicted_expense: 37000, lower_bound: 31000, upper_bound: 42000 },
  ];

  const series = buildForecastChartSeries(history, predictions);
  assert.equal(series.length, 5);

  // First historical point
  assert.equal(series[0].month, "2026-08");
  assert.equal(series[0].actual, 30000);
  assert.equal(series[0].forecast, null);

  // Connecting boundary point (last historical observation connects to forecast)
  assert.equal(series[2].month, "2026-10");
  assert.equal(series[2].actual, 35000);
  assert.equal(series[2].forecast, 35000);

  // First forward prediction point
  assert.equal(series[3].month, "2026-11");
  assert.equal(series[3].actual, null);
  assert.equal(series[3].forecast, 36000);
  assert.equal(series[3].lower, 32000);
  assert.equal(series[3].upper, 40000);
});
