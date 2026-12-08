import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseAndValidateCsv } from "../src/services/csv.service.js";
import { computeFinancialFeatures } from "../src/services/featureEngineering.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEST_SUITE_DIR = path.join(__dirname, "../../sample-data/test-suite");

const EXPECTED_CSV_COUNTS = [
  { file: "01_clean_baseline.csv", totalRows: 42, valid: 42, invalid: 0, duplicate: 0 },
  { file: "02_high_saver_8months.csv", totalRows: 112, valid: 112, invalid: 0, duplicate: 0 },
  { file: "03_debt_stressed.csv", totalRows: 51, valid: 51, invalid: 0, duplicate: 0 },
  { file: "04_anomalies_spikes.csv", totalRows: 45, valid: 45, invalid: 0, duplicate: 0 },
  { file: "05_subscriptions_price_creep.csv", totalRows: 68, valid: 68, invalid: 0, duplicate: 0 },
  { file: "06_invalid_rows_mixed.csv", totalRows: 13, valid: 6, invalid: 7, duplicate: 0 },
  { file: "07_duplicates.csv", totalRows: 9, valid: 5, invalid: 4, duplicate: 4 },
  { file: "08_header_and_format_variants.csv", totalRows: 8, valid: 8, invalid: 0, duplicate: 0 },
  { file: "09_small_dataset_under30.csv", totalRows: 14, valid: 14, invalid: 0, duplicate: 0 },
  { file: "10_volatile_overspender.csv", totalRows: 56, valid: 56, invalid: 0, duplicate: 0 },
];

for (const expected of EXPECTED_CSV_COUNTS) {
  test(`CSV test suite: ${expected.file} matches expected valid/invalid/duplicate counts`, () => {
    const csvContent = fs.readFileSync(path.join(TEST_SUITE_DIR, expected.file), "utf8");
    const result = parseAndValidateCsv(csvContent);

    assert.equal(result.totalRows, expected.totalRows);
    assert.equal(result.validTransactions.length, expected.valid);
    assert.equal(result.invalidRows.length, expected.invalid);
    assert.equal(result.duplicateCount, expected.duplicate);
  });
}

test("CSV test suite: 06_invalid_rows_mixed.csv rejects rows 5-11 including Feb 30 and keeps row 4", () => {
  const csvContent = fs.readFileSync(
    path.join(TEST_SUITE_DIR, "06_invalid_rows_mixed.csv"),
    "utf8"
  );
  const result = parseAndValidateCsv(csvContent);

  assert.deepEqual(
    result.invalidRows.map((r) => r.rowNumber),
    [5, 6, 7, 8, 9, 10, 11]
  );

  // Row 4 (empty title, merchant Swiggy) stays valid by design
  assert.ok(result.validTransactions.some((t) => t.title === "Swiggy" && t.amount === 450));

  // Row 9 (2026-02-30) is rejected and does not create a phantom 2026-03 month
  const row9 = result.invalidRows.find((r) => r.rowNumber === 9);
  assert.ok(row9);
  assert.ok(
    row9.reasons.includes(
      "Invalid or unparseable date format: '2026-02-30'. Expected YYYY-MM-DD or DD/MM/YYYY"
    )
  );

  const months = new Set(result.validTransactions.map((t) => t.date.slice(0, 7)));
  assert.deepEqual([...months], ["2026-10"]);

  // Features should reflect single valid month (0 CV, not phantom-month 89.8% CV)
  const features = computeFinancialFeatures(result.validTransactions);
  assert.equal(features.activeMonthsCount, 1);
  assert.equal(features.expenseVolatility, 0);
});
