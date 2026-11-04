import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from "recharts";

function formatDefaultCurrency(val) {
  if (val == null) return "-";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val);
}

function BarChartCard({
  title,
  subtitle,
  data = [],
  xKey = "name",
  bars = [{ key: "amount", name: "Amount", fill: "#10b981", radius: [6, 6, 0, 0] }],
  layout = "horizontal",
  yFormatter = (v) => `₹${(v / 1000).toFixed(0)}k`,
  tooltipFormatter = formatDefaultCurrency,
  height = 320,
  action = null,
  colorCells = false,
  palette = ["#10b981", "#38bdf8", "#8b5cf6", "#f59e0b", "#ec4899", "#14b8a6"],
  emptyMessage = "No bar chart data available",
}) {
  const isVertical = layout === "vertical";

  return (
    <div className="card chart-card" style={{ padding: "20px", borderRadius: "14px", background: "var(--bg-card, #101a2a)", border: "1px solid var(--border-card, #253246)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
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
        <div style={{ width: "100%", height: `${height}px` }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              layout={layout}
              margin={{ top: 10, right: 20, left: isVertical ? 40 : 10, bottom: 10 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#253246" opacity={0.6} />
              {isVertical ? (
                <>
                  <XAxis type="number" stroke="#94a3b8" fontSize={12} tickLine={false} tickFormatter={yFormatter} />
                  <YAxis type="category" dataKey={xKey} stroke="#94a3b8" fontSize={12} tickLine={false} width={80} />
                </>
              ) : (
                <>
                  <XAxis dataKey={xKey} stroke="#94a3b8" fontSize={12} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} tickFormatter={yFormatter} domain={["auto", "auto"]} />
                </>
              )}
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
              {bars.length > 1 && <Legend wrapperStyle={{ paddingTop: "8px", fontSize: "12px" }} />}
              {bars.map((b) => (
                <Bar
                  key={b.key}
                  dataKey={b.key}
                  name={b.name || b.key}
                  fill={b.fill || "#10b981"}
                  radius={b.radius || (isVertical ? [0, 6, 6, 0] : [6, 6, 0, 0])}
                >
                  {colorCells &&
                    data.map((_, idx) => (
                      <Cell key={`cell-${idx}`} fill={palette[idx % palette.length]} />
                    ))}
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export default BarChartCard;
