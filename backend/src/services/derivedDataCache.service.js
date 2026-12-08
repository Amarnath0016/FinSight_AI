const ModelResult = require("../models/ModelResult");
const FinancialProfile = require("../models/FinancialProfile");

const CACHED_MODEL_TYPES = [
  "risk_classification",
  "spending_forecast",
  "spending_segmentation",
  "segmentation",
];

/**
 * Computes a deterministic fingerprint over a user's transaction list so cached
 * derived results (such as ModelResult risk_classification) are automatically
 * invalidated if the underlying ledger changes.
 */
function computeTransactionFingerprint(transactions = []) {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return "empty:0:0.00:0";
  }

  let amountSum = 0;
  let latestTimestampMs = 0;
  let latestDate = "";

  for (const tx of transactions) {
    amountSum += Number(tx.amount) || 0;

    const tsSource = tx.updatedAt || tx.createdAt;
    if (tsSource) {
      const ms = new Date(tsSource).getTime();
      if (Number.isFinite(ms) && ms > latestTimestampMs) {
        latestTimestampMs = ms;
      }
    }

    if (tx.date && String(tx.date) > latestDate) {
      latestDate = String(tx.date);
    }
  }

  return `${transactions.length}:${amountSum.toFixed(2)}:${latestTimestampMs}:${latestDate}`;
}

/**
 * Deletes cached ML ModelResult documents and FinancialProfile caches for a user
 * whenever their underlying transactions change.
 */
async function invalidateUserDerivedData(userId) {
  if (!userId) return;

  await Promise.all([
    ModelResult.deleteMany({ userId, type: { $in: CACHED_MODEL_TYPES } }),
    FinancialProfile.deleteMany({ userId }),
  ]);
}

module.exports = {
  CACHED_MODEL_TYPES,
  computeTransactionFingerprint,
  invalidateUserDerivedData,
};
