import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import app from "../src/app.js";
import Transaction from "../src/models/Transaction.js";
import Goal from "../src/models/Goal.js";
import ModelResult from "../src/models/ModelResult.js";

let mongoServer;
let tokenA = "";
let tokenB = "";
let userAId = "";
let userBId = "";

test.before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  const regA = await request(app).post("/api/auth/register").send({
    name: "Feature User A",
    email: "features_a@finsight.test",
    password: "Password123!",
  });
  assert.equal(regA.status, 201);
  tokenA = regA.body.token;
  userAId = regA.body.user.id;

  const regB = await request(app).post("/api/auth/register").send({
    name: "Feature User B",
    email: "features_b@finsight.test",
    password: "Password123!",
  });
  assert.equal(regB.status, 201);
  tokenB = regB.body.token;
  userBId = regB.body.user.id;
});

test.after(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

// ============================================================================
// Feature 2: Savings Goals (/api/goals)
// ============================================================================

test("Goals: requires authentication (401)", async () => {
  const res = await request(app).get("/api/goals");
  assert.equal(res.status, 401);

  const postRes = await request(app).post("/api/goals").send({
    name: "Trip",
    targetAmount: 50000,
    targetDate: "2027-06-01",
  });
  assert.equal(postRes.status, 401);
});

test("Goals: empty-data / no-income user sees hasIncomeData:false without fake surplus or completion date", async () => {
  const futureDate = new Date();
  futureDate.setMonth(futureDate.getMonth() + 6);
  const targetDate = futureDate.toISOString().slice(0, 10);

  const createRes = await request(app)
    .post("/api/goals")
    .set("Authorization", `Bearer ${tokenA}`)
    .send({
      name: "Emergency Fund",
      targetAmount: 120000,
      savedSoFar: 20000,
      targetDate,
    });

  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.data.hasIncomeData, false);
  assert.equal(createRes.body.data.averageMonthlySurplus, null);
  assert.equal(createRes.body.data.status, null);
  assert.equal(createRes.body.data.estimatedCompletionDate, null);
  assert.match(createRes.body.data.statusNote, /no income data/i);
  assert.ok(createRes.body.data.requiredMonthlySaving > 0);

  const listRes = await request(app)
    .get("/api/goals")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.hasIncomeData, false);
  assert.equal(listRes.body.averageMonthlySurplus, null);
  assert.equal(listRes.body.data.length, 1);
});

test("Goals: enforces owner-only IDOR isolation across users", async () => {
  const userAGoal = await Goal.findOne({ userId: userAId });
  assert.ok(userAGoal);

  // User B cannot see User A's goal in list
  const listB = await request(app)
    .get("/api/goals")
    .set("Authorization", `Bearer ${tokenB}`);
  assert.equal(listB.status, 200);
  assert.equal(listB.body.data.length, 0);

  // User B cannot update User A's goal
  const putB = await request(app)
    .put(`/api/goals/${userAGoal._id}`)
    .set("Authorization", `Bearer ${tokenB}`)
    .send({
      name: "Hacked",
      targetAmount: 1000,
      savedSoFar: 0,
      targetDate: "2027-06-01",
    });
  assert.equal(putB.status, 404);

  // User B cannot delete User A's goal
  const delB = await request(app)
    .delete(`/api/goals/${userAGoal._id}`)
    .set("Authorization", `Bearer ${tokenB}`);
  assert.equal(delB.status, 404);

  // Invalid ObjectId returns 400
  const badDel = await request(app)
    .delete("/api/goals/invalid-id")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(badDel.status, 400);
});

// ============================================================================
// Feature 3: Demo Data (/api/demo/load, DELETE /api/demo)
// ============================================================================

