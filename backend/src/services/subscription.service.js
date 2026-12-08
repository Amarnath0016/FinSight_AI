const Transaction = require("../models/Transaction");

const NON_SUBSCRIPTION_CATEGORIES = new Set([
  "housing",
  "rent",
  "loans",
  "loan",
  "debt",
  "emi",
  "food",
  "groceries",
  "grocery",
  "dining",
  "transportation",
  "transport",
  "fuel",
  "utilities",
  "utility",
  "travel",
]);

const NON_SUBSCRIPTION_TITLE_HINTS =
  /\b(house rent|rent|emi|loan|repayment|electricity|water bill|gas bill|fuel|petrol|diesel|metro card|grocer(y|ies))\b/i;

const SUBSCRIPTION_TITLE_HINTS =
  /\b(subscription|monthly|sub|plan|membership|autopay|auto-debit|recurring|gym|ott|music|cloud|software)\b/i;

/**
 * Normalizes merchant/subscription names from transaction titles
 * e.g., "Netflix Premium Subscription" -> "Netflix"
 */
function normalizeSubscriptionTitle(rawTitle = "") {
  const title = String(rawTitle).trim();

  // Common subscription synonyms, domain extensions, and noise words
  const noise = [
    /\b(subscription|monthly|sub|plan|bill|auto-debit|autopay|membership|fee|recurring)\b/gi,
    /\.(com|in|co|org|io|net)\b/gi,
    /[0-9#*._-]/g,
    /\s+/g,
  ];

  let cleaned = title;
  cleaned = cleaned.replace(noise[0], "");
  cleaned = cleaned.replace(noise[1], "");
  cleaned = cleaned.replace(noise[2], " ");
  cleaned = cleaned.replace(noise[3], " ").trim();

  return cleaned.length > 2 ? cleaned : title;
}

function hasRegularMonthlyCadence(intervals) {
  if (!intervals || intervals.length === 0) return false;
  // Every consecutive interval must fall within standard monthly billing bounds (25-35 days)
  if (intervals.some((d) => d < 25 || d > 35)) return false;

  if (intervals.length >= 2) {
    const mean = intervals.reduce((sum, d) => sum + d, 0) / intervals.length;
    const variance =
      intervals.reduce((sum, d) => sum + (d - mean) ** 2, 0) / intervals.length;
    const std = Math.sqrt(variance);
    if (std > 4.5) return false;
  }

  return true;
}

function hasConsistentSubscriptionAmounts(amounts, titles = [], category = "") {
  if (!amounts || amounts.length < 2) return false;

  const mean = amounts.reduce((sum, a) => sum + a, 0) / amounts.length;
  const minAmt = Math.min(...amounts);
  const maxAmt = Math.max(...amounts);

  // Fixed recurring amount (allowing tiny <= 2% or ₹1 rounding variance)
  if (maxAmt - minAmt <= Math.max(1, mean * 0.02)) {
    return true;
  }

  // Check for monotonic step changes (e.g. a price hike from 499 -> 649)
  const nonZeroDiffs = [];
  for (let i = 1; i < amounts.length; i++) {
    const diff = amounts[i] - amounts[i - 1];
    if (Math.abs(diff) > Math.max(1, amounts[i - 1] * 0.01)) {
      nonZeroDiffs.push(diff);
    }
  }

  if (nonZeroDiffs.length === 0) return true;

  const allUp = nonZeroDiffs.every((d) => d > 0);
  const allDown = nonZeroDiffs.every((d) => d < 0);
  if (!allUp && !allDown) {
    return false;
  }

  if (amounts.length === 2) {
    const catLower = String(category || "").trim().toLowerCase();
    const hasHint =
      catLower === "subscriptions" ||
      catLower === "subscription" ||
      catLower === "software" ||
      titles.some((t) => SUBSCRIPTION_TITLE_HINTS.test(t));
    const relChange = Math.abs(amounts[1] - amounts[0]) / Math.max(1, amounts[0]);
    return hasHint && relChange <= 0.5;
  }

  // Require piecewise-constant plateaus: at most 1 step change for 3-4 charges, or 2 for 5+
  const maxAllowedSteps = amounts.length >= 5 ? 2 : 1;
  return nonZeroDiffs.length <= maxAllowedSteps;
}

function isEssentialOrFixedObligation(category = "", titles = []) {
  const catLower = String(category || "").trim().toLowerCase();
  if (NON_SUBSCRIPTION_CATEGORIES.has(catLower)) {
    return true;
  }
  return titles.some((t) => NON_SUBSCRIPTION_TITLE_HINTS.test(t));
}

function computePriceChange(txList) {
  const latestTx = txList[txList.length - 1];
  for (let i = txList.length - 2; i >= 0; i--) {
    if (Math.abs(txList[i].amount - latestTx.amount) > 0.01) {
      const previousAmount = txList[i].amount;
      const delta = Number((latestTx.amount - previousAmount).toFixed(2));
      const percent = Number(((delta / previousAmount) * 100).toFixed(1));
      return {
        hasChanged: true,
        previousAmount,
        currentAmount: latestTx.amount,
        delta,
        percent,
        direction: delta > 0 ? "increased" : "decreased",
      };
    }
  }
  return null;
}

/**
 * Analyzes an array of expense transactions to detect recurring monthly subscriptions and price creep.
 * Pure function: Zero mutations to transaction data.
 *
 * @param {Array} transactions - Array of transaction objects
 * @returns {Object} Detected subscriptions, recurring bills, totals, and prescriptive insights
 */
function detectSubscriptions(transactions = []) {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return {
      subscriptions: [],
      recurringBills: [],
      totalMonthlyCommitment: 0,
      totalAnnualCommitment: 0,
      subscriptionCount: 0,
      insights: [],
    };
  }

  // Filter only valid expense transactions with valid dates
  const expenses = transactions.filter((tx) => {
    if (!tx || tx.type !== "expense" || Number(tx.amount) <= 0 || !tx.date) {
      return false;
    }
    const parsedDate = new Date(tx.date);
    return !Number.isNaN(parsedDate.getTime());
  });

  // Group by normalized title
  const groups = {};
  for (const tx of expenses) {
    const rawTitle = tx.title || "Untitled Expense";
    const normKey = normalizeSubscriptionTitle(rawTitle).toLowerCase();

    if (!groups[normKey]) {
      groups[normKey] = {
        displayName: rawTitle,
        category: tx.category || "Subscriptions & Bills",
        transactions: [],
      };
    }
    groups[normKey].transactions.push({
      date: new Date(tx.date),
      amount: Number(tx.amount),
      title: rawTitle,
    });
  }

  const detected = [];
  const recurringBills = [];

  for (const [key, group] of Object.entries(groups)) {
    const txList = group.transactions;
    // Need at least 2 occurrences to establish a recurring pattern
    if (txList.length < 2) continue;

    // Sort chronologically ascending
    txList.sort((a, b) => a.date.getTime() - b.date.getTime());

    // Calculate intervals between occurrences in days
    const intervals = [];
    for (let i = 1; i < txList.length; i++) {
      const diffMs = txList[i].date.getTime() - txList[i - 1].date.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
      intervals.push(diffDays);
    }

    if (!hasRegularMonthlyCadence(intervals)) continue;

    const amounts = txList.map((t) => t.amount);
    const titles = txList.map((t) => t.title);

    if (!hasConsistentSubscriptionAmounts(amounts, titles, group.category)) {
      continue;
    }

    const avgInterval =
      intervals.reduce((sum, d) => sum + d, 0) / intervals.length;
    const latestTx = txList[txList.length - 1];
    const monthlyAmount = latestTx.amount;
    const annualAmount = monthlyAmount * 12;
    const priceChange = computePriceChange(txList);

    // Estimate next billing date (latestDate + 30 days)
    const nextDate = new Date(latestTx.date);
    nextDate.setUTCDate(nextDate.getUTCDate() + 30);

    const entry = {
      id: key,
      name: group.displayName,
      category: group.category,
      monthlyAmount,
      annualAmount,
      occurrences: txList.length,
      averageIntervalDays: Math.round(avgInterval),
      lastChargedDate: latestTx.date.toISOString().split("T")[0],
      nextEstimatedDate: nextDate.toISOString().split("T")[0],
      priceChange,
    };

    if (isEssentialOrFixedObligation(group.category, titles)) {
      recurringBills.push(entry);
    } else {
      detected.push(entry);
    }
  }

  // Sort by highest monthly cost first
  detected.sort((a, b) => b.monthlyAmount - a.monthlyAmount);
  recurringBills.sort((a, b) => b.monthlyAmount - a.monthlyAmount);

  const totalMonthlyCommitment = detected.reduce(
    (sum, s) => sum + s.monthlyAmount,
    0
  );
  const totalAnnualCommitment = totalMonthlyCommitment * 12;

  // Generate prescriptive insights
  const insights = [];
  if (detected.length > 0) {
    insights.push({
      type: "info",
      text: `You have ${detected.length} active recurring subscriptions totaling ₹${totalMonthlyCommitment.toLocaleString(
        "en-IN"
      )}/month (₹${totalAnnualCommitment.toLocaleString("en-IN")}/year).`,
    });

    const priceHikes = detected.filter(
      (s) => s.priceChange && s.priceChange.delta > 0
    );
    if (priceHikes.length > 0) {
      priceHikes.forEach((h) => {
        insights.push({
          type: "warning",
          text: `Price Creep Alert: "${h.name}" increased by +₹${h.priceChange.delta.toLocaleString(
            "en-IN"
          )} (${h.priceChange.percent}%) compared to your previous price of ₹${h.priceChange.previousAmount.toLocaleString(
            "en-IN"
          )}.`,
        });
      });
    }

    if (totalMonthlyCommitment >= 3000) {
      insights.push({
        type: "tip",
        text: `Auditing or cancelling just one underutilized subscription could free up ₹5,000–₹12,000 in annual surplus.`,
      });
    }
  }

  return {
    subscriptions: detected,
    recurringBills,
    totalMonthlyCommitment,
    totalAnnualCommitment,
    subscriptionCount: detected.length,
    insights,
  };
}

/**
 * Scans user transactions in MongoDB to detect subscriptions.
 * Scoped to authenticated user.
 */
async function getUserSubscriptions(userId) {
  const transactions = await Transaction.find({ userId, type: "expense" })
    .sort({ date: 1 })
    .lean();

  return detectSubscriptions(transactions);
}

module.exports = {
  normalizeSubscriptionTitle,
  detectSubscriptions,
  getUserSubscriptions,
};
