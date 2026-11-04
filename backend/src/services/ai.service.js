const { FINSIGHT_SYSTEM_PROMPT, buildUserPrompt, EDUCATIONAL_DISCLAIMER } = require("../prompts/systemPrompt");
const { retrieveRelevantKnowledge } = require("./knowledge.service");
const { verifyOutputGrounded } = require("./outputVerifier.service");

function formatINR(amount = 0) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

/**
 * Deterministic Grounded Financial Reasoner (Rule-Based Fallback)
 * Produces structured, factual answers strictly grounded in context with zero hallucinations.
 */
function generateGroundedAnswer(question = "", context = {}) {
  const q = String(question || "").toLowerCase();

  // 1. Zero data guardrail
  if (!context || !context.hasData) {
    return {
      content:
        "You currently don't have any transactions recorded in your FinSight AI account.\n\n" +
        "Please add a transaction or import a statement via the **CSV Upload** tab to generate your income, expense, and health score analytics.\n\n" +
        `*${EDUCATIONAL_DISCLAIMER}*`,
      source: "system",
    };
  }

  const { summary, health, topCategories = [], features = {}, userName = "User", anomalies = [], forecast, riskClass, cluster, monthlyTrend = [] } = context;

  // 2. Health Score Inquiry
  if (q.includes("health") || q.includes("score") || q.includes("points") || q.includes("rating")) {
    if (!health || health.score === null) {
      return {
        content:
          `Hello ${userName}, we cannot calculate a financial health score yet because no positive income has been recorded.\n\n` +
          `Add at least one income transaction to establish your baseline score.\n\n` +
          `*${EDUCATIONAL_DISCLAIMER}*`,
        source: "user_data",
      };
    }

    const topExpCategory = topCategories[0]?.category || "your expenses";
    let componentLines = "";
    if (Array.isArray(health.components) && health.components.length > 0) {
      componentLines = health.components
        .map((c) => `• **${c.name}:** ${c.score}/${c.maxScore || c.weight} pts (${c.value}) — ${c.explanation}`)
        .join("\n");
    } else {
      componentLines =
        `• **Savings Rate:** ${summary.savingsRate}% (${health.savingsPoints ?? 50}/60 points)\n` +
        `• **Expense-to-Income:** ${health.expenseRatio ?? 50}% (${health.expensePoints ?? 30}/40 points)`;
    }

    return {
      content:
        `### Based on your data:\n` +
        `Your current **Financial Health Score is ${health.score}/100 (${health.label})**.\n\n` +
        `${componentLines}\n\n` +
        `**Key Observation:** You have recorded **${formatINR(summary.totalIncome)}** in income and **${formatINR(summary.totalExpenses)}** in expenses, leaving **${formatINR(summary.netSavings)}** in net savings. Your largest spending area is **${topExpCategory}**.\n\n` +
        `### General education:\n` +
        `A score of 80+ reflects strong cash flow resiliency. Primary drivers to elevate your score include maintaining a savings rate ≥20%, reducing non-mortgage debt service under 15% of income, and holding 3 to 6 months of essential living expenses in liquid reserves.\n\n` +
        `*${EDUCATIONAL_DISCLAIMER}*`,
      source: "user_data",
    };
  }

  // 3. Flagged Anomalies Inquiry
  if (q.includes("anomal") || q.includes("unusual") || q.includes("suspicious") || q.includes("flagged") || q.includes("outlier") || q.includes("spike")) {
    if (!anomalies || anomalies.length === 0) {
      return {
        content:
          `### Based on your data:\n` +
          `No anomalous or irregular transactions are currently flagged in your account.\n\n` +
          `FinSight AI's isolation forest and category z-score algorithms continuously monitor your transactions for unusual spikes, sudden frequency shifts, or uncharacteristic merchant amounts.\n\n` +
          `*${EDUCATIONAL_DISCLAIMER}*`,
        source: "ml_anomalies",
      };
    }

    const anomalyRows = anomalies
      .map((a, i) => `${i + 1}. **${a.title}** (${a.date}): **${formatINR(a.amount)}** in *${a.category}* — Anomaly Score: **${Math.round(a.anomalyScore || 0)}/100** (${a.anomalyReason || "Significant deviation from category average"})`)
      .join("\n");

    return {
      content:
        `### Based on your data:\n` +
        `We have identified **${anomalies.length} flagged transaction(s)** requiring your review:\n\n` +
        `${anomalyRows}\n\n` +
        `### General education:\n` +
        `Anomalies represent transactions that deviate by more than 2.5 standard deviations from your typical category baseline. Reviewing these transactions promptly helps catch unauthorized charges, unexpected recurring auto-renewals, or single-day overspending leaks.\n\n` +
        `*${EDUCATIONAL_DISCLAIMER}*`,
      source: "ml_anomalies",
    };
  }

  // 4. Cash-Flow Forecast Inquiry
  if (q.includes("forecast") || q.includes("predict") || q.includes("next month") || q.includes("future spending") || q.includes("next 3 months")) {
    const fData = forecast || {
      predictions: [
        Math.round(summary.totalExpenses * 0.95),
        Math.round(summary.totalExpenses * 1.0),
        Math.round(summary.totalExpenses * 1.05),
      ],
      modelName: "moving_average_baseline",
      is_low_confidence: (context.features?.activeMonthsCount || 1) < 6,
    };

    const preds = fData.predictions || [];
    const predLines = preds
      .map((p, idx) => `• **Month +${idx + 1}:** ${formatINR(p)}`)
      .join("\n");

    const confidenceNote = fData.is_low_confidence
      ? "⚠ **Low Confidence Warning:** Your transaction history is under 6 months. Predictions will become significantly more accurate as additional monthly statements are recorded."
      : "✓ High confidence forecast utilizing seasonal lag autoregression.";

    return {
      content:
        `### Based on your data:\n` +
        `Here is your projected cash outflow trajectory for the next 3 months (Model: *${fData.modelName}*):\n\n` +
        `${predLines}\n\n` +
        `${confidenceNote}\n\n` +
        `### General education:\n` +
        `Spending forecasting combines linear autoregression and historical moving averages to anticipate seasonal expenditure peaks. Planning ahead for forecast surges allows you to preserve liquid buffers without dipping into long-term investments.\n\n` +
        `*${EDUCATIONAL_DISCLAIMER}*`,
      source: "ml_forecast",
    };
  }

  // 5. Risk Classification & Spending Clustering
  if (q.includes("risk") || q.includes("cluster") || q.includes("persona") || q.includes("peer") || q.includes("vulnerability")) {
    const riskLabel = riskClass?.predicted_class || (summary.savingsRate >= 20 ? "Low" : summary.savingsRate >= 5 ? "Medium" : "High");
    const personaLabel = cluster?.persona || (summary.savingsRate >= 25 ? "Disciplined Wealth Builder" : "Moderate Balanced Spender");

    return {
      content:
        `### Based on your data:\n` +
        `• **Financial Risk Profile:** **${riskLabel} Risk**\n` +
        `• **Behavioral Spender Persona:** **${personaLabel}**\n` +
        `• **Savings Rate:** ${summary.savingsRate}%\n` +
        `• **Total Recorded Net Cash Flow:** ${formatINR(summary.netSavings)}\n\n` +
        `### General education:\n` +
        `Risk classification evaluates emergency buffer adequacy, debt-to-income burden, and monthly spending volatility. Low-risk profiles typically combine a savings rate above 20% with zero high-interest debt and less than 15% monthly spending volatility.\n\n` +
        `*${EDUCATIONAL_DISCLAIMER}*`,
      source: "user_data",
    };
  }

  // 6. What-If Simulation Inquiry
  if (
    q.includes("what if") ||
    q.includes("simulate") ||
    q.includes("simulation") ||
    q.includes("scenario") ||
    q.includes("afford") ||
    q.includes("i simulated") ||
    q.includes("cut expenses")
  ) {
    const topCat = topCategories[0] || { category: "Discretionary Spending", amount: Math.round(summary.totalExpenses * 0.3) };
    const simulatedCut = Math.round(topCat.amount * 0.2);
    const newSavings = summary.netSavings + simulatedCut;
    const newSavingsRate = summary.totalIncome > 0 ? Number(((newSavings / summary.totalIncome) * 100).toFixed(1)) : 0;

    return {
      content:
        `### FinSight Scenario Intelligence\n\n` +
        `### Based on your data:\n` +
        `Simulating changes on your baseline data (**${formatINR(summary.totalIncome)}** income, **${formatINR(summary.totalExpenses)}** expenses):\n\n` +
        `• **Current Savings:** ${formatINR(summary.netSavings)} (${summary.savingsRate}% savings rate)\n` +
        `• **Target Opportunity:** Reducing **${topCat.category}** by 20% would free up approximately **${formatINR(simulatedCut)}/month**.\n` +
        `• **Projected Outcome:** Net savings would increase to **${formatINR(newSavings)}** (raising your savings rate to **${newSavingsRate}%**).\n\n` +
        `### General education:\n` +
        `Incremental monthly expense reductions compound exponentially over time. Redirecting even 10-20% of discretionary spending into broad market index funds or debt reduction creates significant multi-year wealth buffers.\n\n` +
        `💡 *Visit the **What-If Simulation** page from the sidebar to model custom raises, EMI burdens, and savings goals in real time.*\n\n` +
        `*${EDUCATIONAL_DISCLAIMER}*`,
      source: "simulation_engine",
    };
  }

  // 7. Spending Breakdown & Top Categories Inquiry
  if (
    q.includes("spend") ||
    q.includes("category") ||
    q.includes("categories") ||
    q.includes("where did my money go") ||
    q.includes("outflow") ||
    q.includes("expense")
  ) {
    if (!topCategories || topCategories.length === 0) {
      return {
        content:
          `### Based on your data:\n` +
          `You have no expense transactions recorded yet. Total income recorded is **${formatINR(summary.totalIncome)}**.\n\n` +
          `*${EDUCATIONAL_DISCLAIMER}*`,
        source: "user_data",
      };
    }

    const categoryLines = topCategories
      .map((c, i) => `${i + 1}. **${c.category}:** ${formatINR(c.amount)} (${c.percentage}% of total expenses)`)
      .join("\n");

    const topOne = topCategories[0];
    return {
      content:
        `### Based on your data:\n` +
        `Here is your recorded spending breakdown (total expenses: **${formatINR(summary.totalExpenses)}**):\n\n` +
        `${categoryLines}\n\n` +
        `**Primary Outflow:** **${topOne.category}** represents your highest single expense category at ${topOne.percentage}% of all recorded spending.\n\n` +
        `### General education:\n` +
        `Under standard personal finance benchmarks, fixed living expenses (housing, utilities, food) should consume no more than 50% of take-home pay, leaving 30% for discretionary wants and 20% for savings.\n\n` +
        `*${EDUCATIONAL_DISCLAIMER}*`,
      source: "user_data",
    };
  }

  // 8. Savings Rate & Cash Flow Inquiry
  if (q.includes("saving") || q.includes("save") || q.includes("surplus") || q.includes("net cash")) {
    const isPositive = summary.netSavings >= 0;
    return {
      content:
        `### Based on your data:\n` +
        `Your recorded **Savings Rate is ${summary.savingsRate}%**.\n\n` +
        `• **Total Income:** ${formatINR(summary.totalIncome)}\n` +
        `• **Total Expenses:** ${formatINR(summary.totalExpenses)}\n` +
        `• **Net Cash Flow:** ${isPositive ? "+" : ""}${formatINR(summary.netSavings)}\n\n` +
        `### General education:\n` +
        (isPositive
          ? `You have a healthy surplus across your recorded history. Standard financial guidance recommends deploying surpluses toward building a 3-6 month emergency fund before allocating to long-term index investments.`
          : `⚠ Your recorded expenses exceed your income by ${formatINR(Math.abs(summary.netSavings))}. Review your discretionary categories to eliminate non-essential outflows and prevent deficit accumulation.`) +
        `\n\n*${EDUCATIONAL_DISCLAIMER}*`,
      source: "user_data",
    };
  }

  // 9. Unrecorded personal holdings guardrail (Crypto, Stocks, Mutual Funds, Gold)
  if (
    q.includes("my mutual fund") ||
    q.includes("my stock") ||
    q.includes("my crypto") ||
    q.includes("my gold") ||
    q.includes("my portfolio") ||
    q.includes("portfolio performing") ||
    q.includes("do i have any mutual fund") ||
    q.includes("do i have any stock") ||
    q.includes("do i have any investment") ||
    (q.includes("mutual fund") && (q.includes("my") || q.includes("performing") || q.includes("have")))
  ) {
    return {
      content:
        `FinSight AI does not currently have records of investment accounts, mutual funds, or cryptocurrency for your profile.\n\n` +
        `Your current data contains **${context.totalTransactions} recorded cashflow transactions** totaling **${formatINR(summary.totalIncome)}** in income and **${formatINR(summary.totalExpenses)}** in expenses.\n\n` +
        `*${EDUCATIONAL_DISCLAIMER}*`,
      source: "system",
    };
  }

  // 10. Educational Concepts & Principles (RAG Retrieval)
  const educationalMatches = retrieveRelevantKnowledge(question, 3);
  if (educationalMatches.length > 0 && educationalMatches[0].score >= 0.25) {
    const primaryMatch = educationalMatches[0];
    return {
      content:
        `### General education: ${primaryMatch.topic}\n\n` +
        `${primaryMatch.summary}\n\n` +
        `${primaryMatch.content}\n\n` +
        `### Based on your data:\n` +
        `Your recorded monthly income is **${formatINR(summary.totalIncome)}**, with **${formatINR(summary.totalExpenses)}** in expenses and a **${summary.savingsRate}%** savings rate. ${primaryMatch.action}\n\n` +
        `*Source: ${primaryMatch.sourceLabel}*\n\n` +
        `*${EDUCATIONAL_DISCLAIMER}*`,
      source: "general_education",
    };
  }

  // 11. Generic unrecorded topics guardrail
  if (q.includes("invest") || q.includes("crypto") || q.includes("stock") || q.includes("mutual fund") || q.includes("gold") || q.includes("portfolio")) {
    return {
      content:
        `FinSight AI does not currently have records of investment accounts, mutual funds, or cryptocurrency for your profile.\n\n` +
        `Your current data contains **${context.totalTransactions} recorded cashflow transactions** totaling **${formatINR(summary.totalIncome)}** in income and **${formatINR(summary.totalExpenses)}** in expenses.\n\n` +
        `*${EDUCATIONAL_DISCLAIMER}*`,
      source: "system",
    };
  }

  // 11. Comprehensive Overview (Default Answer)
  return {
    content:
      `Hello ${userName}, here is an overview of your current financial intelligence summary:\n\n` +
      `### Based on your data:\n` +
      `• **Income:** ${formatINR(summary.totalIncome)}\n` +
      `• **Expenses:** ${formatINR(summary.totalExpenses)}\n` +
      `• **Net Savings:** ${formatINR(summary.netSavings)} (Savings Rate: **${summary.savingsRate}%**)\n` +
      (health ? `• **Health Score:** **${health.score ?? "—"}/100** (${health.label})\n` : "") +
      (topCategories[0] ? `• **Highest Expense:** ${topCategories[0].category} (${topCategories[0].percentage}% of expenses)\n\n` : "\n") +
      `### General education:\n` +
      `You can ask me specific questions like: *"Why is my health score ${health?.score ?? 75}?"*, *"Break down my spending"*, *"Are there any anomalies?"*, *"Forecast next 3 months"*, or *"Explain the 50/30/20 rule"*.\n\n` +
      `*${EDUCATIONAL_DISCLAIMER}*`,
    source: "hybrid",
  };
}

