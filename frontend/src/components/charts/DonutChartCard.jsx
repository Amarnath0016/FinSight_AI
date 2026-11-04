import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";

const DEFAULT_COLORS = [
  "#10b981", // Emerald
  "#38bdf8", // Sky blue
  "#8b5cf6", // Violet
  "#f59e0b", // Amber
  "#ec4899", // Pink
  "#06b6d4", // Cyan
  "#f43f5e", // Rose
  "#64748b", // Slate
];

function formatDefaultCurrency(val) {
  if (val == null) return "-";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
}

function DonutChartCard({
  title,
  subtitle,
  data = [],
  nameKey = "name",
  valueKey = "value",
  colors = DEFAULT_COLORS,
  innerRadius = 60,
  outerRadius = 90,
  centerValue = null,
  centerLabel = null,
  height = 300,
  action = null,
  tooltipFormatter = formatDefaultCurrency,
  emptyMessage = "No distribution data available",
}) {
  return (
    <div className="card chart-card" style={{ padding: "20px", borderRadius: "14px", background: "var(--bg-card, #101a2a)", border: "1px solid var(--border-card, #253246)", position: "relative" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px", flexWrap: "wrap", gap: "10px" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: "700", color: "var(--text-primary, #e8edf6)" }}>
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

      {!data || data.length === 0 ? (
        <div style={{ height: `${height}px`, display: "grid", placeItems: "center", color: "var(--text-muted, #8190a5)", fontSize: "0.9rem" }}>
          {emptyMessage}
        </div>
      ) : (
        <div style={{ width: "100%", height: `${height}px`, position: "relative" }}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                nameKey={nameKey}
                dataKey={valueKey}
                cx="50%"
                cy="50%"
                innerRadius={innerRadius}
                outerRadius={outerRadius}
                paddingAngle={3}
              >
                {data.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={colors[index % colors.length]} stroke="rgba(0,0,0,0.2)" />
                ))}
              </Pie>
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
              <Legend wrapperStyle={{ paddingTop: "10px", fontSize: "12px" }} />
            </PieChart>
          </ResponsiveContainer>

          {/* Central Label / Value Overlay */}
          {(centerValue || centerLabel) && (
            <div
              style={{
                position: "absolute",
                top: "44%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                textAlign: "center",
                pointerEvents: "none",
              }}
            >
              {centerValue && (
                <div style={{ fontSize: "1.25rem", fontWeight: "800", color: "var(--text-primary, #e8edf6)", lineHeight: 1.1 }}>
                  {centerValue}
                </div>
              )}
              {centerLabel && (
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted, #8190a5)", marginTop: "4px" }}>
                  {centerLabel}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default DonutChartCard;
