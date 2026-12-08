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
import UserCategoryRule from "../src/models/UserCategoryRule.js";
import ModelResult from "../src/models/ModelResult.js";
import {
  normalizeHeader,
  normalizeDate,
  parseAndValidateCsv,
  cleanNarration,
  normalizeMerchantKey,
} from "../src/services/csv.service.js";
import { categorizeTransactions } from "../src/services/categorization.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BANK_STYLE_DIR = path.join(__dirname, "../../sample-data/test-suite/bank-style");

function matchExpectedCategory(actualCategory, expectedSpec) {
  // expectedSpec examples: "Food", "Loans (type debt)", "Interest (income)", "Housing or Uncategorized", "Uncategorized or Food"
  const cleaned = expectedSpec.replace(/\s*\([^)]*\)\s*/g, "").trim();
  const allowed = cleaned.split(/\s+or\s+/i).map((s) => s.trim().toLowerCase());
  return allowed.includes(String(actualCategory || "").trim().toLowerCase());
}

test("Part A: header aliases, 2-digit year dates, and impossible 2-digit dates", () => {
  assert.equal(normalizeHeader("Narration"), "title");
  assert.equal(normalizeHeader("Particulars"), "title");
  assert.equal(normalizeHeader("Transaction Remarks"), "title");
  assert.equal(normalizeHeader("Details"), "title");
  assert.equal(normalizeHeader("Txn Date"), "date");
  assert.equal(normalizeHeader("Value Date"), "date");
  assert.equal(normalizeHeader("Withdrawal Amt."), "debit");
  assert.equal(normalizeHeader("Deposit Amt."), "credit");
  assert.equal(normalizeHeader("Dr/Cr"), "drcr");
  assert.equal(normalizeHeader("Closing Balance"), "balance");
  assert.equal(normalizeHeader("Chq./Ref.No."), "reference");

  // 2-digit year dates
  assert.equal(normalizeDate("01/10/26"), "2026-10-01");
  assert.equal(normalizeDate("15-10-26"), "2026-10-15");
  assert.equal(normalizeDate("29/02/28"), "2028-02-29");
  // Impossible 2-digit dates must return null (no rollover)
  assert.equal(normalizeDate("29/02/26"), null);
  assert.equal(normalizeDate("31/04/26"), null);
  assert.equal(normalizeDate("30-02-26"), null);
});

test("Part A: narration cleanup derives clean title, merchant, and rawDescription", () => {
  const swiggy = cleanNarration("UPI-SWIGGY-swiggy@ybl-2810554412-UPI");
  assert.equal(swiggy.merchant, "Swiggy");
  assert.equal(swiggy.title, "Swiggy");
  assert.equal(swiggy.rawDescription, "UPI-SWIGGY-swiggy@ybl-2810554412-UPI");

  const bb = cleanNarration("POS 4012XXXXXX1234 BIGBASKET BANGALORE");
  assert.equal(bb.merchant, "BigBasket");
  assert.equal(bb.title, "BigBasket");

  const emi = cleanNarration("ACH D- HDFC HOME LOAN EMI-0012345");
  assert.equal(emi.title, "HDFC Home Loan EMI");

  const atm = cleanNarration("ATM WDL-HDFC BANK ATM KANPUR");
  assert.equal(atm.title, "ATM Withdrawal");
});

test("Part A: 11_hdfc_style_statement.csv parses 25 valid rows, 0 invalid, 3 income, 22 outflows, and debt type", () => {
  const csv = fs.readFileSync(path.join(BANK_STYLE_DIR, "11_hdfc_style_statement.csv"), "utf8");
  const result = parseAndValidateCsv(csv);

  assert.equal(result.totalRows, 25);
  assert.equal(result.validTransactions.length, 25);
  assert.equal(result.invalidRows.length, 0);
  assert.equal(result.detectedFormat, "debit-credit-columns");
  assert.equal(result.columnMapping.date, "Date");
  assert.equal(result.columnMapping.title, "Narration");
  assert.equal(result.columnMapping.debit, "Withdrawal Amt.");
  assert.equal(result.columnMapping.credit, "Deposit Amt.");

  const incomeRows = result.validTransactions.filter((t) => t.type === "income");
  const outflowRows = result.validTransactions.filter((t) => t.type !== "income");
  const debtRows = result.validTransactions.filter((t) => t.type === "debt");

  assert.equal(incomeRows.length, 3);
  assert.equal(outflowRows.length, 22);
  assert.equal(debtRows.length, 1);
  assert.equal(debtRows[0].title, "HDFC Home Loan EMI");
  assert.equal(incomeRows.reduce((sum, t) => sum + t.amount, 0), 97412);
  assert.ok(result.validTransactions[0].rawDescription);
});

