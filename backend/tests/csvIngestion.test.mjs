import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeHeader,
  normalizeDate,
  parseAndValidateCsv,
} from "../src/services/csv.service.js";

test("normalizeHeader maps various synonyms to standard keys", () => {
  assert.equal(normalizeHeader("Transaction Date"), "date");
  assert.equal(normalizeHeader("Date"), "date");
  assert.equal(normalizeHeader("Description"), "title");
  assert.equal(normalizeHeader("Title"), "title");
  assert.equal(normalizeHeader("Merchant"), "merchant");
  assert.equal(normalizeHeader("Vendor"), "merchant");
  assert.equal(normalizeHeader("Payee"), "merchant");
  assert.equal(normalizeHeader("Amount"), "amount");
  assert.equal(normalizeHeader("Cost"), "amount");
  assert.equal(normalizeHeader("Transaction Type"), "type");
  assert.equal(normalizeHeader("Category"), "category");
});

test("normalizeDate standardizes various date formats to ISO YYYY-MM-DD", () => {
  assert.equal(normalizeDate("2026-10-15"), "2026-10-15");
  assert.equal(normalizeDate("2026-10-05"), "2026-10-05");
  assert.equal(normalizeDate("15/10/2026"), "2026-10-15");
  assert.equal(normalizeDate("05/10/2026"), "2026-10-05");
  assert.equal(normalizeDate("15-10-2026"), "2026-10-15");
  assert.equal(normalizeDate("05-10-2026"), "2026-10-05");
  assert.equal(normalizeDate("5-Oct-2026"), "2026-10-05");
  assert.equal(normalizeDate("05 Oct 2026"), "2026-10-05");
  assert.equal(normalizeDate("2028-02-29"), "2028-02-29");
  assert.equal(normalizeDate("32/13/2026"), null);
  assert.equal(normalizeDate("invalid"), null);
  assert.equal(normalizeDate(""), null);
});

test("normalizeDate rejects impossible calendar dates without rolling over", () => {
  assert.equal(normalizeDate("2026-02-30"), null);
  assert.equal(normalizeDate("2026-02-29"), null); // 2026 is not a leap year
  assert.equal(normalizeDate("2026-04-31"), null);
  assert.equal(normalizeDate("31/04/2026"), null);
  assert.equal(normalizeDate("00/10/2026"), null);
  assert.equal(normalizeDate("30-02-2026"), null);
  assert.equal(normalizeDate("30-Feb-2026"), null);
});

test("parseAndValidateCsv rejects impossible Feb 30 date with expected message", () => {
  const csv = `Date,Title,Amount,Type,Category
2026-02-30,Impossible Feb 30,1000,expense,Utilities`;
  const result = parseAndValidateCsv(csv);
  assert.equal(result.validTransactions.length, 0);
  assert.equal(result.invalidRows.length, 1);
  assert.ok(
    result.invalidRows[0].reasons.includes(
      "Invalid or unparseable date format: '2026-02-30'. Expected YYYY-MM-DD or DD/MM/YYYY"
    )
  );
});

test("parseAndValidateCsv parses a valid CSV correctly", () => {
  const csv = `Date,Description,Amount,Type,Category
2026-10-01,Monthly Salary,60000,income,Salary
2026-10-02,Groceries,3500.50,expense,Food
2026-10-05,Electricity Bill,1800,expense,Utilities`;

  const result = parseAndValidateCsv(csv);

  assert.equal(result.totalRows, 3);
  assert.equal(result.validTransactions.length, 3);
  assert.equal(result.invalidRows.length, 0);
  assert.equal(result.duplicateCount, 0);

  assert.deepEqual(result.validTransactions[0], {
    title: "Monthly Salary",
    merchant: "",
    amount: 60000,
    type: "income",
    category: "Salary",
    date: "2026-10-01",
  });
});

test("parseAndValidateCsv handles debt type and optional merchant column", () => {
  const csv = `Date,Title,Merchant,Amount,Type,Category
2026-10-10,Car Loan EMI,HDFC Bank,12500,debt,Loans
2026-10-12,Personal Loan EMI,SBI,7500,emi,Finance`;

  const result = parseAndValidateCsv(csv);
  assert.equal(result.totalRows, 2);
  assert.equal(result.validTransactions.length, 2);
  assert.equal(result.validTransactions[0].type, "debt");
  assert.equal(result.validTransactions[0].merchant, "HDFC Bank");
  assert.equal(result.validTransactions[1].type, "debt");
  assert.equal(result.validTransactions[1].merchant, "SBI");
});

test("parseAndValidateCsv detects invalid rows, missing fields, and duplicates", () => {
  const mixedCsv = `Date,Title,Amount,Type,Category
2026-10-01,Valid Salary,50000,income,Salary
2026-10-02,,2500,expense,Shopping
2026-10-03,Invalid Amount,-500,expense,Food
32/13/2026,Bad Date,1000,expense,Utilities
2026-10-05,Weekend Outing,3000,expense,Fun
2026-10-05,Weekend Outing,3000,expense,Fun`;

  const result = parseAndValidateCsv(mixedCsv);

  assert.equal(result.totalRows, 6);
  assert.equal(result.validTransactions.length, 2); // Valid Salary, first Weekend Outing
  assert.equal(result.invalidRows.length, 4); // Missing title, negative amount, bad date, duplicate
  assert.equal(result.duplicateCount, 1);

  // Verify specific error reasons
  assert.ok(
    result.invalidRows.some((r) =>
      r.reasons.some((msg) => msg.includes("Missing or empty transaction title"))
    )
  );
  assert.ok(
    result.invalidRows.some((r) =>
      r.reasons.some((msg) => msg.includes("positive finite number"))
    )
  );
  assert.ok(
    result.invalidRows.some((r) =>
      r.reasons.some((msg) => msg.includes("Invalid or unparseable date"))
    )
  );
  assert.ok(
    result.invalidRows.some((r) =>
      r.reasons.some((msg) => msg.includes("Duplicate transaction detected"))
    )
  );
});

test("parseAndValidateCsv handles empty CSV content safely", () => {
  const emptyResult = parseAndValidateCsv("");
  assert.equal(emptyResult.totalRows, 0);
  assert.equal(emptyResult.validTransactions.length, 0);
  assert.equal(emptyResult.invalidRows.length, 0);
});