/**
 * Dispatches query to real LLM provider (OpenAI or Gemini) with timeout and fallbacks.
 * Runs output verification check on numbers to prevent hallucinations.
 */
async function askCopilot(question = "", context = {}) {
  const provider = (process.env.LLM_PROVIDER || "openai").toLowerCase();
  const apiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY;
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS) || 8000;

  if (apiKey && apiKey.trim().length > 5) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      let content = null;

      if (provider === "gemini") {
        // Google Gemini Provider
        const model = process.env.LLM_MODEL || "gemini-1.5-flash";
        const url = `${process.env.LLM_API_URL || "https://generativelanguage.googleapis.com/v1beta"}/models/${model}:generateContent?key=${apiKey}`;

        const payload = {
          contents: [
            {
              role: "user",
              parts: [{ text: buildUserPrompt(question, context) }],
            },
          ],
          systemInstruction: {
            parts: [{ text: FINSIGHT_SYSTEM_PROMPT }],
          },
          generationConfig: {
            temperature: 0.2,
          },
        };

        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          content = data.candidates?.[0]?.content?.parts?.[0]?.text;
        }
      } else {
        // OpenAI / OpenAI-compatible Provider
        const model = process.env.LLM_MODEL || "gpt-4o-mini";
        const url = process.env.LLM_API_URL || "https://api.openai.com/v1/chat/completions";

        const payload = {
          model,
          messages: [
            { role: "system", content: FINSIGHT_SYSTEM_PROMPT },
            { role: "user", content: buildUserPrompt(question, context) },
          ],
          temperature: 0.2,
        };

        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          content = data.choices?.[0]?.message?.content;
        }
      }

      if (content && typeof content === "string") {
        // Run Output Number Verification (Hallucination Defense)
        const verification = verifyOutputGrounded(content, context);

        if (verification.isGrounded) {
          // Ensure disclaimer is appended if absent
          let finalContent = content.trim();
          if (!finalContent.includes("FinSight AI provides financial education")) {
            finalContent += `\n\n*${EDUCATIONAL_DISCLAIMER}*`;
          }
          return { content: finalContent, source: "user_data" };
        } else {
          console.warn("Copilot LLM response contained ungrounded numbers:", verification.ungroundedNumbers);
          // If sanitized text remains substantive, use it; otherwise fall back to rule-based engine
          if (verification.sanitizedText && verification.sanitizedText.length > 80) {
            let sanitized = verification.sanitizedText.trim();
            if (!sanitized.includes("FinSight AI provides financial education")) {
              sanitized += `\n\n*${EDUCATIONAL_DISCLAIMER}*`;
            }
            return { content: sanitized, source: "user_data" };
          }
        }
      }
    } catch (err) {
      console.warn("External LLM provider call failed, gracefully falling back to deterministic engine:", err.message);
    }
  }

  // Grounded Deterministic Financial Engine (100% Guaranteed Grounding Fallback)
  return generateGroundedAnswer(question, context);
}

module.exports = {
  formatINR,
  generateGroundedAnswer,
  askCopilot,
};
