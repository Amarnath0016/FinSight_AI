const fs = require("fs");
const path = require("path");
const { parseAndValidateCsv } = require("./csv.service");

const DEMO_CSV_CANDIDATES = [
  path.join(__dirname, "../../../sample-data/test-suite/02_high_saver_8months.csv"),
  path.join(__dirname, "../../sample-data/test-suite/02_high_saver_8months.csv"),
];

function shiftMonthStr(srcMonth, targetEndMonth, maxSrcMonth) {
  const [sy, sm] = srcMonth.split("-").map(Number);
  const [my, mm] = maxSrcMonth.split("-").map(Number);
  const [ty, tm] = targetEndMonth.split("-").map(Number);

  const offset = (ty * 12 + (tm - 1)) - (my * 12 + (mm - 1));
  const total = sy * 12 + (sm - 1) + offset;
  const outY = Math.floor(total / 12);
  const outM = (total % 12) + 1;
  return `${String(outY).padStart(4, "0")}-${String(outM).padStart(2, "0")}`;
}

function clampDayToMonth(yearMonth, dayStr) {
  const [y, m] = yearMonth.split("-").map(Number);
  const maxDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const clamped = Math.min(maxDays, Math.max(1, Number(dayStr) || 1));
  return `${yearMonth}-${String(clamped).padStart(2, "0")}`;
}

function generateFallbackSixMonthDemoTransactions(targetEndMonth) {
  const rows = [];
  for (let offset = 5; offset >= 0; offset--) {
    const [ty, tm] = targetEndMonth.split("-").map(Number);
    const total = ty * 12 + (tm - 1) - offset;
    const y = Math.floor(total / 12);
    const m = (total % 12) + 1;
    const ym = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
    const v = (offset % 3) * 180;

    rows.push(
      { date: `${ym}-01`, title: "Salary Credit - Infosys", merchant: "Infosys Ltd", amount: 120000, type: "income", category: "Salary" },
      { date: `${ym}-02`, title: "House Rent", merchant: "Landlord - R Sharma", amount: 18000, type: "expense", category: "Housing" },
      { date: `${ym}-05`, title: "Electricity Bill BSES", merchant: "BSES", amount: 1850 + v, type: "expense", category: "Utilities" },
      { date: `${ym}-06`, title: "Mobile Recharge Jio", merchant: "Jio", amount: 599, type: "expense", category: "Utilities" },
      { date: `${ym}-07`, title: "BigBasket Order", merchant: "BigBasket", amount: 1120 + v, type: "expense", category: "Groceries" },
      { date: `${ym}-09`, title: "Swiggy Order", merchant: "Swiggy", amount: 890 + (v / 2), type: "expense", category: "Food" },
      { date: `${ym}-11`, title: "Zomato Order", merchant: "Zomato", amount: 740, type: "expense", category: "Food" },
      { date: `${ym}-12`, title: "Home Loan EMI", merchant: "HDFC Bank", amount: 12000, type: "debt", category: "Loans" },
      { date: `${ym}-14`, title: "Metro Card Recharge", merchant: "DMRC", amount: 1000, type: "expense", category: "Transportation" },
      { date: `${ym}-16`, title: "Fuel - Indian Oil", merchant: "Indian Oil", amount: 2250, type: "expense", category: "Transportation" },
      { date: `${ym}-19`, title: "Amazon Shopping", merchant: "Amazon", amount: 1350 + v, type: "expense", category: "Shopping" },
      { date: `${ym}-22`, title: "Netflix Subscription", merchant: "Netflix", amount: 649, type: "expense", category: "Entertainment" }
    );
  }
  return rows;
}

function buildDemoTransactions(asOfDate = new Date()) {
  const targetEndMonth = asOfDate.toISOString().slice(0, 7);
  const csvPath = DEMO_CSV_CANDIDATES.find((p) => fs.existsSync(p));

  if (!csvPath) {
    return generateFallbackSixMonthDemoTransactions(targetEndMonth);
  }

  const csvContent = fs.readFileSync(csvPath, "utf8");
  const parsed = parseAndValidateCsv(csvContent);
  const allRows = parsed.validTransactions || [];

  const uniqueMonths = Array.from(
    new Set(allRows.map((tx) => tx.date.slice(0, 7)))
  ).sort();

  const lastSixMonths = uniqueMonths.slice(-6);
  if (lastSixMonths.length === 0) {
    return generateFallbackSixMonthDemoTransactions(targetEndMonth);
  }

  const maxSrcMonth = lastSixMonths[lastSixMonths.length - 1];
  const monthSet = new Set(lastSixMonths);

  return allRows
    .filter((tx) => monthSet.has(tx.date.slice(0, 7)))
    .map((tx) => {
      const srcMonth = tx.date.slice(0, 7);
      const dayPart = tx.date.slice(8, 10);
      const shiftedMonth = shiftMonthStr(srcMonth, targetEndMonth, maxSrcMonth);
      return {
        ...tx,
        date: clampDayToMonth(shiftedMonth, dayPart),
      };
    });
}

module.exports = {
  buildDemoTransactions,
};
