const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";

function getMlApiKey() {
  const configured = (process.env.ML_API_KEY || process.env.ML_SERVICE_API_KEY || "").trim();
  if (configured) return configured;
  return process.env.NODE_ENV !== "production" ? "finsight-dev-test-key" : "";
}

const DISCRETIONARY_CATEGORIES = new Set([
  "entertainment",
  "shopping",
  "travel",
  "food",
  "dining",
  "hobbies",
  "gifts",
]);

function computeUserSpendingFeatures(transactions = []) {
  let totalIncome = 0;
  let totalExpense = 0;
  let discretionaryExpense = 0;
  const activeMonths = new Set();

  for (const tx of transactions) {
    const amount = Number(tx.amount) || 0;
    if (amount <= 0) continue;

    if (tx.date && typeof tx.date === "string" && tx.date.length >= 7) {
      activeMonths.add(tx.date.slice(0, 7)); // e.g. "2026-10"
    }

    if (tx.type === "income") {
      totalIncome += amount;
    } else if (tx.type === "expense") {
      totalExpense += amount;
      const cat = String(tx.category || "").trim().toLowerCase();
      if (DISCRETIONARY_CATEGORIES.has(cat)) {
        discretionaryExpense += amount;
      }
    }
  }

  const monthsCount = Math.max(1, activeMonths.size);
  const monthlyIncome = totalIncome / monthsCount;
  const monthlyExpense = totalExpense / monthsCount;

  const savingsRate =
    monthlyIncome > 0
      ? ((monthlyIncome - monthlyExpense) / monthlyIncome) * 100
      : 0;

  const expenseRatio =
    monthlyIncome > 0 ? (monthlyExpense / monthlyIncome) * 100 : 100;

  const discretionaryRatio =
    totalExpense > 0 ? discretionaryExpense / totalExpense : 0.3;

  return {
    monthly_income: Math.round(monthlyIncome * 100) / 100,
    monthly_expense: Math.round(monthlyExpense * 100) / 100,
    savings_rate: Math.round(savingsRate * 100) / 100,
    expense_ratio: Math.round(expenseRatio * 100) / 100,
    discretionary_ratio: Math.round(discretionaryRatio * 100) / 100,
    months_analyzed: monthsCount,
    total_transactions: transactions.length,
  };
}

async function requestWithRetry(url, options = {}, retries = 2, backoffMs = 150) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5s timeout

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`ML service returned HTTP ${response.status}`);
      }
      return await response.json();
    } catch (err) {
      clearTimeout(timeoutId);
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, backoffMs * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function requestMlSegmentation(features, customUrl) {
  const serviceUrl = customUrl || process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";

  try {
    const data = await requestWithRetry(
      `${serviceUrl}/segmentation/predict`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": getMlApiKey(),
        },
        body: JSON.stringify({
          monthly_income: features.monthly_income,
          monthly_expense: features.monthly_expense,
          savings_rate: features.savings_rate,
          expense_ratio: features.expense_ratio,
          discretionary_ratio: features.discretionary_ratio,
        }),
      },
      2, // 2 retries
      150 // backoff
    );

    return {
      available: true,
      source: "python-kmeans",
      ...data,
    };
  } catch (error) {
    // Resilient fallback heuristic if Python ML service is offline
    const isSaver = features.savings_rate >= 30;
    const isHighOutflow = features.savings_rate < 10 || features.expense_ratio > 90;

    let clusterName = "Balanced Spender";
    let desc = "Stable financial rhythm with moderate savings and managed daily living expenses.";
    let rec = "Healthy baseline. Look for opportunities to trim recurring subscriptions and automate a 5% increase to your monthly savings.";

    if (isSaver) {
      clusterName = "Disciplined Saver";
      desc = "Consistent high surplus, strong savings allocation, and disciplined discretionary spending.";
      rec = "Great financial resilience! Consider exploring tax-advantaged investments, emergency liquid reserves, and medium-term growth assets.";
    } else if (isHighOutflow) {
      clusterName = "High-Outflow Spender";
      desc = "Expenses consume nearly all (or more than) total income, leaving minimal reserve for unexpected events.";
      rec = "High priority: conduct a category audit to identify non-essential discretionary costs and build a baseline emergency buffer.";
    }

    return {
      available: false,
      source: "heuristic-fallback",
      warning: "Python ML microservice offline. Serving heuristic baseline estimation.",
      cluster_name: clusterName,
      description: desc,
      recommendation: rec,
      profile_summary: features,
      model_version: "heuristic-fallback-v1.0",
    };
  }
}

