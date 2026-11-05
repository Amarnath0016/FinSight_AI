import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../src/app.js";

let mongoServer;
let userAToken = "";
let userBToken = "";
let userAId = "";
let userBId = "";
let transactionAId = "";
let transactionBId = "";

test.before(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

// ----------------- Documentation & Health -----------------

test("GET / - Root welcome probe returns online status", async () => {
  const res = await request(app).get("/");
  assert.equal(res.status, 200);
  assert.equal(res.body.status, "online");
  assert.equal(res.body.version, "1.0.0");
});

test("GET /api/health - Health check probe returns 200 and connected database", async () => {
  const res = await request(app).get("/api/health");
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.database.connected, true);
});

test("GET /api/docs/ - Serves OpenAPI Swagger documentation", async () => {
  const res = await request(app).get("/api/docs/");
  assert.equal(res.status, 200);
  assert.match(res.text, /Swagger UI/i);
});

// ----------------- Authentication & User Registration -----------------

test("POST /api/auth/register - Successfully registers User A", async () => {
  const res = await request(app)
    .post("/api/auth/register")
    .send({
      name: "User Alpha",
      email: "user.alpha@finsight.ai",
      password: "Password123!",
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.ok(res.body.token);
  assert.equal(res.body.user.email, "user.alpha@finsight.ai");

  userAToken = res.body.token;
  userAId = res.body.user.id || res.body.user._id;
});

test("POST /api/auth/register - Successfully registers User B", async () => {
  const res = await request(app)
    .post("/api/auth/register")
    .send({
      name: "User Beta",
      email: "user.beta@finsight.ai",
      password: "Password123!",
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.ok(res.body.token);

  userBToken = res.body.token;
  userBId = res.body.user.id || res.body.user._id;
  assert.notEqual(userAId, userBId);
});

test("POST /api/auth/register - Rejects duplicate email with 409", async () => {
  const res = await request(app)
    .post("/api/auth/register")
    .send({
      name: "User Alpha Duplicate",
      email: "user.alpha@finsight.ai",
      password: "Password123!",
    });

  assert.equal(res.status, 409);
  assert.match(res.body.message, /already exists/i);
});

test("POST /api/auth/login - Successfully logs in with valid credentials", async () => {
  const res = await request(app)
    .post("/api/auth/login")
    .send({
      email: "user.alpha@finsight.ai",
      password: "Password123!",
    });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(res.body.token);
  userAToken = res.body.token;
});

test("POST /api/auth/login - Rejects invalid password with 401", async () => {
  const res = await request(app)
    .post("/api/auth/login")
    .send({
      email: "user.alpha@finsight.ai",
      password: "WrongPassword999!",
    });

  assert.equal(res.status, 401);
  assert.match(res.body.message, /invalid/i);
});

test("GET /api/auth/me - Retrieves authenticated user profile", async () => {
  const res = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.user.email, "user.alpha@finsight.ai");
});

test("GET /api/auth/me - Rejects request with missing token with 401", async () => {
  const res = await request(app).get("/api/auth/me");
  assert.equal(res.status, 401);
});

// ----------------- Transactions CRUD & User Isolation -----------------

test("POST /api/transactions - User B creates a private transaction", async () => {
  const res = await request(app)
    .post("/api/transactions")
    .set("Authorization", `Bearer ${userBToken}`)
    .send({
      title: "User B Private Medical Expense",
      amount: 14500,
      type: "expense",
      category: "Healthcare",
      merchant: "Apollo Clinic",
      date: "2026-10-14",
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.ok(res.body.data._id);
  transactionBId = res.body.data._id;
});

test("USER ISOLATION: User A cannot list or see User B's transaction", async () => {
  const res = await request(app)
    .get("/api/transactions")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 0);
  const hasUserBTransaction = res.body.data.some((tx) => tx._id === transactionBId);
  assert.equal(hasUserBTransaction, false);
});

test("USER ISOLATION: User A cannot update User B's transaction (returns 404)", async () => {
  const res = await request(app)
    .put(`/api/transactions/${transactionBId}`)
    .set("Authorization", `Bearer ${userAToken}`)
    .send({
      title: "Hacked by User A",
      amount: 100,
      type: "expense",
      category: "Healthcare",
      date: "2026-10-14",
    });

  assert.equal(res.status, 404);
});

test("USER ISOLATION: User A cannot delete User B's transaction (returns 404)", async () => {
  const res = await request(app)
    .delete(`/api/transactions/${transactionBId}`)
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 404);
});

test("USER ISOLATION: User A cannot update anomaly feedback on User B's transaction (returns 404)", async () => {
  const res = await request(app)
    .patch(`/api/transactions/${transactionBId}/anomaly-feedback`)
    .set("Authorization", `Bearer ${userAToken}`)
    .send({ isNormal: true });

  assert.equal(res.status, 404);
});

test("POST /api/transactions - User A creates an authorized transaction", async () => {
  const res = await request(app)
    .post("/api/transactions")
    .set("Authorization", `Bearer ${userAToken}`)
    .send({
      title: "User A Salary Credit",
      amount: 85000,
      type: "income",
      category: "Salary",
      merchant: "Tech Corp",
      date: "2026-10-01",
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.title, "User A Salary Credit");
  transactionAId = res.body.data._id;
});

test("GET /api/transactions - User A lists transactions with filtering", async () => {
  const res = await request(app)
    .get("/api/transactions?type=income")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].amount, 85000);
});

test("PUT /api/transactions/:id - User A updates their own transaction", async () => {
  const res = await request(app)
    .put(`/api/transactions/${transactionAId}`)
    .set("Authorization", `Bearer ${userAToken}`)
    .send({
      title: "User A Revised Salary Credit",
      amount: 90000,
      type: "income",
      category: "Salary",
      merchant: "Tech Corp",
      date: "2026-10-01",
    });

  assert.equal(res.status, 200);
  assert.equal(res.body.data.title, "User A Revised Salary Credit");
  assert.equal(res.body.data.amount, 90000);
});

test("PATCH /api/transactions/:id/anomaly-feedback - User A updates anomaly feedback", async () => {
  const res = await request(app)
    .patch(`/api/transactions/${transactionAId}/anomaly-feedback`)
    .set("Authorization", `Bearer ${userAToken}`)
    .send({ isNormal: true });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.isAnomaly, false);
});

test("DELETE /api/transactions/:id - User A deletes their own transaction", async () => {
  const res = await request(app)
    .delete(`/api/transactions/${transactionAId}`)
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
});

// ----------------- CSV Upload & Staging Preview -----------------

test("POST /api/upload/preview - Parses and validates CSV statement", async () => {
  const csvContent =
    "Date,Title,Amount,Type,Category\n" +
    "2026-10-01,Tech Monthly Salary,80000,income,Salary\n" +
    "2026-10-04,Apartment Rent,24000,expense,Housing\n" +
    "2026-10-08,Organic Supermarket,6500,expense,Food";

  const res = await request(app)
    .post("/api/upload/preview")
    .set("Authorization", `Bearer ${userAToken}`)
    .attach("file", Buffer.from(csvContent), "statement.csv");

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.validTransactions.length, 3);
  assert.equal(res.body.summary.validCount, 3);
  assert.equal(res.body.summary.invalidCount, 0);
});

