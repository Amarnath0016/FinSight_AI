/**
 * Utilities for formatting and aggregating cash-flow forecasting data.
 */

export function formatCurrencyINR(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function calculateSpendDelta(predictedSpend, historicalAverage) {
  const pred = Number(predictedSpend) || 0;
  const avg = Number(historicalAverage) || 0;
  if (avg <= 0) return 0;
  return Math.round(((pred - avg) / avg) * 100);
}

export function isForecastLowConfidence(historyCount) {
  return typeof historyCount !== "number" || historyCount < 6;
}

export function buildForecastChartSeries(history = [], predictions = []) {
  const safeHistory = Array.isArray(history) ? history : [];
  const safePredictions = Array.isArray(predictions) ? predictions : [];
  const series = [];

  safeHistory.forEach((h, index) => {
    const isLast = index === safeHistory.length - 1;
    const expense = Number(h.expense) || 0;
    series.push({
      month: h.month,
      actual: expense,
      forecast: isLast ? expense : null,
      lower: isLast ? expense : null,
      upper: isLast ? expense : null,
      income: Number(h.income) || 0,
    });
  });

  safePredictions.forEach((p) => {
    series.push({
      month: p.month,
      actual: null,
      forecast: Number(p.predicted_expense) || 0,
      lower: Number(p.lower_bound) || 0,
      upper: Number(p.upper_bound) || 0,
      income: null,
    });
  });

  return series;
}