async function requestPcaPoints(customUrl) {
  const serviceUrl = customUrl || process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";

  try {
    const data = await requestWithRetry(
      `${serviceUrl}/segmentation/pca-points`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": getMlApiKey(),
        },
      },
      2,
      150
    );
    return data;
  } catch (err) {
    // Fallback PCA coordinates if Python microservice is offline
    return {
      success: true,
      source: "cached-fallback",
      n_points: 3,
      explained_variance_ratio: [0.7051, 0.2565],
      total_explained_variance: 0.9616,
      pca_points: [],
      centroids: [
        { cluster_id: 0, cluster_name: "Disciplined Saver", x: -2.306, y: -0.077, features: { income: 79852.11, savings_rate: 49.01 } },
        { cluster_id: 1, cluster_name: "High-Outflow Spender", x: 2.183, y: 0.071, features: { income: 41966.17, savings_rate: -4.57 } },
        { cluster_id: 2, cluster_name: "Balanced Spender", x: 0.123, y: 0.006, features: { income: 55216.09, savings_rate: 20.73 } },
      ],
      cluster_sizes: { "0": 196, "1": 199, "2": 205 },
      metrics: {
        "3": { k: 3, inertia: 991.14, silhouette_score: 0.4053, davies_bouldin_index: 1.0131 }
      },
    };
  }
}

async function requestRiskClassification(features, customUrl) {
  const serviceUrl = customUrl || process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";

  try {
    const data = await requestWithRetry(
      `${serviceUrl}/risk/predict`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": getMlApiKey(),
        },
        body: JSON.stringify({
          savings_rate: features.savings_rate,
          debt_ratio: features.debt_ratio,
          emergency_fund_ratio: features.emergency_fund_ratio,
          expense_volatility: features.expense_volatility,
          discretionary_ratio: features.discretionary_ratio,
        }),
      },
      2,
      150
    );

    return {
      available: true,
      source: "python-ml",
      ...data,
    };
  } catch (error) {
    // Resilient fallback heuristic if Python ML microservice is offline
    const sr = Number(features.savings_rate) || 0;
    const dr = Number(features.debt_ratio) || 0;
    const ef = Number(features.emergency_fund_ratio) || 0;
    const ev = Number(features.expense_volatility) || 0;
    const ds = Number(features.discretionary_ratio) || 0.3;

    let predictedClass = "Medium";
    let probs = { Low: 0.20, Medium: 0.60, High: 0.20 };
    let riskScore = 50.0;

    if (sr >= 0.25 && dr <= 0.25 && ef >= 3.0) {
      predictedClass = "Low";
      probs = { Low: 0.85, Medium: 0.12, High: 0.03 };
      riskScore = 18.5;
    } else if (sr < 0.05 || dr > 0.45 || ef < 1.0) {
      predictedClass = "High";
      probs = { Low: 0.04, Medium: 0.16, High: 0.80 };
      riskScore = 82.0;
    }

    return {
      available: false,
      source: "heuristic-fallback",
      warning: "Python ML microservice offline. Serving heuristic risk baseline.",
      predicted_class: predictedClass,
      probabilities: probs,
      risk_score: riskScore,
      top_contributing_features: [
        { feature: "savings_rate", label: "Savings Rate", user_value: sr, importance_score: 0.85, direction: sr >= 0.2 ? "decreases_risk" : "increases_risk" },
        { feature: "debt_ratio", label: "Debt Ratio", user_value: dr, importance_score: 0.80, direction: dr > 0.4 ? "increases_risk" : "decreases_risk" },
        { feature: "emergency_fund_ratio", label: "Emergency Fund Ratio", user_value: ef, importance_score: 0.70, direction: ef >= 3 ? "decreases_risk" : "increases_risk" },
        { feature: "expense_volatility", label: "Expense Volatility", user_value: ev, importance_score: 0.45, direction: ev > 0.3 ? "increases_risk" : "decreases_risk" },
        { feature: "discretionary_ratio", label: "Discretionary Ratio", user_value: ds, importance_score: 0.40, direction: ds > 0.4 ? "increases_risk" : "decreases_risk" },
      ],
      recommendations: [
        predictedClass === "Low"
          ? "Healthy liquidity and solvency buffers indicate strong resilience against unforeseen expenses."
          : predictedClass === "Medium"
          ? "Moderate vulnerability detected: prioritize building a 3-month emergency fund and trimming high discretionary spend."
          : "High risk of cash flow disruption: immediately establish a baseline emergency reserve and reduce debt obligations.",
      ],
      model_version: "heuristic-fallback-v1.0",
      model_architecture: "Heuristic Rules Engine",
    };
  }
}

