const mongoose = require("mongoose");
const UserCategoryRule = require("../models/UserCategoryRule");
const { matchCategoryRule } = require("../config/categoryRules");
const { normalizeMerchantKey } = require("./csv.service");
const { requestCategoryPrediction } = require("./ml.service");

const ML_CONFIDENCE_THRESHOLD = 0.6;

function needsAutoCategorization(category) {
  const clean = String(category || "").trim().toLowerCase();
  return !clean || clean === "uncategorized" || clean === "other";
}

async function loadUserCategoryRulesMap(userId) {
  const map = new Map();
  if (!userId || mongoose.connection.readyState !== 1) {
    return map;
  }

  const rules = await UserCategoryRule.find({ userId }).lean();
  for (const rule of rules) {
    if (rule.merchantKey && rule.category) {
      map.set(String(rule.merchantKey).toLowerCase(), rule.category);
    }
  }
  return map;
}

/**
 * Layered auto-categorization:
 *  - Keep explicit CSV category if non-empty and not "Uncategorized"/"Other" (categorySource: "csv")
 *  - (1) Per-user learned merchant rules (categorySource: "user_rule")
 *  - (2) Keyword rules (categorySource: "rule")
 *  - (3) Python ML categorizer fallback when available and confidence >= 0.60 (categorySource: "ml")
 *  - (4) "Uncategorized" (categorySource: "default")
 */
async function categorizeTransactions(transactions = [], options = {}) {
  const { userId = null, mlServiceUrl, userRulesMap = null } = options;
  const safeList = Array.isArray(transactions) ? transactions : [];
  if (safeList.length === 0) return [];

  const rulesMap =
    userRulesMap instanceof Map
      ? userRulesMap
      : await loadUserCategoryRulesMap(userId);

  const results = new Array(safeList.length);
  const mlQueue = [];

  for (let i = 0; i < safeList.length; i++) {
    const tx = safeList[i];

    if (!needsAutoCategorization(tx.category)) {
      results[i] = {
        ...tx,
        category: String(tx.category).trim(),
        categorySource: "csv",
        categoryConfidence: 1,
      };
      continue;
    }

    // 1. User rules
    const merchantKey = normalizeMerchantKey(tx.merchant, tx.title);
    if (merchantKey && rulesMap.has(merchantKey)) {
      results[i] = {
        ...tx,
        category: rulesMap.get(merchantKey),
        categorySource: "user_rule",
        categoryConfidence: 1,
      };
      continue;
    }

    // 2. Keyword rules
    const ruleMatch = matchCategoryRule({
      title: tx.title,
      merchant: tx.merchant,
      rawDescription: tx.rawDescription,
      type: tx.type,
    });
    if (ruleMatch) {
      results[i] = {
        ...tx,
        category: ruleMatch.category,
        categorySource: "rule",
        categoryConfidence: ruleMatch.confidence,
      };
      continue;
    }

    // Queue for ML fallback
    mlQueue.push({ index: i, tx });
  }

  // 3. ML model fallback
  if (mlQueue.length > 0) {
    const mlResponse = await requestCategoryPrediction(
      mlQueue.map((item) => item.tx),
      mlServiceUrl
    );

    for (let q = 0; q < mlQueue.length; q++) {
      const { index, tx } = mlQueue[q];
      const pred = mlResponse.predictions?.[q];
      const conf = pred && Number.isFinite(Number(pred.confidence))
        ? Number(Number(pred.confidence).toFixed(4))
        : 0;

      if (
        mlResponse.available &&
        pred &&
        pred.category &&
        pred.category !== "Uncategorized" &&
        conf >= ML_CONFIDENCE_THRESHOLD
      ) {
        results[index] = {
          ...tx,
          category: pred.category,
          categorySource: "ml",
          categoryConfidence: conf,
        };
      } else {
        // 4. Default fallback
        results[index] = {
          ...tx,
          category: "Uncategorized",
          categorySource: "default",
          categoryConfidence: conf,
        };
      }
    }
  }

  return results;
}

module.exports = {
  ML_CONFIDENCE_THRESHOLD,
  needsAutoCategorization,
  loadUserCategoryRulesMap,
  categorizeTransactions,
};