test("POST /api/upload/commit - Persists staged transactions", async () => {
  const transactionsToCommit = [
    { date: "2026-10-01", title: "Tech Monthly Salary", amount: 80000, type: "income", category: "Salary" },
    { date: "2026-10-04", title: "Apartment Rent", amount: 24000, type: "expense", category: "Housing" },
    { date: "2026-10-08", title: "Organic Supermarket", amount: 6500, type: "expense", category: "Food" },
  ];

  const res = await request(app)
    .post("/api/upload/commit")
    .set("Authorization", `Bearer ${userAToken}`)
    .send({ transactions: transactionsToCommit });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.insertedCount, 3);
});

// ----------------- Financial Health Score Endpoints -----------------

test("GET /api/health-score - Calculates health score and stores in profile", async () => {
  const res = await request(app)
    .get("/api/health-score")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  const scoreVal = res.body.data.score ?? res.body.data.totalScore;
  assert.ok(typeof scoreVal === "number");
  assert.ok(scoreVal >= 0 && scoreVal <= 100);
  assert.ok(Array.isArray(res.body.data.components));
  assert.equal(res.body.data.components.length, 5);
});

test("GET /api/health-score/history - Retrieves score progression", async () => {
  const res = await request(app)
    .get("/api/health-score/history")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.data));
  assert.ok(res.body.data.length >= 1);
});