test("Part A: 12_signed_amount_statement.csv parses 15 valid rows, 0 invalid, 2 income, 13 outflows, and debt type", () => {
  const csv = fs.readFileSync(path.join(BANK_STYLE_DIR, "12_signed_amount_statement.csv"), "utf8");
  const result = parseAndValidateCsv(csv);

  assert.equal(result.totalRows, 15);
  assert.equal(result.validTransactions.length, 15);
  assert.equal(result.invalidRows.length, 0);
  assert.equal(result.detectedFormat, "signed-amount");
  assert.equal(result.columnMapping.date, "Date");
  assert.equal(result.columnMapping.title, "Narration");
  assert.equal(result.columnMapping.amount, "Amount");

  const incomeRows = result.validTransactions.filter((t) => t.type === "income");
  const outflowRows = result.validTransactions.filter((t) => t.type !== "income");
  const debtRows = result.validTransactions.filter((t) => t.type === "debt");

  assert.equal(incomeRows.length, 2);
  assert.equal(outflowRows.length, 13);
  assert.equal(debtRows.length, 1);
  assert.equal(debtRows[0].title, "Bajaj Finserv Personal Loan EMI");
  assert.ok(result.validTransactions.every((t) => t.amount > 0));
});

test("Part A: debit/credit validation, Dr/Cr indicator, Value Date ignored when Date exists, and negative amounts stay invalid when Type exists", () => {
  // Both filled or both empty in debit/credit columns -> invalid
  const dcCsv = `Date,Narration,Withdrawal Amt.,Deposit Amt.,Balance
01/10/26,Both Filled,100,200,5000
02/10/26,Both Empty,,,5000
03/10/26,Valid Debit,500,,4500`;
  const dcRes = parseAndValidateCsv(dcCsv);
  assert.equal(dcRes.validTransactions.length, 1);
  assert.equal(dcRes.invalidRows.length, 2);
  assert.ok(dcRes.invalidRows[0].reasons.some((r) => /both debit and credit/i.test(r)));
  assert.ok(dcRes.invalidRows[1].reasons.some((r) => /missing debit or credit/i.test(r)));

  // Dr/Cr indicator alongside single amount + Value Date ignored when Date exists
  const drcrCsv = `Date,Value Date,Narration,Amount,Dr/Cr,Chq/Ref No,Balance
01/10/26,05/10/26,SWIGGY ORDER,450,DR,REF123,9550
02/10/26,06/10/26,SALARY CREDIT,50000,CR,REF124,59550
03/10/26,07/10/26,BAD IND,100,XX,REF125,59450`;
  const drcrRes = parseAndValidateCsv(drcrCsv);
  assert.equal(drcrRes.detectedFormat, "dr-cr-indicator");
  assert.equal(drcrRes.validTransactions.length, 2);
  assert.equal(drcrRes.validTransactions[0].date, "2026-10-01");
  assert.equal(drcrRes.validTransactions[0].type, "expense");
  assert.equal(drcrRes.validTransactions[1].type, "income");
  assert.equal(drcrRes.invalidRows.length, 1);

  // When Type column exists, negative amount must still be rejected
  const typedCsv = `Date,Title,Amount,Type,Category
2026-10-01,Negative Typed,-500,expense,Food`;
  const typedRes = parseAndValidateCsv(typedCsv);
  assert.equal(typedRes.detectedFormat, "template");
  assert.equal(typedRes.validTransactions.length, 0);
  assert.equal(typedRes.invalidRows.length, 1);
});

