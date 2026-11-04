import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

function formatDefaultCurrency(val) {
  if (val == null) return "-";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
}

function LineChartCard({
  title,
  subtitle,
  data = [],
  xKey = "month",
  lines = [
    { key: "expense", name: "Expenses", stroke: "#ef4444" },
    { key: "income", name: "Income", stroke: "#10b981" },
  ],
  yFormatter = (v) => `₹${(v / 1000).toFixed(0)}k`,
  tooltipFormatter = formatDefaultCurrency,
  height = 320,
  badge = null,
  action = null,
  emptyMessage = "No historical line chart data available",
}) {
  return (
    <div className="card chart-card" style={{ padding: "20px", borderRadius: "14px", background: "var(--bg-card, #101a2a)", border: "1px solid var(--border-card, #253246)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "700", color: "var(--text-primary, #e8edf6)" }}>
              {title}
            </h3>
            {badge && (
              <span style={{ fontSize: "0.75rem", padding: "2px 8px", borderRadius: "6px", background: "rgba(16, 185, 129, 0.15)", color: "#10b981", fontWeight: "600" }}>
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p style={{ margin: "4px 0 0 0", fontSize: "0.85rem", color: "var(--text-secondary, #95a3b8)" }}>
              {subtitle}
            </p>
          )}
        </div>
        {action && <div>{action}</div>}
      </div>

      {!data || data.length === 0 ? (
        <div style={{ height: `${height}px`, display: "grid", placeItems: "center", color: "var(--text-muted, #8190a5)", fontSize: "0.9rem" }}>
          {emptyMessage}
        </div>
      ) : (
        <div style={{ width: "100%", height: `${height}px` }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#253246" opacity={0.6} />
              <XAxis dataKey={xKey} stroke="#94a3b8" fontSize={12} tickLine={false} />
              <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} tickFormatter={yFormatter} domain={["auto", "auto"]} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0f172a",
                  borderColor: "#334155",
                  borderRadius: "8px",
                  color: "#f8fafc",
                  fontSize: "12px",
                }}
                formatter={(val, name) => [tooltipFormatter(val), name]}
              />
              <Legend wrapperStyle={{ paddingTop: "8px", fontSize: "12px" }} />
              {lines.map((l) => (
                <Line
                  key={l.key}
                  type="monotone"
                  dataKey={l.key}
                  name={l.name || l.key}
                  stroke={l.stroke || "#38bdf8"}
                  strokeWidth={l.strokeWidth || 2.5}
                  strokeDasharray={l.strokeDasharray}
                  dot={l.dot !== undefined ? l.dot : { r: 3 }}
                  activeDot={{ r: 6 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export default LineChartCard;