test("Demo data: requires authentication and enforces user isolation + cache invalidation", async () => {
  const unauthLoad = await request(app).post("/api/demo/load");
  assert.equal(unauthLoad.status, 401);

  const unauthDel = await request(app).delete("/api/demo");
  assert.equal(unauthDel.status, 401);

  // Give User A a real non-demo transaction and a stale ModelResult cache
  await Transaction.create({
    userId: userAId,
    title: "Real Non-Demo Salary",
    amount: 50000,
    type: "income",
    category: "Salary",
    date: "2026-10-01",
    isDemo: false,
  });

  // Give User B a demo transaction to ensure User A clearing demo does not touch User B
  await request(app)
    .post("/api/demo/load")
    .set("Authorization", `Bearer ${tokenB}`);
  const userBDemoCountBefore = await Transaction.countDocuments({ userId: userBId, isDemo: true });
  assert.ok(userBDemoCountBefore > 0);

  await ModelResult.create({
    userId: userAId,
    type: "risk_classification",
    output: { predicted_class: "Medium" },
    modelVersion: "risk-v1.0",
  });

  // User A loads 6-month demo data
  const loadA = await request(app)
    .post("/api/demo/load")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(loadA.status, 200);
  assert.equal(loadA.body.success, true);
  assert.ok(loadA.body.insertedCount >= 70);
  assert.equal(loadA.body.months.length, 6);

  // Cache invalidated
  assert.equal(
    await ModelResult.countDocuments({ userId: userAId, type: "risk_classification" }),
    0
  );

  // Goals now evaluate with surplus status ("On track" / "Tight" / "Off track") & completion date
  const goalsWithIncome = await request(app)
    .get("/api/goals")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(goalsWithIncome.status, 200);
  assert.equal(goalsWithIncome.body.hasIncomeData, true);
  assert.ok(goalsWithIncome.body.averageMonthlySurplus > 0);
  assert.ok(["On track", "Tight", "Off track"].includes(goalsWithIncome.body.data[0].status));
  assert.match(goalsWithIncome.body.data[0].estimatedCompletionDate, /^\d{4}-\d{2}-\d{2}$/);

  // User A clears demo data -> real transaction remains, User B's demo transactions remain
  const delA = await request(app)
    .delete("/api/demo")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(delA.status, 200);
  assert.equal(delA.body.deletedCount, loadA.body.insertedCount);

  assert.equal(await Transaction.countDocuments({ userId: userAId, isDemo: true }), 0);
  assert.equal(await Transaction.countDocuments({ userId: userAId, isDemo: false }), 1);
  assert.equal(
    await Transaction.countDocuments({ userId: userBId, isDemo: true }),
    userBDemoCountBefore
  );
});

// ============================================================================
// Feature 4: Monthly PDF Report (GET /api/reports/monthly)
// ============================================================================

test("Monthly PDF report: auth, validation, 404 empty month, and valid PDF download", async () => {
  const unauth = await request(app).get("/api/reports/monthly?month=2026-10");
  assert.equal(unauth.status, 401);

  const badMonth = await request(app)
    .get("/api/reports/monthly?month=invalid")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(badMonth.status, 400);

  // Month with no data for User A -> 404 JSON message
  const emptyMonth = await request(app)
    .get("/api/reports/monthly?month=2024-01")
    .set("Authorization", `Bearer ${tokenA}`);
  assert.equal(emptyMonth.status, 404);
  assert.match(emptyMonth.body.message, /no transaction data found/i);

  // Add an expense & flagged anomaly for User A in 2026-10
  await Transaction.create([
    {
      userId: userAId,
      title: "House Rent",
      amount: 15000,
      type: "expense",
      category: "Housing",
      date: "2026-10-02",
    },
    {
      userId: userAId,
      title: "Luxury Watch Spike",
      amount: 25000,
      type: "expense",
      category: "Shopping",
      date: "2026-10-15",
      isAnomaly: true,
      anomalyScore: 91,
      anomalyReason: "6.5x usual Shopping spend",
    },
  ]);

  const pdfRes = await request(app)
    .get("/api/reports/monthly?month=2026-10")
    .set("Authorization", `Bearer ${tokenA}`)
    .buffer(true)
    .parse((res, cb) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => cb(null, Buffer.concat(chunks)));
    });

  assert.equal(pdfRes.status, 200);
  assert.match(pdfRes.headers["content-type"], /application\/pdf/);
  assert.match(pdfRes.headers["content-disposition"], /finsight-report-2026-10\.pdf/);

  const pdfText = pdfRes.body.toString("latin1");
  assert.ok(pdfText.startsWith("%PDF-1.4"));
  assert.ok(pdfText.includes("%%EOF"));
  assert.ok(pdfText.includes("Monthly Financial Report \\(2026-10\\)"));
  assert.ok(pdfText.includes("Top 5 Spending Categories"));
  assert.ok(pdfText.includes("Luxury Watch Spike"));
});
