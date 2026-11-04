function getScoreRating(score) {
  if (score >= 80) return { label: "Excellent", color: "#10b981", bg: "rgba(16, 185, 129, 0.15)" };
  if (score >= 65) return { label: "Good", color: "#34d399", bg: "rgba(52, 211, 153, 0.15)" };
  if (score >= 50) return { label: "Fair", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.15)" };
  if (score >= 35) return { label: "Needs Work", color: "#f97316", bg: "rgba(249, 115, 22, 0.15)" };
  return { label: "Critical", color: "#ef4444", bg: "rgba(239, 68, 68, 0.15)" };
}

function ScoreGauge({
  score = 0,
  maxScore = 100,
  title = "Financial Health Score",
  subtitle = "Dynamic multi-factor health index",
  components = [],
  action = null,
}) {
  const safeScore = Math.min(maxScore, Math.max(0, Math.round(Number(score) || 0)));
  const rating = getScoreRating(safeScore);
  const percentage = (safeScore / maxScore) * 100;

  // SVG Gauge calculations (semi-circle radius = 70, cx = 100, cy = 95)
  const radius = 70;
  const circumference = Math.PI * radius; // Semi-circle circumference
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div
      className="card score-gauge-card"
      style={{
        padding: "24px",
        borderRadius: "14px",
        background: "var(--bg-card, #101a2a)",
        border: "1px solid var(--border-card, #253246)",
        display: "flex",
        flexDirection: "column",
        gap: "16px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "700", color: "var(--text-primary, #e8edf6)" }}>
            {title}
          </h3>
          {subtitle && (
            <p style={{ margin: "4px 0 0 0", fontSize: "0.85rem", color: "var(--text-secondary, #95a3b8)" }}>
              {subtitle}
            </p>
          )}
        </div>
        {action && <div>{action}</div>}
      </div>

      {/* Radial Semi-Circle SVG */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
        <svg width="220" height="130" viewBox="0 0 200 120" style={{ overflow: "visible" }}>
          {/* Background Track Arc */}
          <path
            d="M 25 105 A 75 75 0 0 1 175 105"
            fill="none"
            stroke="#1f2e46"
            strokeWidth="14"
            strokeLinecap="round"
          />

          {/* Gradients */}
          <defs>
            <linearGradient id="scoreGaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
          </defs>

          {/* Animated Value Arc */}
          <path
            d="M 25 105 A 75 75 0 0 1 175 105"
            fill="none"
            stroke={rating.color}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            style={{ transition: "stroke-dashoffset 0.8s ease-out, stroke 0.4s ease" }}
          />
        </svg>

        {/* Center Score Readout */}
        <div style={{ position: "absolute", bottom: "4px", textAlign: "center" }}>
          <div style={{ fontSize: "2.4rem", fontWeight: "800", color: "var(--text-primary, #e8edf6)", lineHeight: 1 }}>
            {safeScore}
            <span style={{ fontSize: "1.1rem", fontWeight: "500", color: "var(--text-muted, #8190a5)" }}>/{maxScore}</span>
          </div>
          <span
            style={{
              display: "inline-block",
              marginTop: "6px",
              padding: "3px 12px",
              borderRadius: "12px",
              fontSize: "0.8rem",
              fontWeight: "600",
              background: rating.bg,
              color: rating.color,
            }}
          >
            {rating.label}
          </span>
        </div>
      </div>

      {/* Component breakdown progress bars */}
      {components && components.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "8px", borderTop: "1px solid var(--border-subtle, #1f2e46)", paddingTop: "16px" }}>
          <div style={{ fontSize: "0.82rem", fontWeight: "600", color: "var(--text-secondary, #95a3b8)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
            Component Drivers
          </div>
          {components.map((c, i) => {
            const compPercent = c.maxScore > 0 ? (c.score / c.maxScore) * 100 : c.score || 0;
            return (
              <div key={i} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                  <span style={{ color: "var(--text-primary, #e8edf6)" }}>{c.name}</span>
                  <span style={{ color: "var(--text-secondary, #95a3b8)", fontWeight: "600" }}>
                    {c.score}{c.maxScore ? `/${c.maxScore}` : ""}{c.weight ? ` · ${Math.round(c.weight * 100)}%` : ""}
                  </span>
                </div>
                <div style={{ width: "100%", height: "6px", background: "var(--bg-surface, #0e1727)", borderRadius: "3px", overflow: "hidden" }}>
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(0, compPercent))}%`,
                      height: "100%",
                      borderRadius: "3px",
                      background: compPercent >= 75 ? "#10b981" : compPercent >= 50 ? "#f59e0b" : "#ef4444",
                      transition: "width 0.6s ease",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ScoreGauge;