// ----------------- Machine Learning Endpoints -----------------

test("POST /api/ml/risk - Evaluates risk classification", async () => {
  const res = await request(app)
    .post("/api/ml/risk")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(["Low", "Medium", "High"].includes(res.body.data.predicted_class));
  assert.ok(res.body.data.probabilities);
});

test("GET /api/ml/risk/model-info - Returns model metadata", async () => {
  const res = await request(app)
    .get("/api/ml/risk/model-info")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.ok(res.body.modelVersion || res.body.model_version);
});

test("POST /api/ml/anomalies - Runs anomaly detection", async () => {
  const res = await request(app)
    .post("/api/ml/anomalies")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.anomalies));
});

test("GET /api/ml/forecast - Projects 3-month spending forecast", async () => {
  const res = await request(app)
    .get("/api/ml/forecast")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.data.predictions));
  assert.equal(res.body.data.predictions.length, 3);
  assert.ok(res.body.data.model_name);
});

test("GET /api/analytics/segmentation - Retrieves KMeans cluster persona", async () => {
  const res = await request(app)
    .get("/api/analytics/segmentation")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(res.body.segmentation.cluster_name || typeof res.body.segmentation.cluster === "number");
  assert.ok(res.body.segmentation.description);
});

test("GET /api/analytics/cluster-pca - Retrieves 2D coordinates", async () => {
  const res = await request(app)
    .get("/api/analytics/cluster-pca")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
});

// ----------------- AI Copilot Endpoints -----------------

test("POST /api/copilot/chat - Answers question using intent router & context", async () => {
  const res = await request(app)
    .post("/api/copilot/chat")
    .set("Authorization", `Bearer ${userAToken}`)
    .send({ message: "What is my financial health score?" });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(res.body.message.content.length > 50);
  assert.match(res.body.message.content, /Health Score/i);
  assert.match(res.body.message.content, /FinSight AI provides financial education/i);
});

test("GET /api/copilot/history - Retrieves conversation message thread", async () => {
  const res = await request(app)
    .get("/api/copilot/history")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.messages));
  assert.ok(res.body.messages.length >= 2);
});

test("DELETE /api/copilot/history - Clears conversation messages", async () => {
  const res = await request(app)
    .delete("/api/copilot/history")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
});

// ----------------- What-If Simulation & Scenarios -----------------

test("POST /api/simulate - Runs financial what-if simulation", async () => {
  const res = await request(app)
    .post("/api/simulate")
    .set("Authorization", `Bearer ${userAToken}`)
    .send({
      incomeAdjustmentPct: 10,
      categoryCuts: { Housing: 10 },
      newEmiAmount: 0,
    });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(res.body.simulated);
  assert.ok(res.body.deltas);
});

