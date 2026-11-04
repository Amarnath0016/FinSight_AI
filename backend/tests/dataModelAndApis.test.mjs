import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Transaction from "../src/models/Transaction.js";
import FinancialProfile from "../src/models/FinancialProfile.js";
import HealthScore from "../src/models/HealthScore.js";
import ModelResult from "../src/models/ModelResult.js";
import { computeTransactionHash } from "../src/controllers/uploadController.js";
import { transactionSchema } from "../src/validators/transaction.validator.js";

test("Transaction model schema supports debt type, optional merchant, and indexes", () => {
  const schema = Transaction.schema;
  const typeEnum = schema.path("type").enumValues;
  assert.ok(typeEnum.includes("income"));
  assert.ok(typeEnum.includes("expense"));
  assert.ok(typeEnum.includes("debt"));

  assert.ok(schema.path("merchant"));
  assert.equal(schema.path("merchant").instance, "String");

  // Check compound indexes
  const indexes = schema.indexes();
  const hasCategoryIndex = indexes.some(
    ([fields]) => fields.userId === 1 && fields.category === 1 && fields.date === -1
  );
  const hasTypeIndex = indexes.some(
    ([fields]) => fields.userId === 1 && fields.type === 1 && fields.date === -1
  );
  assert.ok(hasCategoryIndex, "Should have { userId: 1, category: 1, date: -1 } index");
  assert.ok(hasTypeIndex, "Should have { userId: 1, type: 1, date: -1 } index");
});

test("transactionSchema validates debt transaction with merchant", () => {
  const validDebt = {
    title: "Car Loan EMI",
    amount: 8500,
    type: "debt",
    category: "Loans",
    merchant: "HDFC Auto Finance",
    date: "2026-10-15",
  };

  const parsed = transactionSchema.safeParse(validDebt);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.type, "debt");
  assert.equal(parsed.data.merchant, "HDFC Auto Finance");
});

test("FinancialProfile model schema defines expected structure", () => {
  const schema = FinancialProfile.schema;
  assert.ok(schema.path("userId"));
  assert.ok(schema.path("period"));
  assert.ok(schema.path("features"));
  assert.ok(schema.path("calculatedAt"));

  const doc = new FinancialProfile({
    userId: new mongoose.Types.ObjectId(),
    period: "2026-10",
    features: { savingsRate: 0.45, discretionaryRatio: 0.22 },
  });
  assert.equal(doc.period, "2026-10");
  assert.equal(doc.features.savingsRate, 0.45);
});

test("HealthScore model schema defines expected structure and bounds", () => {
  const schema = HealthScore.schema;
  assert.ok(schema.path("userId"));
  assert.ok(schema.path("totalScore"));
  assert.ok(schema.path("components"));
  assert.ok(schema.path("formulaVersion"));
  assert.ok(schema.path("explanation"));

  const doc = new HealthScore({
    userId: new mongoose.Types.ObjectId(),
    totalScore: 82,
    components: [{ name: "Savings", score: 35 }],
    formulaVersion: "1.0",
    explanation: "Strong cash cushion",
  });
  assert.equal(doc.totalScore, 82);
  assert.equal(doc.formulaVersion, "1.0");
  assert.equal(doc.components.length, 1);
});

test("ModelResult model schema defines expected structure", () => {
  const schema = ModelResult.schema;
  assert.ok(schema.path("userId"));
  assert.ok(schema.path("type"));
  assert.ok(schema.path("output"));
  assert.ok(schema.path("modelVersion"));
  assert.ok(schema.path("createdAt"));

  const doc = new ModelResult({
    userId: new mongoose.Types.ObjectId(),
    type: "spending_segmentation",
    output: { cluster: 2, label: "Disciplined Saver" },
    modelVersion: "2.1",
  });
  assert.equal(doc.type, "spending_segmentation");
  assert.equal(doc.output.cluster, 2);
  assert.equal(doc.modelVersion, "2.1");
});

test("computeTransactionHash generates identical deterministic hash for matching inputs", () => {
  const userId = "671df1111111111111111111";
  const hash1 = computeTransactionHash(userId, "2026-10-01", 5000, "Monthly Salary", "income");
  const hash2 = computeTransactionHash(userId, "2026-10-01", 5000.0, "  monthly salary  ", "INCOME");
  const hash3 = computeTransactionHash(userId, "2026-10-02", 5000, "Monthly Salary", "income");

  assert.equal(typeof hash1, "string");
  assert.equal(hash1.length, 64); // SHA-256 hex length
  assert.equal(hash1, hash2, "Normalizes casing, whitespace, and decimals");
  assert.notEqual(hash1, hash3, "Different date produces different hash");
});

test("CSV commit duplicate detection skips matching hash and accepts new rows", () => {
  const userId = "671df2222222222222222222";
  const existingRecords = [
    { userId, date: "2026-10-01", amount: 65000, title: "Monthly Salary", type: "income" },
    { userId, date: "2026-10-05", amount: 4500, title: "Supermarket Groceries", type: "expense" },
  ];

  const existingHashes = new Set(
    existingRecords.map((r) =>
      computeTransactionHash(r.userId, r.date, r.amount, r.title, r.type)
    )
  );

  const incomingBatch = [
    // Duplicate of existing record 1
    { date: "2026-10-01", amount: 65000, title: "Monthly Salary", type: "income", category: "Salary" },
    // Brand new transaction
    { date: "2026-10-10", amount: 8500, title: "Car Loan EMI", type: "debt", category: "Loans" },
    // Duplicate inside the incoming batch
    { date: "2026-10-10", amount: 8500, title: "Car Loan EMI", type: "debt", category: "Loans" },
  ];

  const seenInBatch = new Set();
  const toInsert = [];
  let skippedCount = 0;

  for (const item of incomingBatch) {
    const hash = computeTransactionHash(userId, item.date, item.amount, item.title, item.type);
    if (existingHashes.has(hash) || seenInBatch.has(hash)) {
      skippedCount++;
    } else {
      seenInBatch.add(hash);
      toInsert.push(item);
    }
  }

  assert.equal(toInsert.length, 1);
  assert.equal(skippedCount, 2);
  assert.equal(toInsert[0].title, "Car Loan EMI");
  assert.equal(toInsert[0].type, "debt");
});

test("Transaction pagination meta calculator computes expected pages and boundaries", () => {
  function computePaginationMeta(total, pageInput, limitInput) {
    const page = Math.max(1, parseInt(pageInput, 10) || 1);
    const limit = Math.max(1, parseInt(limitInput, 10) || 20);
    const pages = Math.ceil(total / limit) || (total === 0 ? 0 : 1);
    return { total, page, pages, limit };
  }

  // 45 items, limit 20 -> 3 pages
  const meta1 = computePaginationMeta(45, 1, 20);
  assert.deepEqual(meta1, { total: 45, page: 1, pages: 3, limit: 20 });

  // 0 items -> 0 pages
  const meta2 = computePaginationMeta(0, 1, 20);
  assert.deepEqual(meta2, { total: 0, page: 1, pages: 0, limit: 20 });

  // 20 items, limit 20 -> 1 page
  const meta3 = computePaginationMeta(20, 2, 20);
  assert.deepEqual(meta3, { total: 20, page: 2, pages: 1, limit: 20 });
});