test("Part B: Categorization achieves >= 90% via rules alone on expected_bank_style.json and degrades gracefully when ML is unreachable", async () => {
  const expectedJson = JSON.parse(
    fs.readFileSync(path.join(BANK_STYLE_DIR, "expected_bank_style.json"), "utf8")
  );
  const offlineMlUrl = "http://127.0.0.1:59996";

  for (const filename of ["11_hdfc_style_statement.csv", "12_signed_amount_statement.csv"]) {
    const csv = fs.readFileSync(path.join(BANK_STYLE_DIR, filename), "utf8");
    const parsed = parseAndValidateCsv(csv);
    const categorized = await categorizeTransactions(parsed.validTransactions, {
      mlServiceUrl: offlineMlUrl,
    });

    const expectedEntries = Object.entries(expectedJson[filename].categories);
    assert.equal(categorized.length, expectedEntries.length);

    let ruleMatches = 0;
    for (let i = 0; i < categorized.length; i++) {
      const tx = categorized[i];
      const [, expectedSpec] = expectedEntries[i];
      assert.ok(
        matchExpectedCategory(tx.category, expectedSpec),
        `${filename} row ${i + 1} (${tx.title}): got '${tx.category}' (source=${tx.categorySource}), expected '${expectedSpec}'`
      );
      if (tx.categorySource === "rule") {
        ruleMatches++;
      }
    }

    const rulePct = ruleMatches / categorized.length;
    assert.ok(
      rulePct >= 0.9,
      `${filename}: expected >= 90% matched via rules alone, got ${(rulePct * 100).toFixed(1)}%`
    );
  }

  // Explicit CSV category must never be overridden (unless empty/Uncategorized/Other)
  const explicitRes = await categorizeTransactions(
    [
      { title: "Swiggy", merchant: "Swiggy", type: "expense", category: "Entertainment", date: "2026-10-01", amount: 500 },
      { title: "Swiggy", merchant: "Swiggy", type: "expense", category: "Other", date: "2026-10-02", amount: 400 },
    ],
    { mlServiceUrl: offlineMlUrl }
  );
  assert.equal(explicitRes[0].category, "Entertainment");
  assert.equal(explicitRes[0].categorySource, "csv");
  assert.equal(explicitRes[1].category, "Food");
  assert.equal(explicitRes[1].categorySource, "rule");
});

test("Part B: ML fallback assigns categorySource='ml' when confidence >= 0.60 and 'Uncategorized' when < 0.60", async () => {
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    assert.ok(String(url).endsWith("/categorize/predict"));
    return {
      ok: true,
      json: async () => ({
        success: true,
        predictions: [
          { category: "Food", confidence: 0.84 },
          { category: "Housing", confidence: 0.41 },
        ],
      }),
    };
  };

  try {
    const res = await categorizeTransactions(
      [
        { title: "Local Tiffin Corner", merchant: "Local Tiffin", type: "expense", category: "Uncategorized", date: "2026-10-01", amount: 120 },
        { title: "Friend Split Transfer", merchant: "", type: "expense", category: "", date: "2026-10-02", amount: 500 },
      ],
      { mlServiceUrl: "http://mock-ml.local" }
    );

    assert.equal(res[0].category, "Food");
    assert.equal(res[0].categorySource, "ml");
    assert.equal(res[0].categoryConfidence, 0.84);

    assert.equal(res[1].category, "Uncategorized");
    assert.equal(res[1].categorySource, "default");
    assert.equal(res[1].categoryConfidence, 0.41);
  } finally {
    global.fetch = originalFetch;
  }
});

