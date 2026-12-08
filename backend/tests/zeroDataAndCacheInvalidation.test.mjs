import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../src/app.js";
import Transaction from "../src/models/Transaction.js";
import HealthScore from "../src/models/HealthScore.js";
import FinancialProfile from "../src/models/FinancialProfile.js";
import ModelResult from "../src/models/ModelResult.js";
import { parseAndValidateCsv } from "../src/services/csv.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEST_SUITE_DIR = path.join(__dirname, "../../sample-data/test-suite");

let mongoServer;
let userAToken = "";
let userBToken = "";
let userAId = "";
let userBId = "";

test.before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const regA = await request(app).post("/api/auth/register").send({
    name: "Zero Data User A",
    email: "zerodata_a@finsight.test",
    password: "Password123!",
  });
  assert.equal(regA.status, 201);
  userAToken = regA.body.token;
  userAId = regA.body.user.id;

  const regB = await request(app).post("/api/auth/register").send({
    name: "Zero Data User B",
    email: "zerodata_b@finsight.test",
    password: "Password123!",
  });
  assert.equal(regB.status, 201);
  userBToken = regB.body.token;
  userBId = regB.body.user.id;
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

test("1. Zero-transaction user gets hasData:false on health-score and writes zero DB docs", async () => {
  const res = await request(app)
    .get("/api/health-score")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(res.body.data, {
    hasData: false,
    score: null,
    label: null,
    components: [],
    improvementTips: [],
    transactionCount: 0,
  });

  assert.equal(await HealthScore.countDocuments({ userId: userAId }), 0);
  assert.equal(await FinancialProfile.countDocuments({ userId: userAId }), 0);
});

test("2. Zero-transaction user gets hasData:false on GET/POST /api/ml/risk without ML calls or ModelResult writes", async () => {
  const originalFetch = global.fetch;
  let mlRiskCalls = 0;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/risk/")) {
      mlRiskCalls++;
    }
    return originalFetch(url, opts);
  };

  try {
    const getRes = await request(app)
      .get("/api/ml/risk")
      .set("Authorization", `Bearer ${userAToken}`);

    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.success, true);
    assert.deepEqual(getRes.body.data, {
      hasData: false,
      predicted_class: null,
      risk_score: null,
      probabilities: null,
      has_transactions: false,
      total_transactions: 0,
    });

    const postRes = await request(app)
      .post("/api/ml/risk")
      .set("Authorization", `Bearer ${userAToken}`);

    assert.equal(postRes.status, 200);
    assert.equal(postRes.body.success, true);
    assert.deepEqual(postRes.body.data, {
      hasData: false,
      predicted_class: null,
      risk_score: null,
      probabilities: null,
      has_transactions: false,
      total_transactions: 0,
    });

    assert.equal(mlRiskCalls, 0);
    assert.equal(await ModelResult.countDocuments({ userId: userAId }), 0);
  } finally {
    global.fetch = originalFetch;
  }
});

test("3. All other derived endpoints return hasData:false on zero transactions without DB writes", async () => {
  const [
    forecastRes,
    segRes,
    simRes,
    subsRes,
    pacingRes,
    monthlyRes,
    catsRes,
    merchRes,
    anomPostRes,
    anomGetRes,
  ] = await Promise.all([
    request(app).get("/api/ml/forecast").set("Authorization", `Bearer ${userAToken}`),
    request(app).get("/api/analytics/segmentation").set("Authorization", `Bearer ${userAToken}`),
    request(app).post("/api/simulate").set("Authorization", `Bearer ${userAToken}`).send({}),
    request(app).get("/api/analytics/subscriptions").set("Authorization", `Bearer ${userAToken}`),
    request(app).get("/api/analytics/budget-pacing").set("Authorization", `Bearer ${userAToken}`),
    request(app).get("/api/analytics/monthly").set("Authorization", `Bearer ${userAToken}`),
    request(app).get("/api/analytics/categories").set("Authorization", `Bearer ${userAToken}`),
    request(app).get("/api/analytics/top-merchants").set("Authorization", `Bearer ${userAToken}`),
    request(app).post("/api/ml/anomalies").set("Authorization", `Bearer ${userAToken}`),
    request(app).get("/api/ml/anomalies").set("Authorization", `Bearer ${userAToken}`),
  ]);

  assert.equal(forecastRes.status, 200);
  assert.equal(forecastRes.body.data.hasData, false);
  assert.deepEqual(forecastRes.body.data.predictions, []);

  assert.equal(segRes.status, 200);
  assert.equal(segRes.body.hasData, false);
  assert.equal(segRes.body.transactionCount, 0);

  assert.equal(simRes.status, 200);
  assert.equal(simRes.body.hasData, false);
  assert.equal(simRes.body.simulated, null);
  assert.equal(simRes.body.riskComparison, null);

  assert.equal(subsRes.status, 200);
  assert.equal(subsRes.body.hasData, false);
  assert.equal(subsRes.body.transactionCount, 0);

  assert.equal(pacingRes.status, 200);
  assert.equal(pacingRes.body.hasData, false);
  assert.equal(pacingRes.body.transactionCount, 0);

  assert.equal(monthlyRes.status, 200);
  assert.equal(monthlyRes.body.hasData, false);

  assert.equal(catsRes.status, 200);
  assert.equal(catsRes.body.hasData, false);

  assert.equal(merchRes.status, 200);
  assert.equal(merchRes.body.hasData, false);

  assert.equal(anomPostRes.status, 200);
  assert.equal(anomPostRes.body.hasData, false);

  assert.equal(anomGetRes.status, 200);
  assert.equal(anomGetRes.body.hasData, false);

  assert.equal(await ModelResult.countDocuments({ userId: userAId }), 0);
});

