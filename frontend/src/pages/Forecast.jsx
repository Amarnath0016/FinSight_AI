import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import Navbar from "../components/layout/Navbar";
import Sidebar from "../components/layout/Sidebar";
import EmptyState from "../components/ui/EmptyState";
import { getSpendingForecast } from "../services/api";
import {
  formatCurrencyINR,
  calculateSpendDelta,
  buildForecastChartSeries,
} from "../utils/forecastUtils";

function Forecast() {
  const [forecastData, setForecastData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadData = async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");

      const res = await getSpendingForecast();
      if (res?.data) {
        setForecastData(res.data);
      } else {
        setForecastData(res);
      }
    } catch (err) {
      setError(err.message || "Failed to load spending and cash-flow forecast.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const res = await getSpendingForecast();
        if (!ignore) {
          setForecastData(res?.data || res || null);
        }
      } catch (err) {
        if (!ignore) {
          setError(err.message || "Failed to load forecast data.");
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }
    init();
    return () => {
      ignore = true;
    };
  }, []);

  const history = useMemo(() => forecastData?.historical_series || [], [forecastData]);
  const predictions = useMemo(() => forecastData?.predictions || [], [forecastData]);
  const metrics = forecastData?.metrics || { mae: 0, rmse: 0, mape: 0 };
  const candidates = forecastData?.candidate_evaluations || {};
  const isLowConfidence = Boolean(forecastData?.is_low_confidence);
  const modelName = forecastData?.model_name || "Ensemble Forecasting Engine";
  const modelVersion = forecastData?.model_version || "forecast-v1.0";
  const warningMsg = forecastData?.warning;

  // Average historical spending
  const avgHistoricalSpend = useMemo(() => {
    if (!history.length) return 0;
    const sum = history.reduce((acc, h) => acc + (Number(h.expense) || 0), 0);
    return Math.round(sum / history.length);
  }, [history]);

  // Combined chart dataset for Recharts
  const chartData = useMemo(
    () => buildForecastChartSeries(history, predictions),
    [history, predictions]
  );

  const nextMonthSpend = predictions.length > 0 ? predictions[0].predicted_expense : 0;
  const nextMonthLower = predictions.length > 0 ? predictions[0].lower_bound : 0;
  const nextMonthUpper = predictions.length > 0 ? predictions[0].upper_bound : 0;

  const spendDeltaPercent = useMemo(
    () => calculateSpendDelta(nextMonthSpend, avgHistoricalSpend),
    [avgHistoricalSpend, nextMonthSpend]
  );

  const hasForecastData = Boolean(
    forecastData &&
      forecastData.hasData !== false &&
      (history.length > 0 || predictions.length > 0)
  );

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="main-panel">
        <Navbar />

        <section className="dashboard-content">
          {/* Header Row */}
          <div className="welcome-row">
            <div>
              <p className="eyebrow">TIME-SERIES INTELLIGENCE · {modelVersion.toUpperCase()}</p>
              <h2>Spending & Cash-Flow Forecast</h2>
              <p className="muted">
                3-month predictive cash-flow forecasting with out-of-sample holdout backtesting and 95% statistical confidence intervals. Based on all your data.
              </p>
            </div>
            <div style={{ display: "flex", gap: "10px", alignSelf: "flex-start" }}>
              {hasForecastData && (
                <button
                  onClick={() => loadData(true)}
                  disabled={refreshing || loading}
                  className="secondary-btn"
                  style={{ cursor: refreshing ? "wait" : "pointer" }}
                >
                  {refreshing ? "Forecasting..." : "↻ Recalculate Forecast"}
                </button>
              )}
              <Link to="/" className="secondary-btn" style={{ textDecoration: "none" }}>
                ← Dashboard
              </Link>
            </div>
          </div>

          {/* Low Confidence Warning Banner */}
          {!loading && hasForecastData && isLowConfidence && (
            <div
              className="warning-banner"
              role="alert"
              style={{
                marginTop: "1.25rem",
                padding: "1rem 1.25rem",
                background: "rgba(245, 158, 11, 0.12)",
                border: "1px solid rgba(245, 158, 11, 0.35)",
                borderRadius: "10px",
                color: "var(--text-primary, #f1f5f9)",
                display: "flex",
                alignItems: "flex-start",
                gap: "12px",
              }}
            >
              <span style={{ fontSize: "1.3rem" }}>⚠️</span>
              <div>
                <strong style={{ color: "#f59e0b", display: "block", marginBottom: "4px" }}>
                  Limited Historical Baseline
                </strong>
                <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--text-secondary, #cbd5e1)" }}>
                  {warningMsg ||
                    `Your account has ${history.length} recorded month(s) of activity (under the recommended 6 months). Forward estimates reflect baseline moving behavior until further transaction data is captured.`}
                </p>
              </div>
            </div>
          )}

          {loading && (
            <div style={{ padding: "48px 0", textAlign: "center", color: "var(--text-secondary, #94a3b8)" }}>
              <p>Aggregating monthly series, performing model backtests, and generating 3-month forecast...</p>
            </div>
          )}

          {error && (
            <div className="auth-error-banner" role="alert" style={{ marginTop: "1.5rem" }}>
              <span>⚠</span> {error}
            </div>
          )}

          {!loading && !error && !hasForecastData && (
            <EmptyState
              icon="📈"
              title="No data yet"
              description="No data yet. Upload a bank statement CSV to generate your 3-month spending and cash-flow forecast."
              actionLabel="Upload CSV"
              actionHref="/upload"
            />
          )}

          {!loading && !error && hasForecastData && (
            <>
              {/* Stat Cards Overview */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                  gap: "1rem",
                  marginTop: "1.5rem",
                }}
              >
                {/* Stat 1: Next Month Projected Spend */}
                <div className="card" style={{ padding: "1.25rem" }}>
                  <span className="muted" style={{ fontSize: "0.85rem", textTransform: "uppercase" }}>
                    Next Month Projected Spend
                  </span>
                  <div style={{ fontSize: "1.85rem", fontWeight: "700", margin: "8px 0", color: "#10b981" }}>
                    {formatCurrencyINR(nextMonthSpend)}
                  </div>
                  <div style={{ fontSize: "0.85rem", color: "var(--text-secondary, #94a3b8)" }}>
                    {spendDeltaPercent >= 0 ? (
                      <span style={{ color: "#f59e0b" }}>↑ {spendDeltaPercent}% vs historical avg</span>
                    ) : (
                      <span style={{ color: "#10b981" }}>↓ {Math.abs(spendDeltaPercent)}% vs historical avg</span>
                    )}
                    <span style={{ display: "block", marginTop: "2px" }}>
                      Range: {formatCurrencyINR(nextMonthLower)} – {formatCurrencyINR(nextMonthUpper)}
                    </span>
                  </div>
                </div>

                {/* Stat 2: Winning Model Algorithm */}
                <div className="card" style={{ padding: "1.25rem" }}>
                  <span className="muted" style={{ fontSize: "0.85rem", textTransform: "uppercase" }}>
                    Optimal Forecasting Model
                  </span>
                  <div style={{ fontSize: "1.3rem", fontWeight: "700", margin: "8px 0", color: "var(--text-primary, #f1f5f9)" }}>
                    {modelName}
                  </div>
                  <span
                    style={{
                      display: "inline-block",
                      padding: "3px 8px",
                      borderRadius: "6px",
                      fontSize: "0.75rem",
                      background: "rgba(16, 185, 129, 0.15)",
                      color: "#10b981",
                      fontWeight: "600",
                    }}
                  >
                    Holdout Backtest Winner
                  </span>
                </div>

                {/* Stat 3: Out-of-sample MAE & MAPE */}
                <div className="card" style={{ padding: "1.25rem" }}>
                  <span className="muted" style={{ fontSize: "0.85rem", textTransform: "uppercase" }}>
                    Backtest Error (MAPE)
                  </span>
                  <div style={{ fontSize: "1.85rem", fontWeight: "700", margin: "8px 0", color: "#38bdf8" }}>
                    {metrics.mape > 0 ? `${metrics.mape.toFixed(1)}%` : "N/A"}
                  </div>
                  <div style={{ fontSize: "0.85rem", color: "var(--text-secondary, #94a3b8)" }}>
                    MAE: {formatCurrencyINR(metrics.mae)} · RMSE: {formatCurrencyINR(metrics.rmse)}
                  </div>
                </div>

                {/* Stat 4: Historical Series Depth */}
                <div className="card" style={{ padding: "1.25rem" }}>
                  <span className="muted" style={{ fontSize: "0.85rem", textTransform: "uppercase" }}>
                    Observations Analyzed
                  </span>
                  <div style={{ fontSize: "1.85rem", fontWeight: "700", margin: "8px 0", color: "var(--text-primary, #f1f5f9)" }}>
                    {history.length} Month{history.length !== 1 ? "s" : ""}
                  </div>
                  <div style={{ fontSize: "0.85rem", color: "var(--text-secondary, #94a3b8)" }}>
                    {history.length >= 12
                      ? "✓ Multi-year dataset (Holt-Winters eligible)"
                      : history.length >= 6
                      ? "✓ Moderate sample size for lag features"
                      : "⚠ Limited dataset"}
                  </div>
                </div>
              </div>

              {/* Main Line & Interval Chart */}
              <div className="card" style={{ marginTop: "1.5rem", padding: "1.5rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                  <div>
                    <h3 style={{ margin: 0 }}>Actual Historical Spending vs. Projected Trajectory</h3>
                    <p className="muted" style={{ margin: "4px 0 0 0", fontSize: "0.88rem" }}>
                      Solid line displays recorded monthly expenses. Dashed line projects the next quarter with 95% confidence interval bounds.
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: "12px", alignItems: "center", fontSize: "0.8rem" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <span style={{ width: "12px", height: "3px", backgroundColor: "#10b981", display: "inline-block" }} />
                      Actual Spend
                    </span>
                    <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <span style={{ width: "12px", height: "3px", backgroundColor: "#8b5cf6", borderTop: "2px dashed #8b5cf6", display: "inline-block" }} />
                      Forecasted Spend
                    </span>
                    <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <span style={{ width: "12px", height: "8px", backgroundColor: "rgba(139, 92, 246, 0.2)", display: "inline-block" }} />
                      95% Confidence Band
                    </span>
                  </div>
                </div>

                <div style={{ width: "100%", height: "380px" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} />
                      <XAxis dataKey="month" stroke="#94a3b8" />
                      <YAxis
                        stroke="#94a3b8"
                        tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
                        domain={["auto", "auto"]}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0f172a",
                          borderColor: "#334155",
                          borderRadius: "8px",
                          color: "#f8fafc",
                        }}
                        formatter={(value, name) => {
                          if (value == null) return ["-", name];
                          const labels = {
                            actual: "Actual Spending",
                            forecast: "Forecasted Spend",
                            upper: "Upper 95% Bound",
                            lower: "Lower 95% Bound",
                          };
                          return [formatCurrencyINR(value), labels[name] || name];
                        }}
                        labelFormatter={(label) => `Period: ${label}`}
                      />
                      <Legend />

                      {/* Shaded Upper Confidence Interval Bound */}
                      <Area
                        type="monotone"
                        dataKey="upper"
                        name="Upper Bound (95%)"
                        stroke="none"
                        fill="#8b5cf6"
                        fillOpacity={0.12}
                        connectNulls={false}
                      />

                      {/* Shaded Lower Confidence Bound Mask */}
                      <Area
                        type="monotone"
                        dataKey="lower"
                        name="Lower Bound (95%)"
                        stroke="none"
                        fill="#0b0f19"
                        fillOpacity={0.6}
                        connectNulls={false}
                      />

                      {/* Historical Actuals */}
                      <Line
                        type="monotone"
                        dataKey="actual"
                        name="Actual Spend"
                        stroke="#10b981"
                        strokeWidth={3}
                        dot={{ r: 4, fill: "#10b981" }}
                        activeDot={{ r: 6 }}
                      />

                      {/* Forecasted Line */}
                      <Line
                        type="monotone"
                        dataKey="forecast"
                        name="Projected Spend"
                        stroke="#8b5cf6"
                        strokeWidth={3}
                        strokeDasharray="5 5"
                        dot={{ r: 5, fill: "#8b5cf6" }}
                        activeDot={{ r: 7 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 3-Month Projection Cards */}
              <div style={{ marginTop: "1.5rem" }}>
                <h3 style={{ marginBottom: "1rem" }}>Next Quarter Monthly Breakdown (3 Months)</h3>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                    gap: "1rem",
                  }}
                >
                  {predictions.map((p, idx) => {
                    const diff = avgHistoricalSpend > 0
                      ? Math.round(((p.predicted_expense - avgHistoricalSpend) / avgHistoricalSpend) * 100)
                      : 0;

                    return (
                      <div
                        key={p.month}
                        className="card"
                        style={{
                          padding: "1.25rem",
                          borderTop: idx === 0 ? "3px solid #10b981" : "3px solid #8b5cf6",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontWeight: "700", fontSize: "1.1rem" }}>
                            {p.month} {idx === 0 ? "(Month 1)" : idx === 1 ? "(Month 2)" : "(Month 3)"}
                          </span>
                          <span
                            style={{
                              fontSize: "0.75rem",
                              padding: "2px 8px",
                              borderRadius: "4px",
                              background: "rgba(139, 92, 246, 0.15)",
                              color: "#c084fc",
                            }}
                          >
                            95% CI
                          </span>
                        </div>

                        <div style={{ fontSize: "1.6rem", fontWeight: "700", margin: "12px 0 6px 0", color: "#f8fafc" }}>
                          {formatCurrencyINR(p.predicted_expense)}
                        </div>

                        <div style={{ fontSize: "0.85rem", color: "var(--text-secondary, #94a3b8)", lineHeight: "1.5" }}>
                          <div>
                            <strong>Range:</strong> {formatCurrencyINR(p.lower_bound)} – {formatCurrencyINR(p.upper_bound)}
                          </div>
                          <div>
                            <strong>Trend:</strong>{" "}
                            {diff >= 0 ? (
                              <span style={{ color: "#f59e0b" }}>+{diff}% vs average</span>
                            ) : (
                              <span style={{ color: "#10b981" }}>{diff}% vs average</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Model Comparison Table */}
              {Object.keys(candidates).length > 0 && (
                <div className="card" style={{ marginTop: "1.5rem", padding: "1.5rem" }}>
                  <h3 style={{ margin: "0 0 0.5rem 0" }}>Time-Series Backtest Evaluation Results</h3>
                  <p className="muted" style={{ margin: "0 0 1rem 0", fontSize: "0.88rem" }}>
                    Candidate algorithms were tested on out-of-sample forward months prior to final model selection.
                  </p>

                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #334155", textAlign: "left" }}>
                          <th style={{ padding: "10px 12px" }}>Candidate Model</th>
                          <th style={{ padding: "10px 12px" }}>MAE</th>
                          <th style={{ padding: "10px 12px" }}>RMSE</th>
                          <th style={{ padding: "10px 12px" }}>MAPE (%)</th>
                          <th style={{ padding: "10px 12px" }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(candidates).map(([name, cand]) => {
                          const isWinner = name === modelName;
                          return (
                            <tr
                              key={name}
                              style={{
                                borderBottom: "1px solid #1e293b",
                                backgroundColor: isWinner ? "rgba(16, 185, 129, 0.08)" : "transparent",
                              }}
                            >
                              <td style={{ padding: "10px 12px", fontWeight: isWinner ? "700" : "400" }}>
                                {name} {isWinner && "⭐"}
                              </td>
                              <td style={{ padding: "10px 12px" }}>{formatCurrencyINR(cand.mae)}</td>
                              <td style={{ padding: "10px 12px" }}>{formatCurrencyINR(cand.rmse)}</td>
                              <td style={{ padding: "10px 12px" }}>{cand.mape ? `${cand.mape.toFixed(2)}%` : "-"}</td>
                              <td style={{ padding: "10px 12px" }}>
                                {isWinner ? (
                                  <span style={{ color: "#10b981", fontWeight: "600" }}>Selected Best</span>
                                ) : (
                                  <span style={{ color: "#64748b" }}>Evaluated</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Financial Disclaimer Banner */}
              <div
                style={{
                  marginTop: "1.5rem",
                  padding: "1rem 1.25rem",
                  borderRadius: "8px",
                  background: "rgba(30, 41, 59, 0.5)",
                  border: "1px solid #334155",
                  fontSize: "0.8rem",
                  color: "#94a3b8",
                  lineHeight: "1.5",
                }}
              >
                <strong>Educational & Illustrative Projection Disclaimer:</strong> All forecasts, ranges, and cash-flow estimates provided by FinSight AI are produced via time-series statistical modeling (including Holt-Winters exponential smoothing, lag autoregression, and empirical variance bands). They are illustrative indicators for planning purposes and do not represent a legal guarantee or certified fiduciary advice.
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

export default Forecast;