test("POST /api/scenarios - Saves What-If scenario", async () => {
  const res = await request(app)
    .post("/api/scenarios")
    .set("Authorization", `Bearer ${userAToken}`)
    .send({
      name: "Aggressive Savings 2026",
      adjustments: {
        incomePercentChange: 15,
      },
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.equal(res.body.scenario.name, "Aggressive Savings 2026");
});

test("GET /api/scenarios - Lists user saved scenarios", async () => {
  const res = await request(app)
    .get("/api/scenarios")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.scenarios));
  assert.equal(res.body.scenarios.length, 1);
});

// ----------------- Analytics Endpoints -----------------

test("GET /api/analytics/subscriptions - Identifies recurring subscriptions", async () => {
  const res = await request(app)
    .get("/api/analytics/subscriptions")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.subscriptions));
});

test("GET /api/analytics/budget-pacing - Computes daily burn rate and pacing", async () => {
  const res = await request(app)
    .get("/api/analytics/budget-pacing")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.categoryBudgets));
});

test("GET /api/analytics/monthly - Returns monthly aggregate cash flows", async () => {
  const res = await request(app)
    .get("/api/analytics/monthly")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.data));
});

test("GET /api/analytics/categories - Returns spending categorized distribution", async () => {
  const res = await request(app)
    .get("/api/analytics/categories")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.data));
});

test("GET /api/analytics/top-merchants - Returns ranked merchant spending", async () => {
  const res = await request(app)
    .get("/api/analytics/top-merchants?limit=5")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(Array.isArray(res.body.data));
});

// ----------------- Budgets User Isolation -----------------

let budgetBId = "";

test("POST /api/budgets - User B creates a private budget", async () => {
  const res = await request(app)
    .post("/api/budgets")
    .set("Authorization", `Bearer ${userBToken}`)
    .send({
      category: "Entertainment",
      monthlyLimit: 8000,
    });

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.ok(res.body.budget._id);
  budgetBId = res.body.budget._id;
});

test("USER ISOLATION: User A cannot see User B's budget in list", async () => {
  const res = await request(app)
    .get("/api/budgets")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  const budgets = res.body.budgets || [];
  const foundUserBBudget = budgets.some((b) => String(b._id) === String(budgetBId));
  assert.equal(foundUserBBudget, false);
});

test("USER ISOLATION: User A cannot delete User B's budget (returns 404)", async () => {
  const res = await request(app)
    .delete(`/api/budgets/${budgetBId}`)
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 404);
});

test("DELETE /api/budgets/:id - User B deletes their own budget", async () => {
  const res = await request(app)
    .delete(`/api/budgets/${budgetBId}`)
    .set("Authorization", `Bearer ${userBToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
});

// ----------------- Scenarios User Isolation -----------------

let scenarioBId = "";

test("POST /api/scenarios - User B creates a private scenario", async () => {
  const res = await request(app)
    .post("/api/scenarios")
    .set("Authorization", `Bearer ${userBToken}`)
    .send({
      name: "User B Early Retirement",
      adjustments: { incomePercentChange: 20 },
    });

  assert.equal(res.status, 201);
  assert.equal(res.body.success, true);
  assert.ok(res.body.scenario._id);
  scenarioBId = res.body.scenario._id;
});

test("USER ISOLATION: User A cannot see User B's scenario in list", async () => {
  const res = await request(app)
    .get("/api/scenarios")
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 200);
  const scenarios = res.body.scenarios || [];
  const foundUserBScenario = scenarios.some((s) => String(s._id) === String(scenarioBId));
  assert.equal(foundUserBScenario, false);
});

test("USER ISOLATION: User A cannot delete User B's scenario (returns 404)", async () => {
  const res = await request(app)
    .delete(`/api/scenarios/${scenarioBId}`)
    .set("Authorization", `Bearer ${userAToken}`);

  assert.equal(res.status, 404);
});

test("DELETE /api/scenarios/:id - User B deletes their own scenario", async () => {
  const res = await request(app)
    .delete(`/api/scenarios/${scenarioBId}`)
    .set("Authorization", `Bearer ${userBToken}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
});