test("4. CSV commit invalidates stale cache, computes fresh health score (97) & risk (42 txs), and deduplicates HealthScore snapshots", async () => {
  // Seed a stale cached ModelResult to simulate legacy/stale cache
  await ModelResult.create({
    userId: userAId,
    type: "risk_classification",
    output: {
      predicted_class: "Medium",
      risk_score: 51.5,
      has_transactions: false,
      total_transactions: 0,
      source: "python-ml",
    },
    modelVersion: "risk-v1.0",
  });

  const csv01 = fs.readFileSync(path.join(TEST_SUITE_DIR, "01_clean_baseline.csv"), "utf8");
  const { validTransactions } = parseAndValidateCsv(csv01);
  assert.equal(validTransactions.length, 42);

  const commitRes = await request(app)
    .post("/api/upload/commit")
    .set("Authorization", `Bearer ${userAToken}`)
    .send({ transactions: validTransactions });

  assert.equal(commitRes.status, 200);
  assert.equal(commitRes.body.insertedCount, 42);

  // Stale ModelResult was invalidated by commitCsv
  assert.equal(
    await ModelResult.countDocuments({ userId: userAId, type: "risk_classification" }),
    0
  );

  // Health score: 97 (Excellent) and deduplicated on repeat GET
  const hs1 = await request(app)
    .get("/api/health-score")
    .set("Authorization", `Bearer ${userAToken}`);
  assert.equal(hs1.status, 200);
  assert.equal(hs1.body.data.hasData, true);
  assert.equal(hs1.body.data.score, 97);
  assert.equal(hs1.body.data.label, "Excellent");
  assert.equal(hs1.body.data.transactionCount, 42);

  const hs2 = await request(app)
    .get("/api/health-score")
    .set("Authorization", `Bearer ${userAToken}`);
  assert.equal(hs2.status, 200);
  assert.equal(await HealthScore.countDocuments({ userId: userAId }), 1);

  // Risk: fresh computation with total_transactions = 42
  const riskRes = await request(app)
    .get("/api/ml/risk")
    .set("Authorization", `Bearer ${userAToken}`);
  assert.equal(riskRes.status, 200);
  assert.equal(riskRes.body.data.hasData, true);
  assert.equal(riskRes.body.data.has_transactions, true);
  assert.equal(riskRes.body.data.total_transactions, 42);
  assert.equal(riskRes.body.isCached, false);
});

