/**
 * Lightweight zero-dependency PDF 1.4 generator for FinSight AI monthly & all-months reports.
 * Uses standard Type1 Helvetica/Helvetica-Bold fonts with exact byte-offset xref table.
 */

const MONTH_LONG_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatMonthLabelUtc(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return String(ym || "");
  const [y, m] = ym.split("-").map(Number);
  return `${MONTH_LONG_NAMES[m - 1] || ym} ${y}`;
}

function escapePdfText(text) {
  return String(text ?? "")
    .replace(/₹/g, "INR ")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function formatInr(amount) {
  const num = Number(amount) || 0;
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  return `${sign}INR ${abs.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function truncateCell(text, maxLen) {
  const s = String(text || "").trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, Math.max(0, maxLen - 3))}...`;
}

function wrapText(text, maxChars = 88) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildPdfBufferFromLines(styledLines = []) {
  const pageWidth = 612;
  const pageHeight = 792;
  const leftMargin = 44;
  const topY = 746;
  const bottomY = 52;

  const pagesContent = [];
  let currentOps = [];
  let y = topY;

  const pushPage = () => {
    pagesContent.push(currentOps.join("\n"));
    currentOps = [];
    y = topY;
  };

  for (const item of styledLines) {
    const font = item.bold ? "/F2" : item.mono ? "/F3" : "/F1";
    const size = item.size || 10;
    const lineHeight = item.lineHeight || Math.round(size * 1.45);
    const color = item.color || "0.10 0.14 0.22";

    if (item.spacer) {
      y -= item.spacer;
      if (y < bottomY) pushPage();
      continue;
    }

    if (item.rule) {
      if (y - 10 < bottomY) pushPage();
      currentOps.push(
        `0.75 0.80 0.86 RG 0.75 w ${leftMargin} ${y} m ${pageWidth - leftMargin} ${y} l S`
      );
      y -= 12;
      continue;
    }

    if (item.rawLine) {
      if (y - lineHeight < bottomY) {
        pushPage();
        if (item.repeatHeader) {
          currentOps.push(
            `BT /F3 8.5 Tf 0.20 0.25 0.35 rg 1 0 0 1 ${leftMargin} ${y} Tm (${escapePdfText(item.repeatHeader)}) Tj ET`
          );
          y -= 13;
        }
      }
      currentOps.push(
        `BT ${font} ${size} Tf ${color} rg 1 0 0 1 ${leftMargin} ${y} Tm (${escapePdfText(item.rawLine)}) Tj ET`
      );
      y -= lineHeight;
      continue;
    }

    const wrapped = wrapText(item.text || "", item.maxChars || (size >= 13 ? 72 : 90));
    for (const line of wrapped) {
      if (y - lineHeight < bottomY) {
        pushPage();
      }
      currentOps.push(
        `BT ${font} ${size} Tf ${color} rg 1 0 0 1 ${leftMargin} ${y} Tm (${escapePdfText(line)}) Tj ET`
      );
      y -= lineHeight;
    }
  }

  if (currentOps.length > 0 || pagesContent.length === 0) {
    pagesContent.push(currentOps.join("\n"));
  }

  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold, 5: Courier
  const objects = [];
  const pageObjectIds = [];

  objects.push(""); // 1: Catalog
  objects.push(""); // 2: Pages
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"); // 3
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"); // 4
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>"); // 5

  for (let i = 0; i < pagesContent.length; i++) {
    const contentStream = pagesContent[i];
    const contentLen = Buffer.byteLength(contentStream, "latin1");
    const pageObjId = 6 + i * 2;
    const contentObjId = pageObjId + 1;
    pageObjectIds.push(pageObjId);

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentObjId} 0 R >>`
    );
    objects.push(
      `<< /Length ${contentLen} >>\nstream\n${contentStream}\nendstream`
    );
  }

  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjectIds.length} >>`;

  const chunks = [];
  let offset = 0;
  const offsets = [0];

  const header = "%PDF-1.4\n";
  chunks.push(Buffer.from(header, "latin1"));
  offset += Buffer.byteLength(header, "latin1");

  for (let i = 0; i < objects.length; i++) {
    offsets.push(offset);
    const body = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    const buf = Buffer.from(body, "latin1");
    chunks.push(buf);
    offset += buf.length;
  }

  const xrefOffset = offset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i <= objects.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  const trailer =
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  chunks.push(Buffer.from(xrefLines.join("") + trailer, "latin1"));
  return Buffer.concat(chunks);
}

function generateMonthlyReportPdf({
  month,
  isAllMonths = false,
  periodLabel = "",
  user = {},
  features = {},
  healthScore = {},
  topCategories = [],
  largestExpenses = [],
  anomalies = [],
  subscriptions = [],
  transactions = [],
  transactionCount = 0,
}) {
  const displayPeriod =
    periodLabel ||
    (isAllMonths ? "All Months (Combined)" : `${formatMonthLabelUtc(month)} (${month})`);

  const savingsRateDisplay =
    Number(features.totalIncome) > 0
      ? `${(((Number(features.netSavings) || 0) / Number(features.totalIncome)) * 100).toFixed(2)}%`
      : "N/A";

  const lines = [
    {
      text: isAllMonths
        ? "FinSight AI - All Months Financial Report"
        : `FinSight AI - Monthly Financial Report (${month})`,
      bold: true,
      size: 16,
      color: "0.05 0.35 0.28",
    },
    {
      text: `Account: ${user.name || "User"}${user.email ? ` (${user.email})` : ""} | Period: ${displayPeriod} | Transactions: ${transactionCount} | Generated: ${new Date().toISOString().slice(0, 10)}`,
      size: 9,
      color: "0.35 0.42 0.52",
    },
    { rule: true },

    // 1. Income, Expense, Debt & Savings Summary
    { text: "1. Cash-Flow & Savings Summary", bold: true, size: 12 },
    { spacer: 2 },
    { text: `  Total Income:     ${formatInr(features.totalIncome)}`, size: 10 },
    { text: `  Total Expenses:   ${formatInr(features.totalExpense)}`, size: 10 },
    { text: `  Debt Payments:    ${formatInr(features.totalDebt)}`, size: 10 },
    { text: `  Net Savings:      ${formatInr(features.netSavings)}`, bold: true, size: 10 },
    { text: `  Savings Rate:     ${savingsRateDisplay}`, size: 10 },
    { spacer: 6 },
    { rule: true },

    // 2. Financial Health Score & Pillar Breakdown
    { text: "2. Financial Health Score & Pillar Breakdown", bold: true, size: 12 },
    { spacer: 2 },
    {
      text: `Overall Score: ${healthScore.totalScore ?? "N/A"} / 100 (${healthScore.label || "N/A"})`,
      bold: true,
      size: 11,
      color: "0.06 0.40 0.30",
    },
    { text: healthScore.explanation || "", size: 9, color: "0.25 0.30 0.38" },
    { spacer: 4 },
  ];

  const components = Array.isArray(healthScore.components) ? healthScore.components : [];
  for (const comp of components) {
    lines.push({
      text: `  - ${comp.name}: ${comp.score} / ${comp.maxScore} pts (Value: ${comp.value})`,
      size: 10,
    });
  }

  lines.push({ spacer: 6 }, { rule: true });

  // 3. Top 5 Expense Categories (Expenses Only)
  lines.push({ text: "3. Top 5 Expense Categories (Expenses Only)", bold: true, size: 12 }, { spacer: 2 });
  if (topCategories.length === 0) {
    lines.push({ text: "  No expense categories recorded for this period.", size: 10 });
  } else {
    topCategories.slice(0, 5).forEach((cat, idx) => {
      lines.push({
        text: `  ${idx + 1}. ${cat.category}: ${formatInr(cat.amount)} (${cat.percentage}% of expenses)`,
        size: 10,
      });
    });
  }
  if (Number(features.totalDebt) > 0) {
    lines.push({
      text: `  Debt payments (separate from expense categories): ${formatInr(features.totalDebt)}`,
      size: 9,
      color: "0.35 0.42 0.52",
    });
  }

  lines.push({ spacer: 6 }, { rule: true });

  // 4. 5 Largest Expenses
  lines.push({ text: "4. Top 5 Largest Expenses", bold: true, size: 12 }, { spacer: 2 });
  if (largestExpenses.length === 0) {
    lines.push({ text: "  No expenses recorded for this period.", size: 10 });
  } else {
    largestExpenses.slice(0, 5).forEach((tx, idx) => {
      lines.push({
        text: `  ${idx + 1}. ${tx.date} | ${tx.title} (${tx.category}) - ${formatInr(tx.amount)}`,
        size: 10,
      });
    });
  }

  lines.push({ spacer: 6 }, { rule: true });

  // 5. Detected Spending Anomalies within Period
  lines.push({ text: "5. Detected Spending Anomalies (Selected Period)", bold: true, size: 12 }, { spacer: 2 });
  if (anomalies.length === 0) {
    lines.push({ text: `  No spending anomalies detected for ${displayPeriod}.`, size: 10 });
  } else {
    anomalies.slice(0, 12).forEach((a) => {
      const scoreStr = a.anomalyScore ? ` | Score: ${a.anomalyScore}` : "";
      const reasonStr = a.anomalyReason ? ` - ${a.anomalyReason}` : "";
      lines.push({
        text: `  - ${a.date} | ${a.title} | ${formatInr(a.amount)}${scoreStr}${reasonStr}`,
        size: 9,
      });
    });
  }

  lines.push({ spacer: 6 }, { rule: true });

  // 6. Recurring Subscriptions (All-Time History)
  lines.push({ text: "6. Recurring Subscriptions (All-Time History)", bold: true, size: 12 }, { spacer: 2 });
  if (subscriptions.length === 0) {
    lines.push({ text: "  No recurring subscriptions detected across recorded history.", size: 10 });
  } else {
    subscriptions.slice(0, 12).forEach((sub) => {
      const name = sub.name || sub.merchant || sub.title || "Subscription";
      const amt = formatInr(sub.monthlyAmount ?? sub.estimatedMonthlyAmount ?? sub.latestAmount ?? 0);
      const freq = sub.frequency || "Monthly";
      const creep = sub.priceChange?.hasChanged || sub.hasPriceCreep ? " [Price change detected]" : "";
      lines.push({
        text: `  - ${name} (${freq}): ${amt}/mo${creep}`,
        size: 10,
      });
    });
  }

  lines.push({ spacer: 6 }, { rule: true });

  // 7. Month-by-Month Breakdown (for month=all) OR Full Transactions Table (for specific month)
  if (isAllMonths) {
    const monthlyRows = Array.isArray(features.monthlyBreakdown) ? features.monthlyBreakdown : [];
    lines.push({ text: "7. Month-by-Month Summary", bold: true, size: 12 }, { spacer: 2 });
    if (monthlyRows.length === 0) {
      lines.push({ text: "  No monthly breakdown available.", size: 10 });
    } else {
      const headerRow =
        "Month     | Income          | Expenses        | Debt            | Net Savings";
      const divider = "-".repeat(headerRow.length);
      lines.push({ rawLine: headerRow, mono: true, size: 8.5, bold: false });
      lines.push({ rawLine: divider, mono: true, size: 8.5 });
      for (const m of monthlyRows) {
        const line = [
          String(m.month).padEnd(9),
          formatInr(m.income).padStart(15),
          formatInr(m.expense).padStart(15),
          formatInr(m.debt).padStart(15),
          formatInr(m.net).padStart(15),
        ].join(" | ");
        lines.push({ rawLine: line, mono: true, size: 8.5, repeatHeader: headerRow });
      }
    }
    lines.push(
      { spacer: 4 },
      {
        text: "Note: Per-transaction listing is omitted in the All Months summary. Select a specific month to download the full transaction table.",
        size: 8.5,
        color: "0.40 0.46 0.54",
      }
    );
  } else {
    lines.push(
      { text: `7. Transactions in ${displayPeriod} (${transactions.length})`, bold: true, size: 12 },
      { spacer: 2 }
    );
    const txHeader =
      "Date       | Title                       | Category        | Type    | Amount";
    const txDivider = "-".repeat(txHeader.length);
    lines.push({ rawLine: txHeader, mono: true, size: 8.5 });
    lines.push({ rawLine: txDivider, mono: true, size: 8.5 });

    for (const tx of transactions) {
      const rowStr = [
        String(tx.date || "").padEnd(10),
        truncateCell(tx.title, 27).padEnd(27),
        truncateCell(tx.category, 15).padEnd(15),
        String(tx.type || "expense").padEnd(7),
        formatInr(tx.amount).padStart(14),
      ].join(" | ");
      lines.push({ rawLine: rowStr, mono: true, size: 8.5, repeatHeader: txHeader });
    }
  }

  lines.push(
    { spacer: 10 },
    {
      text: "Educational tracking summary generated by FinSight AI - not licensed financial advice.",
      size: 8,
      color: "0.45 0.50 0.58",
    }
  );

  return buildPdfBufferFromLines(lines);
}

module.exports = {
  generateMonthlyReportPdf,
  buildPdfBufferFromLines,
  formatMonthLabelUtc,
};
