import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Transaction from "../src/models/Transaction.js";
import { requestAnomalyDetection } from "../src/services/ml.service.js";
import { updateAnomalyFeedback } from "../src/controllers/transactionController.js";

// ============================================================================
// 1. Transaction Model Anomaly Schema Tests
// ============================================================================

test("Transaction model schema supports anomaly fields", () => {
  const schemaPaths = Transaction.schema.paths;
  assert.ok(schemaPaths.isAnomaly, "isAnomaly path must exist");
  assert.equal(schemaPaths.isAnomaly.instance, "Boolean");
  assert.equal(schemaPaths.isAnomaly.defaultValue, false);

  assert.ok(schemaPaths.anomalyScore, "anomalyScore path must exist");
  assert.equal(schemaPaths.anomalyScore.instance, "Number");
  assert.equal(schemaPaths.anomalyScore.defaultValue, 0);

  assert.ok(schemaPaths.anomalyReason, "anomalyReason path must exist");
  assert.equal(schemaPaths.anomalyReason.instance, "String");

  assert.ok(schemaPaths.anomalyFeedback, "anomalyFeedback path must exist");
  assert.equal(schemaPaths.anomalyFeedback.instance, "String");
});

// ============================================================================
// 2. Anomaly Detection Service Tests (Outlier Injection & Threshold Tuning)
// ============================================================================

test("requestAnomalyDetection fallback flags injected extreme outlier with high score and reason", async () => {
  const offlineUrl = "http://127.0.0.1:59997"; // Unused port to trigger fallback

  // 10 typical Food transactions (₹200 - ₹500)
  const transactions = [];
  for (let i = 0; i < 10; i++) {
    transactions.push({
      id: `t_norm_${i}`,
      amount: 300 + (i % 3) * 50,
      category: "Food",
      date: `2026-06-${i + 1 < 10 ? "0" + (i + 1) : i + 1}`,
      merchant: "Swiggy",
    });
  }

  // Inject known massive outlier: ₹16,000 Food transaction (>40x typical spend)
  const outlierId = "t_extreme_outlier";
  transactions.push({
    id: outlierId,
    amount: 16000,
    category: "Food",
    date: "2026-06-15",
    merchant: "Five Star Hotel Banquet",
  });

  const result = await requestAnomalyDetection(transactions, offlineUrl);
  assert.equal(result.success, true);
  assert.ok(result.anomalies_detected >= 1, "Should flag at least 1 anomaly");

  const flagged = result.flagged_transactions.find((t) => t.id === outlierId);
  assert.ok(flagged, "Extreme outlier must be in flagged_transactions");
  assert.equal(flagged.is_anomaly, true);
  assert.ok(flagged.anomaly_score >= 65, "Anomaly score must be in high range (>= 65)");
  assert.ok(flagged.reason.toLowerCase().includes("food"));
  assert.ok(flagged.reason.includes("usual") || flagged.reason.includes("x your usual"));
});

test("requestAnomalyDetection handles clean uniform transactions without false positives", async () => {
  const offlineUrl = "http://127.0.0.1:59997";

  const transactions = [
    { id: "c1", amount: 500, category: "Groceries", date: "2026-07-01" },
    { id: "c2", amount: 520, category: "Groceries", date: "2026-07-02" },
    { id: "c3", amount: 480, category: "Groceries", date: "2026-07-03" },
    { id: "c4", amount: 510, category: "Groceries", date: "2026-07-04" },
  ];

  const result = await requestAnomalyDetection(transactions, offlineUrl);
  assert.equal(result.success, true);
  assert.equal(result.anomalies_detected, 0, "Uniform transactions should not be flagged as anomalies");
});

test("requestAnomalyDetection handles empty transactions list safely", async () => {
  const offlineUrl = "http://127.0.0.1:59997";
  const result = await requestAnomalyDetection([], offlineUrl);
  assert.equal(result.success, true);
  assert.equal(result.anomalies_detected, 0);
  assert.equal(result.flagged_transactions.length, 0);
});

// ============================================================================
// 3. Anomaly Feedback Endpoint & User Isolation (IDOR Protection) Tests
// ============================================================================

test("updateAnomalyFeedback validates ObjectId parameter", async () => {
  const req = {
    params: { id: "invalid-mongo-id" },
    user: { id: new mongoose.Types.ObjectId().toString() },
    body: {},
  };
  const res = {};

  const caughtError = await new Promise((resolve) => {
    updateAnomalyFeedback(req, res, (err) => {
      resolve(err);
    });
  });

  assert.ok(caughtError, "Must invoke next with an error");
  assert.equal(caughtError.statusCode, 400);
  assert.ok(caughtError.message.includes("Invalid transaction ID"));
});

test("updateAnomalyFeedback enforces user isolation (cannot mark other user's transaction)", async () => {
  const userA_Id = new mongoose.Types.ObjectId().toString();
  const userB_Id = new mongoose.Types.ObjectId().toString();
  const targetTxId = new mongoose.Types.ObjectId().toString();

  // Mock Transaction.findOneAndUpdate to simulate DB response
  const originalFindOneAndUpdate = Transaction.findOneAndUpdate;
  let receivedFilter = null;

  Transaction.findOneAndUpdate = async (filter, update, options) => {
    receivedFilter = filter;
    // Simulate user isolation: only find if userId matches filter
    if (filter._id.toString() === targetTxId && filter.userId.toString() === userA_Id) {
      return {
        _id: targetTxId,
        userId: userA_Id,
        isAnomaly: false,
        anomalyFeedback: "marked_normal",
      };
    }
    return null; // Not found for other user
  };

  try {
    // Attempt by User B to mark User A's transaction
    const reqFromUserB = {
      params: { id: targetTxId },
      user: { id: userB_Id },
      body: { feedback: "marked_normal" },
    };
    const res = {};

    const unauthorizedError = await new Promise((resolve) => {
      updateAnomalyFeedback(reqFromUserB, res, (err) => {
        resolve(err);
      });
    });

    assert.ok(unauthorizedError, "Must reject cross-user access");
    assert.equal(unauthorizedError.statusCode, 404);
    assert.equal(unauthorizedError.message, "Transaction not found");

    // Verify filter strictly scoped to req.user.id
    assert.equal(receivedFilter.userId, userB_Id);
    assert.equal(receivedFilter._id, targetTxId);

    // Now test authorized request by legitimate owner (User A)
    let statusCode = null;
    let responseData = null;
    const reqFromUserA = {
      params: { id: targetTxId },
      user: { id: userA_Id },
      body: { feedback: "marked_normal" },
    };

    await new Promise((resolve) => {
      const resSuccess = {
        status(code) {
          statusCode = code;
          return this;
        },
        json(data) {
          responseData = data;
          resolve();
          return this;
        },
      };
      updateAnomalyFeedback(reqFromUserA, resSuccess, resolve);
    });

    assert.equal(statusCode, 200);
    assert.equal(responseData.success, true);
    assert.equal(responseData.data.isAnomaly, false);
    assert.equal(responseData.data.anomalyFeedback, "marked_normal");
  } finally {
    Transaction.findOneAndUpdate = originalFindOneAndUpdate;
  }
});