async function requestRiskModelInfo(customUrl) {
  const serviceUrl = customUrl || process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";

  try {
    const data = await requestWithRetry(
      `${serviceUrl}/risk/model-info`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": getMlApiKey(),
        },
      },
      2,
      150
    );
    return data;
  } catch (err) {
    return {
      success: true,
      source: "cached-fallback",
      model_version: "risk-v1.0",
      best_model_architecture: "Logistic Regression",
      class_names: ["Low", "Medium", "High"],
      class_distribution: { Low: 1043, Medium: 429, High: 1028 },
      evaluation_metrics: {
        accuracy: 0.892,
        precision_macro: 0.8642,
        recall_macro: 0.8993,
        f1_macro: 0.87,
        roc_auc_ovr: 0.9777,
        confusion_matrix: [
          [188, 21, 0],
          [3, 80, 3],
          [0, 27, 178],
        ],
      },
      feature_importance_ranking: [
        { feature: "savings_rate", importance: 1.25 },
        { feature: "debt_ratio", importance: 1.15 },
        { feature: "emergency_fund_ratio", importance: 0.65 },
        { feature: "expense_volatility", importance: 0.55 },
        { feature: "discretionary_ratio", importance: 0.42 },
      ],
    };
  }
}

async function requestAnomalyDetection(transactions = [], customUrl) {
  const serviceUrl = customUrl || process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";

  try {
    const data = await requestWithRetry(
      `${serviceUrl}/anomalies/detect`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": getMlApiKey(),
        },
        body: JSON.stringify({ transactions }),
      },
      2,
      150
    );

    return {
      available: true,
      source: "python-ml",
      ...data,
    };
  } catch (error) {
    // Resilient fallback anomaly detection in Node.js when Python service is offline
    const catAmounts = {};
    for (const tx of transactions) {
      const amt = Number(tx.amount) || 0;
      const cat = String(tx.category || "Uncategorized").trim();
      if (!catAmounts[cat]) catAmounts[cat] = [];
      catAmounts[cat].push(amt);
    }

    const catStats = {};
    for (const [cat, amounts] of Object.entries(catAmounts)) {
      const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
      const variance = amounts.reduce((s, a) => s + Math.pow(a - mean, 2), 0) / amounts.length;
      const std = Math.sqrt(variance);
      catStats[cat] = { mean, std };
    }

    const flagged = [];
    const all = [];

    for (let i = 0; i < transactions.length; i++) {
      const tx = transactions[i];
      const amt = Number(tx.amount) || 0;
      const cat = String(tx.category || "Uncategorized").trim();
      const stats = catStats[cat] || { mean: amt, std: 1 };
      const ratio = stats.mean > 0 ? amt / stats.mean : 1.0;
      const z = stats.std > 0 ? (amt - stats.mean) / stats.std : 0;

      const isAnomaly = (ratio >= 3.0 && amt >= 1000) || z >= 2.5;
      const score = isAnomaly
        ? Math.min(98, Math.max(65, Math.round(65 + z * 8 + (ratio - 2) * 4)))
        : Math.min(55, Math.max(10, Math.round(15 + Math.max(0, z) * 10)));

      const reason = isAnomaly
        ? `Amount (₹${amt.toLocaleString("en-IN")}) is ${ratio.toFixed(1)}x your usual ${cat} spending`
        : "Normal transaction";

      const item = {
        id: String(tx.id || tx._id || `tx_${i}`),
        amount: amt,
        category: cat,
        date: tx.date || "",
        merchant: tx.merchant || tx.title || "",
        title: tx.title || "",
        is_anomaly: isAnomaly,
        anomaly_score: score,
        reason,
        features: {
          amount: amt,
          zscore_category: Math.round(z * 100) / 100,
          ratio_to_category_mean: Math.round(ratio * 100) / 100,
        },
      };

      all.push(item);
      if (isAnomaly) {
        flagged.push(item);
      }
    }

    return {
      success: true,
      available: false,
      source: "heuristic-fallback",
      warning: "Python ML microservice offline. Serving heuristic anomaly estimation.",
      method: "Heuristic-ZScore",
      total_analyzed: transactions.length,
      anomalies_detected: flagged.length,
      flagged_transactions: flagged,
      all_transactions: all,
    };
  }
}

