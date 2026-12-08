/**
 * Lightweight zero-dependency PDF 1.4 generator for FinSight AI monthly reports.
 * Uses standard Type1 Helvetica/Helvetica-Bold fonts with exact byte-offset xref table.
 */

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
  return `INR ${num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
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
  // Page size: Letter 612 x 792 pt
  const pageWidth = 612;
  const pageHeight = 792;
  const leftMargin = 48;
  const topY = 744;
  const bottomY = 54;

  const pagesContent = [];
  let currentOps = [];
  let y = topY;

  const pushPage = () => {
    pagesContent.push(currentOps.join("\n"));
    currentOps = [];
    y = topY;
  };

  for (const item of styledLines) {
    const font = item.bold ? "/F2" : "/F1";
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

  // Construct PDF objects:
  // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold, then pairs of (Page, ContentStream)
  const objects = [];
  const pageObjectIds = [];

  // Placeholder for 1..4
  objects.push(""); // 1: Catalog
  objects.push(""); // 2: Pages
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"); // 3
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"); // 4

  for (let i = 0; i < pagesContent.length; i++) {
    const contentStream = pagesContent[i];
    const contentLen = Buffer.byteLength(contentStream, "latin1");
    const pageObjId = 5 + i * 2;
    const contentObjId = pageObjId + 1;
    pageObjectIds.push(pageObjId);

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`
    );
    objects.push(
      `<< /Length ${contentLen} >>\nstream\n${contentStream}\nendstream`
    );
  }

  objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[1] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjectIds.length} >>`;

  const chunks = [];
  let offset = 0;
  const offsets = [0]; // index 0 is free object 0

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
  user = {},
  features = {},
  healthScore = {},
  topCategories = [],
  anomalies = [],
  subscriptions = [],
  transactionCount = 0,
}) {
  const lines = [
    {
      text: `FinSight AI - Monthly Financial Report (${month})`,
      bold: true,
      size: 16,
      color: "0.05 0.35 0.28",
    },
    {
      text: `Account: ${user.name || "User"}${user.email ? ` (${user.email})` : ""} | Transactions: ${transactionCount} | Generated: ${new Date().toISOString().slice(0, 10)}`,
      size: 9,
      color: "0.35 0.42 0.52",
    },
    { rule: true },

    // 1. Health Score & Pillar Breakdown
    { text: "1. Financial Health Score & Pillar Breakdown", bold: true, size: 12 },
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

  // 2. Income / Expense / Savings Summary
  lines.push(
    { text: "2. Income, Expense & Savings Summary", bold: true, size: 12 },
    { spacer: 2 },
    { text: `  Total Income:     ${formatInr(features.totalIncome)}`, size: 10 },
    { text: `  Total Expenses:   ${formatInr(features.totalExpense)}`, size: 10 },
    { text: `  Debt / EMI Paid:  ${formatInr(features.totalDebt)}`, size: 10 },
    { text: `  Net Savings:      ${formatInr(features.netSavings)}`, bold: true, size: 10 },
    {
      text: `  Savings Rate:     ${((Number(features.savingsRate) || 0) * 100).toFixed(1)}%`,
      size: 10,
    },
    { spacer: 6 },
    { rule: true }
  );

  // 3. Top 5 Categories
  lines.push({ text: "3. Top 5 Spending Categories", bold: true, size: 12 }, { spacer: 2 });
  if (topCategories.length === 0) {
    lines.push({ text: "  No expense or debt categories recorded for this month.", size: 10 });
  } else {
    topCategories.slice(0, 5).forEach((cat, idx) => {
      lines.push({
        text: `  ${idx + 1}. ${cat.category}: ${formatInr(cat.amount)} (${cat.percentage}% of outflow)`,
        size: 10,
      });
    });
  }

  lines.push({ spacer: 6 }, { rule: true });

  // 4. Detected Anomalies
  lines.push({ text: "4. Detected Spending Anomalies", bold: true, size: 12 }, { spacer: 2 });
  if (anomalies.length === 0) {
    lines.push({ text: `  No spending anomalies detected for ${month}.`, size: 10 });
  } else {
    anomalies.slice(0, 10).forEach((a) => {
      const scoreStr = a.anomalyScore ? ` | Score: ${a.anomalyScore}` : "";
      const reasonStr = a.anomalyReason ? ` - ${a.anomalyReason}` : "";
      lines.push({
        text: `  - ${a.date} | ${a.title} | ${formatInr(a.amount)}${scoreStr}${reasonStr}`,
        size: 9,
      });
    });
  }

  lines.push({ spacer: 6 }, { rule: true });

  // 5. Subscriptions
  lines.push({ text: "5. Recurring Subscriptions", bold: true, size: 12 }, { spacer: 2 });
  if (subscriptions.length === 0) {
    lines.push({ text: "  No recurring subscriptions detected across recorded history.", size: 10 });
  } else {
    subscriptions.slice(0, 10).forEach((sub) => {
      const name = sub.merchant || sub.title || "Subscription";
      const amt = formatInr(sub.monthlyAmount ?? sub.estimatedMonthlyAmount ?? sub.latestAmount ?? 0);
      const freq = sub.frequency || "Monthly";
      const creep = sub.hasPriceCreep ? " [Price increase detected]" : "";
      lines.push({
        text: `  - ${name} (${freq}): ${amt}/mo${creep}`,
        size: 10,
      });
    });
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
};
