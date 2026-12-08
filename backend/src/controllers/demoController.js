const Transaction = require("../models/Transaction");
const asyncHandler = require("../utils/asyncHandler");
const { buildDemoTransactions } = require("../services/demoData.service");
const { invalidateUserDerivedData } = require("../services/derivedDataCache.service");

// POST /api/demo/load
const loadDemoData = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const demoRows = buildDemoTransactions(new Date());

  // Replace any previously loaded demo rows for this user without touching real transactions or other users
  await Transaction.deleteMany({ userId, isDemo: true });

  const docs = demoRows.map((tx) => ({
    title: tx.title,
    merchant: tx.merchant || "",
    amount: tx.amount,
    type: tx.type,
    category: tx.category,
    categorySource: "csv",
    categoryConfidence: 1,
    date: tx.date,
    userId,
    isDemo: true,
  }));

  const inserted = await Transaction.insertMany(docs, { ordered: false });
  await invalidateUserDerivedData(userId);

  const months = Array.from(new Set(docs.map((d) => d.date.slice(0, 7)))).sort();

  return res.status(200).json({
    success: true,
    message: `Loaded ${inserted.length} demo transactions across ${months.length} months.`,
    insertedCount: inserted.length,
    months,
  });
});

// DELETE /api/demo
const clearDemoData = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const result = await Transaction.deleteMany({ userId, isDemo: true });
  const deletedCount = result.deletedCount || 0;

  if (deletedCount > 0) {
    await invalidateUserDerivedData(userId);
  }

  return res.status(200).json({
    success: true,
    message:
      deletedCount > 0
        ? `Removed ${deletedCount} demo transactions.`
        : "No demo transactions found to clear.",
    deletedCount,
  });
});

module.exports = {
  loadDemoData,
  clearDemoData,
};