test("Part B: User rule learning, apply-to-similar, preview/commit, and derived cache invalidation (DB integration)", async () => {
  const mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  try {
    const reg = await request(app).post("/api/auth/register").send({
      name: "Bank CSV User",
      email: "bankcsv@finsight.test",
      password: "Password123!",
    });
    assert.equal(reg.status, 201);
    const token = reg.body.token;
    const userId = reg.body.user.id;

    // 1. Preview 11_hdfc_style_statement.csv via API
    const csv11Path = path.join(BANK_STYLE_DIR, "11_hdfc_style_statement.csv");
    const preview1 = await request(app)
      .post("/api/upload/preview")
      .set("Authorization", `Bearer ${token}`)
      .attach("file", csv11Path);

    assert.equal(preview1.status, 200);
    assert.equal(preview1.body.detectedFormat, "debit-credit-columns");
    assert.equal(preview1.body.columnMapping.debit, "Withdrawal Amt.");
    assert.equal(preview1.body.summary.validCount, 25);
    assert.equal(preview1.body.summary.invalidCount, 0);

    const swiggyPreview = preview1.body.validTransactions.find((t) => t.merchant === "Swiggy");
    assert.ok(swiggyPreview);
    assert.equal(swiggyPreview.category, "Food");
    assert.equal(swiggyPreview.categorySource, "rule");
    assert.ok(swiggyPreview.rawDescription.includes("UPI-SWIGGY"));

    // Seed a stale ModelResult cache to confirm commit invalidates it
    await ModelResult.create({
      userId,
      type: "risk_classification",
      output: { predicted_class: "Medium", has_transactions: false },
      modelVersion: "risk-v1.0",
    });

    // 2. Commit transactions
    const commit1 = await request(app)
      .post("/api/upload/commit")
      .set("Authorization", `Bearer ${token}`)
      .send({ transactions: preview1.body.validTransactions });

    assert.equal(commit1.status, 200);
    assert.equal(commit1.body.insertedCount, 25);
    assert.equal(
      await ModelResult.countDocuments({ userId, type: "risk_classification" }),
      0
    );

    // Also add another Swiggy transaction so we can test applyToSimilar
    const extraSwiggy = await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "Swiggy Instamart",
        merchant: "Swiggy",
        amount: 320,
        type: "expense",
        category: "Food",
        date: "2026-10-26",
      });
    assert.equal(extraSwiggy.status, 201);

    const swiggyTx = await Transaction.findOne({
      userId,
      merchant: "Swiggy",
      date: "2026-10-03",
    });
    assert.ok(swiggyTx);

    // 3. User changes Swiggy transaction to custom category "Late Night Dining" with applyToSimilar: true
    const updateRes = await request(app)
      .put(`/api/transactions/${swiggyTx._id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: swiggyTx.title,
        merchant: swiggyTx.merchant,
        amount: swiggyTx.amount,
        type: swiggyTx.type,
        category: "Late Night Dining",
        date: swiggyTx.date,
        applyToSimilar: true,
      });

    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.category, "Late Night Dining");
    assert.equal(updateRes.body.data.categorySource, "user_rule");
    assert.equal(updateRes.body.updatedSimilarCount, 1);

    const updatedExtra = await Transaction.findById(extraSwiggy.body.data._id);
    assert.equal(updatedExtra.category, "Late Night Dining");

    const savedRule = await UserCategoryRule.findOne({
      userId,
      merchantKey: normalizeMerchantKey("Swiggy"),
    });
    assert.ok(savedRule);
    assert.equal(savedRule.category, "Late Night Dining");

    // 4. Next import of a Swiggy row (12_signed_amount_statement.csv) uses the learned user rule!
    const csv12Path = path.join(BANK_STYLE_DIR, "12_signed_amount_statement.csv");
    const preview2 = await request(app)
      .post("/api/upload/preview")
      .set("Authorization", `Bearer ${token}`)
      .attach("file", csv12Path);

    assert.equal(preview2.status, 200);
    assert.equal(preview2.body.detectedFormat, "signed-amount");
    const nextSwiggy = preview2.body.validTransactions.find((t) => t.merchant === "Swiggy");
    assert.ok(nextSwiggy);
    assert.equal(nextSwiggy.category, "Late Night Dining");
    assert.equal(nextSwiggy.categorySource, "user_rule");
  } finally {
    await mongoose.disconnect();
    await mongoServer.stop();
  }
});
