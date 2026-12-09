import LineChartCard from "../charts/LineChartCard";
import { computeHealthScoreTrend } from "../../utils/healthScoreTrend";

function HealthScoreTrendCard({ history = [] }) {
  if (!Array.isArray(history) || history.length === 0) {
    return null;
  }

  if (history.length < 2) {
    return (
      <p
        className="muted"
        style={{ fontSize: "0.85rem", margin: "8px 0 16px" }}
      >
        Health score trend will appear once at least 2 score snapshots are recorded.
      </p>
    );
  }

  const { chartData, summarySentence } = computeHealthScoreTrend(history);

  return (
    <div style={{ marginBottom: "20px" }}>
      <LineChartCard
        title="Health Score Trend"
        subtitle={`${summarySentence} (Based on all your data)`}
        data={chartData}
        xKey="dateLabel"
        lines={[
          {
            key: "score",
            name: "Health Score",
            stroke: "#10b981",
            strokeWidth: 2.5,
          },
        ]}
        yFormatter={(v) => String(v)}
        tooltipFormatter={(v) => `${v} / 100`}
        height={240}
      />
    </div>
  );
}

export default HealthScoreTrendCard;