test("5. Transaction create, update, and delete invalidate risk cache and recompute with updated count", async () => {
  // Seed a non-fallback cached risk result matching current fingerprint so we prove invalidation works
  await ModelResult.deleteMany({ userId: userAId, type: "risk_classification" });
  const initialRisk = await request(app)
    .get("/api/ml/risk")
    .set("Authorization", `Bearer ${userAId ? userAToken : ""}`);
  assert.equal(initialRisk.body.data.total_transactions, 42);

  // Create transaction -> invalidates cache -> total_transactions becomes 43
  const createRes = await request(app)
    .post("/api/transactions")
    .set("Authorization", `Bearer ${userAToken}`)
    .send({
      title: "Bonus Deposit",
      amount: 10000,
      type: "income",
      category: "Salary",
      date: "2026-10-25",
    });
  assert.equal(createRes.status, 201);
  const createdId = createRes.body.data._id;
  assert.equal(
    await ModelResult.countDocuments({ userId: userAId, type: "risk_classification" }),
    0
  );

  const afterCreateRisk = await request(app)
    .get("/api/ml/risk")
    .set("Authorization", `Bearer ${userAToken}`);
  assert.equal(afterCreateRisk.body.data.total_transactions, 43);
  assert.equal(afterCreateRisk.body.isCached, false);

  // Update transaction -> invalidates cache
  const updateRes = await request(app)
    .put(`/api/transactions/${createdId}`)
    .set("Authorization", `Bearer ${userAToken}`)
    .send({
      title: "Bonus Deposit Updated",
      amount: 25000,
      type: "income",
      category: "Salary",
      date: "2026-10-25",
    });
  assert.equal(updateRes.status, 200);
  assert.equal(
    await ModelResult.countDocuments({ userId: userAId, type: "risk_classification" }),
    0
  );

  const afterUpdateRisk = await request(app)
    .get("/api/ml/risk")
    .set("Authorization", `Bearer ${userAToken}`);
  assert.equal(afterUpdateRisk.body.data.total_transactions, 43);
  assert.equal(afterUpdateRisk.body.isCached, false);

  // Delete transaction -> invalidates cache -> total_transactions returns to 42
  const deleteRes = await request(app)
    .delete(`/api/transactions/${createdId}`)
    .set("Authorization", `Bearer ${userAToken}`);
  assert.equal(deleteRes.status, 200);
  assert.equal(
    await ModelResult.countDocuments({ userId: userAId, type: "risk_classification" }),
    0
  );

  const afterDeleteRisk = await request(app)
    .get("/api/ml/risk")
    .set("Authorization", `Bearer ${userAToken}`);
  assert.equal(afterDeleteRisk.body.data.total_transactions, 42);
  assert.equal(afterDeleteRisk.body.isCached, false);
});

test("6. User isolation & debt-stressed CSV: User B stays empty until upload, then sees 25 (At Risk) without leaking User A data", async () => {
  // User B still has 0 transactions while User A has 42
  const hsBEmpty = await request(app)
    .get("/api/health-score")
    .set("Authorization", `Bearer ${userBToken}`);
  assert.equal(hsBEmpty.status, 200);
  assert.equal(hsBEmpty.body.data.hasData, false);
  assert.equal(hsBEmpty.body.data.transactionCount, 0);

  const riskBEmpty = await request(app)
    .get("/api/ml/risk")
    .set("Authorization", `Bearer ${userBToken}`);
  assert.equal(riskBEmpty.status, 200);
  assert.equal(riskBEmpty.body.data.hasData, false);
  assert.equal(riskBEmpty.body.data.total_transactions, 0);

  // Upload 03_debt_stressed.csv (51 rows) for User B
  const csv03 = fs.readFileSync(path.join(TEST_SUITE_DIR, "03_debt_stressed.csv"), "utf8");
  const { validTransactions } = parseAndValidateCsv(csv03);
  assert.equal(validTransactions.length, 51);

  const commitB = await request(app)
    .post("/api/upload/commit")
    .set("Authorization", `Bearer ${userBToken}`)
    .send({ transactions: validTransactions });
  assert.equal(commitB.status, 200);
  assert.equal(commitB.body.insertedCount, 51);

  const hsB = await request(app)
    .get("/api/health-score")
    .set("Authorization", `Bearer ${userBToken}`);
  assert.equal(hsB.status, 200);
  assert.equal(hsB.body.data.hasData, true);
  assert.equal(hsB.body.data.score, 25);
  assert.equal(hsB.body.data.label, "At Risk");
  assert.equal(hsB.body.data.transactionCount, 51);

  const riskB = await request(app)
    .get("/api/ml/risk")
    .set("Authorization", `Bearer ${userBToken}`);
  assert.equal(riskB.status, 200);
  assert.equal(riskB.body.data.hasData, true);
  assert.equal(riskB.body.data.total_transactions, 51);
  assert.equal(riskB.body.data.predicted_class, "High");
  assert.ok(riskB.body.data.input_features.debt_ratio >= 0.58);

  // User A's health score must still be 97 (42 txs), unaffected by User B
  const hsA = await request(app)
    .get("/api/health-score")
    .set("Authorization", `Bearer ${userAToken}`);
  assert.equal(hsA.body.data.score, 97);
  assert.equal(hsA.body.data.transactionCount, 42);

  // If User B's transactions are cleared, User B immediately sees empty state again
  await Transaction.deleteMany({ userId: userBId });
  const hsBCleared = await request(app)
    .get("/api/health-score")
    .set("Authorization", `Bearer ${userBToken}`);
  assert.equal(hsBCleared.body.data.hasData, false);
  const riskBCleared = await request(app)
    .get("/api/ml/risk")
    .set("Authorization", `Bearer ${userBToken}`);
  assert.equal(riskBCleared.body.data.hasData, false);
  assert.equal(riskBCleared.body.data.predicted_class, null);
});