function getOffsetMonthStr(currentMonthStr, offset = 1) {
  if (!currentMonthStr || !/^\d{4}-\d{2}$/.test(currentMonthStr)) {
    const d = new Date();
    d.setMonth(d.getMonth() + offset);
    return d.toISOString().slice(0, 7);
  }
  const [y, m] = currentMonthStr.split("-").map(Number);
  const totalMonths = y * 12 + (m - 1) + offset;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}`;
}

async function requestSpendingForecast(monthlySeries = [], customUrl) {
  const serviceUrl = customUrl || process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";

  try {
    const data = await requestWithRetry(
      `${serviceUrl}/forecast/predict`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": getMlApiKey(),
        },
        body: JSON.stringify({
          monthly_series: monthlySeries,
          forecast_horizon: 3,
        }),
      },
      2,
      150
    );

    return {
      available: true,
      source: "python-ml",
      ...data,
    };
  } catch (error) {
    // Resilient Node.js fallback moving-average forecast when Python service is offline
    const series = Array.isArray(monthlySeries) ? [...monthlySeries] : [];
    const n = series.length;
    const isLowConf = n < 6;

    if (n === 0) {
      const nowStr = new Date().toISOString().slice(0, 7);
      const preds = [1, 2, 3].map((h) => ({
        month: getOffsetMonthStr(nowStr, h),
        predicted_expense: 0,
        lower_bound: 0,
        upper_bound: 0,
        confidence_level: 0.95,
      }));

      return {
        success: true,
        available: false,
        source: "heuristic-fallback",
        model_name: "Zero Baseline (Node Fallback)",
        model_version: "forecast-v1.0",
        historical_months_count: 0,
        historical_series: [],
        forecast_horizon: 3,
        predictions: preds,
        metrics: { mae: 0, rmse: 0, mape: 0 },
        candidate_evaluations: {},
        is_low_confidence: true,
        warning: "Python ML service offline and no transaction history available.",
      };
    }

    const expenses = series.map((s) => Number(s.expense || 0) + Number(s.debt || 0));
    const windowSize = Math.min(3, n);
    const recent = expenses.slice(-windowSize);
    const ma = recent.reduce((a, b) => a + b, 0) / windowSize;

    const mean = expenses.reduce((a, b) => a + b, 0) / n;
    const variance =
      expenses.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / Math.max(1, n);
    const std = Math.sqrt(variance);
    const se = Math.max(300, std > 0 ? std : ma * 0.08);

    const lastMonth = series[n - 1].month || new Date().toISOString().slice(0, 7);
    const predictions = [1, 2, 3].map((h) => {
      const margin = Math.round(1.96 * se * Math.sqrt(h) * 100) / 100;
      const pred = Math.round(ma * 100) / 100;
      return {
        month: getOffsetMonthStr(lastMonth, h),
        predicted_expense: pred,
        lower_bound: Math.max(0, Math.round((pred - margin) * 100) / 100),
        upper_bound: Math.round((pred + margin) * 100) / 100,
        confidence_level: 0.95,
      };
    });

    return {
      success: true,
      available: false,
      source: "heuristic-fallback",
      model_name: "3-Month Moving Average (Node Fallback)",
      model_version: "forecast-v1.0",
      historical_months_count: n,
      historical_series: series,
      forecast_horizon: 3,
      predictions,
      metrics: {
        mae: Math.round(se * 0.8 * 100) / 100,
        rmse: Math.round(se * 100) / 100,
        mape: mean > 0 ? Math.round((se / mean) * 100 * 100) / 100 : 0,
      },
      candidate_evaluations: {
        "3-Month Moving Average": {
          mae: Math.round(se * 0.8 * 100) / 100,
          rmse: Math.round(se * 100) / 100,
          mape: mean > 0 ? Math.round((se / mean) * 100 * 100) / 100 : 0,
        },
      },
      is_low_confidence: isLowConf,
      warning: isLowConf
        ? `Python ML service offline. Spending history is limited (${n} months); confidence is low.`
        : "Python ML microservice offline. Serving resilient moving-average forecast.",
    };
  }
}

async function requestCategoryPrediction(items = [], customUrl) {
  const serviceUrl = customUrl || process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";
  const itemList = Array.isArray(items) ? items : [items];

  if (itemList.length === 0) {
    return {
      available: true,
      source: "python-ml",
      predictions: [],
    };
  }

  try {
    const payload = {
      items: itemList.map((item) => ({
        text: item.text || "",
        narration: item.rawDescription || item.narration || "",
        title: item.title || "",
        merchant: item.merchant || "",
        type: item.type || "expense",
      })),
    };

    const data = await requestWithRetry(
      `${serviceUrl}/categorize/predict`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": getMlApiKey(),
        },
        body: JSON.stringify(payload),
      },
      1,
      100
    );

    const predictions = Array.isArray(data.predictions) && data.predictions.length > 0
      ? data.predictions
      : data.category
      ? [{ category: data.category, confidence: data.confidence ?? 0 }]
      : [];

    return {
      available: true,
      source: "python-ml",
      predictions,
      model_version: data.model_version || "categorizer-v1.0",
    };
  } catch (error) {
    return {
      available: false,
      source: "rules-fallback",
      warning: "Python ML microservice offline. Skipping ML categorization fallback.",
      predictions: [],
    };
  }
}

module.exports = {
  DISCRETIONARY_CATEGORIES,
  computeUserSpendingFeatures,
  requestMlSegmentation,
  requestPcaPoints,
  requestRiskClassification,
  requestRiskModelInfo,
  requestAnomalyDetection,
  requestSpendingForecast,
  requestCategoryPrediction,
};
