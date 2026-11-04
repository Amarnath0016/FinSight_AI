function FinancialHealthCard({ result }) {
  if (!result) return null;

  const scoreValue = result.score ?? result.totalScore ?? null;
  const hasScore = scoreValue !== null && !isNaN(scoreValue);

  const scoreAngle = hasScore ? `${scoreValue * 3.6}deg` : "0deg";

  const componentsList = result.components || result.breakdown || [];
  const improvementTips = result.improvementTips || [];
  const insightsList = result.insights || [];

  return (
    <section
      className="panel health-panel"
      aria-labelledby="financial-health-heading"
    >
      <div className="panel-heading">
        <div>
          <p className="eyebrow">
            FINANCIAL HEALTH ENGINE · {result.formulaVersion ? `V${result.formulaVersion}` : "V2.0"}
          </p>
          <h3 id="financial-health-heading">
            Financial Health Score
          </h3>
          <p className="muted">
            Multi-factor weighted evaluation (Savings, Debt, Emergency Buffer, Volatility & Balance).
          </p>
        </div>

        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <span className="health-label">{result.label || "Assessing..."}</span>
        </div>
      </div>

      <div className="health-overview">
        <div
          className={`health-score-ring ${
            hasScore ? "" : "health-score-unavailable"
          }`}
          style={{ "--score-angle": scoreAngle }}
          role={hasScore ? "img" : undefined}
          aria-label={
            hasScore
              ? `Financial health score: ${scoreValue} out of 100`
              : undefined
          }
        >
          <div className="health-score-inner">
            <strong>{hasScore ? scoreValue : "—"}</strong>
            <span>out of 100</span>
          </div>
        </div>

        <div className="health-summary">
          <h4>
            {hasScore ? "Assessment Summary" : "More data is needed"}
          </h4>

          <p className="muted" style={{ lineHeight: "1.6" }}>
            {result.explanation ||
              (hasScore
                ? "This score evaluates your savings cushion, debt burden, expenditure volatility, and monthly budget balance."
                : "Record valid income and expense transactions to calculate your comprehensive financial health score.")}
          </p>

          <p className="health-data-note">
            Based on {result.transactionCount || 0} recorded transaction
            {result.transactionCount === 1 ? "" : "s"}.
          </p>
        </div>
      </div>

      {hasScore && componentsList.length > 0 && (
        <div className="health-breakdown">
          <h4>Score Breakdown by Pillar</h4>

          {componentsList.map((item) => {
            const name = item.name || item.label;
            const points = item.score ?? item.points ?? 0;
            const maxPoints = item.maxScore ?? item.maxPoints ?? 100;
            const percent = maxPoints > 0 ? (points / maxPoints) * 100 : 0;

            return (
              <div className="health-factor" key={item.key || name}>
                <div className="health-factor-heading">
                  <span>
                    <strong>{name}</strong>
                    {item.weight ? ` (Weight: ${item.weight}%)` : ""}
                  </span>
                  <strong>
                    {points} / {maxPoints} pts
                  </strong>
                </div>

                <div
                  className="health-progress-track"
                  role="progressbar"
                  aria-label={name}
                  aria-valuemin={0}
                  aria-valuemax={maxPoints}
                  aria-valuenow={points}
                >
                  <div
                    className="health-progress-fill"
                    style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
                  />
                </div>

                <p className="muted" style={{ fontSize: "0.85rem", marginTop: "4px" }}>
                  <strong>Value:</strong> {item.value} — {item.explanation || item.insight}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* How to Improve Tips */}
      {improvementTips.length > 0 && (
        <div className="health-insights" style={{ marginTop: "24px" }}>
          <h4>Actionable Recommendations — How to Improve</h4>

          {improvementTips.map((tip, idx) => (
            <article
              className={`health-insight ${tip.priority === "high" ? "warning" : "info"}`}
              key={`${tip.title}-${idx}`}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                <strong>{tip.title}</strong>
                <span
                  style={{
                    fontSize: "0.75rem",
                    padding: "2px 8px",
                    borderRadius: "4px",
                    textTransform: "uppercase",
                    fontWeight: "600",
                    background: tip.priority === "high" ? "rgba(239, 68, 68, 0.2)" : "rgba(59, 130, 246, 0.2)",
                    color: tip.priority === "high" ? "#ef4444" : "#3b82f6",
                  }}
                >
                  {tip.priority} Priority
                </span>
              </div>
              <p style={{ margin: 0, fontSize: "0.9rem" }}>{tip.advice || tip.message}</p>
            </article>
          ))}
        </div>
      )}

      {/* Legacy/Fallback insights if no improvement tips */}
      {improvementTips.length === 0 && insightsList.length > 0 && (
        <div className="health-insights">
          <h4>Financial Insights</h4>

          {insightsList.map((insight, index) => (
            <article
              className={`health-insight ${insight.type}`}
              key={`${insight.title}-${index}`}
            >
              <strong>{insight.title}</strong>
              <p>{insight.message}</p>
            </article>
          ))}
        </div>
      )}

      <p className="health-disclaimer">
        Educational estimate only. This proprietary score models recorded income, expenses,
        volatility, and debt obligations using objective benchmarks. It does not constitute licensed
        financial advice.
      </p>
    </section>
  );
}

export default FinancialHealthCard;
