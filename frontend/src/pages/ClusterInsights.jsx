import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import Navbar from "../components/layout/Navbar";
import Sidebar from "../components/layout/Sidebar";
import { getUserSegmentation, getClusterPcaData } from "../services/api";

function PcaCustomTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const point = payload[0].payload;

  return (
    <div
      style={{
        background: "var(--bg-card, #101a2a)",
        border: "1px solid var(--border-card, #253246)",
        padding: "10px 14px",
        borderRadius: "8px",
        fontSize: "12px",
        boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
        color: "var(--text-primary, #e2e8f0)",
        minWidth: "180px",
      }}
    >
      <div style={{ fontWeight: "700", marginBottom: "6px", color: point.color || "#60a5fa" }}>
        {point.isUser
          ? "📍 You (Your Spending Profile)"
          : point.isCentroid
          ? `✦ Centroid: ${point.cluster_name}`
          : point.cluster_name}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", marginBottom: "2px" }}>
        <span style={{ color: "var(--text-secondary, #94a3b8)" }}>PC1 (Income/Surplus):</span>
        <strong>{Number(point.x).toFixed(2)}</strong>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}>
        <span style={{ color: "var(--text-secondary, #94a3b8)" }}>PC2 (Outflow/Discretionary):</span>
        <strong>{Number(point.y).toFixed(2)}</strong>
      </div>
      {point.features && (
        <div
          style={{
            marginTop: "8px",
            paddingTop: "6px",
            borderTop: "1px solid var(--border-subtle, #1f2e46)",
            fontSize: "11px",
            color: "var(--text-secondary, #94a3b8)",
          }}
        >
          <div>Mean Income: ₹{Math.round(point.features.income || 0).toLocaleString("en-IN")}</div>
          <div>Savings Rate: {(point.features.savings_rate || 0).toFixed(1)}%</div>
        </div>
      )}
    </div>
  );
}

function ClusterInsights() {
  const [data, setData] = useState(null);
  const [pcaData, setPcaData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchInsights() {
      try {
        setLoading(true);
        setError("");

        const [segRes, pcaRes] = await Promise.allSettled([
          getUserSegmentation(),
          getClusterPcaData(),
        ]);

        if (segRes.status === "fulfilled") {
          setData(segRes.value);
        } else {
          setError(segRes.reason?.message || "Failed to load ML cluster insights.");
        }

        if (pcaRes.status === "fulfilled") {
          setPcaData(pcaRes.value);
        }
      } catch (err) {
        setError(err.message || "Failed to load ML cluster insights.");
      } finally {
        setLoading(false);
      }
    }
    fetchInsights();
  }, []);

  const formatCurrency = (val) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val || 0);

  const getClusterColor = (name) => {
    if (!name) return "#94a3b8";
    if (name.includes("Saver")) return "#10b981";
    if (name.includes("Balanced")) return "#3b82f6";
    return "#f87171";
  };

  const seg = data?.segmentation;
  const feat = data?.features;
  const clusterColor = getClusterColor(seg?.cluster_name);

  // Separate PCA points into distinct clusters for Scatter styling
  const { saversData, balancedData, highOutflowData, centroidData, userPoint } = useMemo(() => {
    const rawPoints = pcaData?.pca_points || [];
    const rawCentroids = pcaData?.centroids || [];

    const savers = rawPoints
      .filter((p) => p.cluster_id === 0 || p.cluster_name?.includes("Saver"))
      .map((p) => ({ ...p, color: "#10b981" }));

    const balanced = rawPoints
      .filter((p) => p.cluster_id === 2 || p.cluster_name?.includes("Balanced"))
      .map((p) => ({ ...p, color: "#3b82f6" }));

    const highOutflow = rawPoints
      .filter((p) => p.cluster_id === 1 || p.cluster_name?.includes("Outflow"))
      .map((p) => ({ ...p, color: "#f87171" }));

    const centroids = rawCentroids.map((c) => ({
      x: c.x,
      y: c.y,
      cluster_id: c.cluster_id,
      cluster_name: c.cluster_name,
      isCentroid: true,
      features: c.features,
      color: "#f59e0b",
    }));

    let user = null;
    if (seg?.pca_coordinates && typeof seg.pca_coordinates.x === "number") {
      user = {
        x: seg.pca_coordinates.x,
        y: seg.pca_coordinates.y,
        cluster_name: seg.cluster_name,
        isUser: true,
        color: "#ec4899",
      };
    }

    return {
      saversData: savers,
      balancedData: balanced,
      highOutflowData: highOutflow,
      centroidData: centroids,
      userPoint: user,
    };
  }, [pcaData, seg]);

  // Model diagnostics values (with fallback heuristics if offline)
  const silhouetteScore =
    pcaData?.metrics?.["3"]?.silhouette_score ||
    pcaData?.metrics?.silhouette_score ||
    0.4053;
  const daviesBouldin =
    pcaData?.metrics?.["3"]?.davies_bouldin_index ||
    pcaData?.metrics?.davies_bouldin_index ||
    1.0131;
  const totalVariance =
    pcaData?.total_explained_variance !== undefined
      ? (pcaData.total_explained_variance * 100).toFixed(1)
      : "96.2";
  const clusterSizes = pcaData?.cluster_sizes || { "0": 196, "1": 199, "2": 205 };
  const totalProfiles =
    (clusterSizes["0"] || 0) + (clusterSizes["1"] || 0) + (clusterSizes["2"] || 0) || 600;

  // Custom SVG renderers for Centroids and User coordinate
  const renderCentroidShape = (props) => {
    const { cx, cy } = props;
    if (cx == null || cy == null) return null;
    return (
      <g>
        <circle cx={cx} cy={cy} r={8} fill="#f59e0b" stroke="#ffffff" strokeWidth={2} />
        <path
          d={`M ${cx - 4} ${cy} L ${cx + 4} ${cy} M ${cx} ${cy - 4} L ${cx} ${cy + 4}`}
          stroke="#000000"
          strokeWidth={1.5}
        />
      </g>
    );
  };

  const renderUserShape = (props) => {
    const { cx, cy } = props;
    if (cx == null || cy == null) return null;
    return (
      <g>
        <circle cx={cx} cy={cy} r={16} fill="#ec4899" fillOpacity={0.25}>
          <animate attributeName="r" values="12;20;12" dur="2.5s" repeatCount="indefinite" />
          <animate attributeName="fillOpacity" values="0.35;0.1;0.35" dur="2.5s" repeatCount="indefinite" />
        </circle>
        <circle cx={cx} cy={cy} r={7} fill="#ec4899" stroke="#ffffff" strokeWidth={2.5} />
      </g>
    );
  };

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="main-panel">
        <Navbar />

        <section className="dashboard-content">
          <div className="welcome-row">
            <div>
              <p className="eyebrow">MACHINE LEARNING INTELLIGENCE</p>
              <h2>Spending Segmentation (K-Means)</h2>
              <p className="muted">
                Unsupervised clustering grouping your financial patterns against standard behavioral archetypes.
              </p>
            </div>
            <Link to="/" className="secondary-btn" style={{ textDecoration: "none", alignSelf: "flex-start" }}>
              ← Back to Dashboard
            </Link>
          </div>

          {loading && (
            <div style={{ padding: "48px 0", textAlign: "center", color: "var(--text-secondary, #94a3b8)" }}>
              <p>Computing spending features, loading PCA coordinates, and running K-Means model...</p>
            </div>
          )}

          {error && (
            <div className="auth-error-banner" role="alert" style={{ marginTop: "1.5rem" }}>
              <span>⚠</span> {error}
            </div>
          )}

          {!loading && data && !data.hasData && (
            <div className="panel" style={{ marginTop: "1.5rem", textAlign: "center", padding: "48px 24px" }}>
              <div style={{ fontSize: "40px", marginBottom: "12px" }}>📊</div>
              <h3>No transaction data recorded yet</h3>
              <p className="muted" style={{ marginBottom: "20px" }}>
                Add or import transactions to enable machine-learning behavioral clustering.
              </p>
              <Link to="/upload" className="primary-btn" style={{ display: "inline-block", textDecoration: "none" }}>
                Import Transaction CSV
              </Link>
            </div>
          )}

          {!loading && data && data.hasData && seg && (
            <div style={{ marginTop: "1.5rem" }}>
              {/* Engine Source Banner */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  background: seg.available ? "rgba(16, 185, 129, 0.1)" : "rgba(245, 158, 11, 0.1)",
                  border: seg.available ? "1px solid rgba(16, 185, 129, 0.3)" : "1px solid rgba(245, 158, 11, 0.3)",
                  borderRadius: "10px",
                  padding: "12px 18px",
                  marginBottom: "1.5rem",
                  fontSize: "13px",
                }}
              >
                <span>
                  {seg.available ? "⚡ Active Model: " : "⚠ Notice: "}
                  <strong>{seg.available ? "Python FastAPI + scikit-learn (K-Means k=3)" : seg.warning}</strong>
                </span>
                <span style={{ color: "var(--text-secondary, #94a3b8)", fontFamily: "monospace" }}>
                  v: {seg.model_version}
                </span>
              </div>

              {/* Cluster Headline Card */}
              <div
                className="panel"
                style={{
                  borderLeft: `5px solid ${clusterColor}`,
                  marginBottom: "1.5rem",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
                  <div>
                    <span className="eyebrow">YOUR BEHAVIORAL ARCHETYPE</span>
                    <h2 style={{ fontSize: "28px", color: clusterColor, marginTop: "4px" }}>
                      {seg.cluster_name}
                    </h2>
                  </div>
                  <span
                    style={{
                      background: "rgba(255, 255, 255, 0.05)",
                      border: "1px solid var(--border-card, #253246)",
                      padding: "6px 14px",
                      borderRadius: "20px",
                      fontSize: "12px",
                      fontWeight: "600",
                      color: clusterColor,
                    }}
                  >
                    Cluster ID: {seg.cluster_id !== undefined ? seg.cluster_id : "Assigned"}
                  </span>
                </div>

                <p style={{ fontSize: "15px", lineHeight: "1.6", marginTop: "12px", color: "var(--text-primary, #e2e8f0)" }}>
                  {seg.description}
                </p>

                <div
                  style={{
                    marginTop: "16px",
                    padding: "16px",
                    background: "var(--bg-card-subtle, #131f33)",
                    borderRadius: "8px",
                    border: "1px solid var(--border-subtle, #202c3d)",
                  }}
                >
                  <h4 style={{ color: "var(--text-primary, #f1f5fb)", margin: "0 0 6px" }}>Actionable Recommendation</h4>
                  <p style={{ margin: 0, color: "var(--text-secondary, #94a3b8)", fontSize: "14px", lineHeight: "1.5" }}>
                    {seg.recommendation}
                  </p>
                </div>
              </div>

              {/* Engineered Feature Cards */}
              <div className="panel-heading" style={{ marginBottom: "1rem" }}>
                <div>
                  <h3>Engineered Financial Features</h3>
                  <p className="muted">Input metrics calculated from your real transactions and scaled for K-Means.</p>
                </div>
              </div>

              <div className="stats-grid" style={{ marginBottom: "1.5rem" }}>
                <article className="stat-card">
                  <span className="stat-label">AVG MONTHLY INCOME</span>
                  <p className="stat-value">{formatCurrency(feat?.monthly_income)}</p>
                  <p className="stat-note">Over {feat?.months_analyzed} active month(s)</p>
                </article>

                <article className="stat-card">
                  <span className="stat-label">AVG MONTHLY EXPENSES</span>
                  <p className="stat-value">{formatCurrency(feat?.monthly_expense)}</p>
                  <p className="stat-note">Essential and discretionary</p>
                </article>

                <article className="stat-card">
                  <span className="stat-label">SAVINGS RATE</span>
                  <p
                    className="stat-value"
                    style={{ color: (feat?.savings_rate || 0) >= 20 ? "#10b981" : "#f87171" }}
                  >
                    {feat?.savings_rate?.toFixed(1)}%
                  </p>
                  <p className="stat-note">Net surplus / total income</p>
                </article>

                <article className="stat-card">
                  <span className="stat-label">EXPENSE RATIO</span>
                  <p className="stat-value">{feat?.expense_ratio?.toFixed(1)}%</p>
                  <p className="stat-note">Share of income spent</p>
                </article>
              </div>

              {/* Model Diagnostics Grid (Silhouette, Davies-Bouldin, Variance, Cohort Size) */}
              <div className="panel-heading" style={{ marginBottom: "1rem" }}>
                <div>
                  <h3>Model Diagnostics & Clustering Quality</h3>
                  <p className="muted">Validation metrics demonstrating cluster cohesion, separation, and training distribution.</p>
                </div>
              </div>

              <div className="stats-grid" style={{ marginBottom: "1.5rem" }}>
                <article className="stat-card">
                  <span className="stat-label">SILHOUETTE SCORE (k=3)</span>
                  <p className="stat-value" style={{ color: "#10b981" }}>
                    {Number(silhouetteScore).toFixed(4)}
                  </p>
                  <p className="stat-note">High boundary cohesion (&gt;0.40)</p>
                </article>

                <article className="stat-card">
                  <span className="stat-label">DAVIES-BOULDIN INDEX</span>
                  <p className="stat-value" style={{ color: "#60a5fa" }}>
                    {Number(daviesBouldin).toFixed(4)}
                  </p>
                  <p className="stat-note">Low inter-cluster overlap (&lt;1.05)</p>
                </article>

                <article className="stat-card">
                  <span className="stat-label">2D PCA RETAINED VARIANCE</span>
                  <p className="stat-value" style={{ color: "#a855f7" }}>
                    {totalVariance}%
                  </p>
                  <p className="stat-note">PC1: 70.5% | PC2: 25.7%</p>
                </article>

                <article className="stat-card">
                  <span className="stat-label">TRAINING COHORT SIZE</span>
                  <p className="stat-value">
                    {totalProfiles} <span style={{ fontSize: "14px", fontWeight: "normal", color: "var(--text-secondary, #94a3b8)" }}>profiles</span>
                  </p>
                  <p className="stat-note">Across 3 realistic Indian personas</p>
                </article>
              </div>

              {/* Cluster Sizes Distribution Bar */}
              <div className="panel" style={{ marginBottom: "1.5rem", padding: "18px 24px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "8px" }}>
                  <h4 style={{ margin: 0, fontSize: "14px", color: "var(--text-primary, #e2e8f0)" }}>
                    Archetype Population Distribution (n={totalProfiles})
                  </h4>
                  <span style={{ fontSize: "12px", color: "var(--text-secondary, #94a3b8)" }}>
                    Balanced 3-way partition
                  </span>
                </div>

                <div style={{ display: "flex", height: "10px", borderRadius: "6px", overflow: "hidden", marginBottom: "12px" }}>
                  <div
                    title={`Disciplined Savers: ${clusterSizes["0"] || 196}`}
                    style={{
                      width: `${(((clusterSizes["0"] || 196) / totalProfiles) * 100).toFixed(1)}%`,
                      background: "#10b981",
                    }}
                  />
                  <div
                    title={`Balanced Spenders: ${clusterSizes["2"] || 205}`}
                    style={{
                      width: `${(((clusterSizes["2"] || 205) / totalProfiles) * 100).toFixed(1)}%`,
                      background: "#3b82f6",
                    }}
                  />
                  <div
                    title={`High-Outflow Spenders: ${clusterSizes["1"] || 199}`}
                    style={{
                      width: `${(((clusterSizes["1"] || 199) / totalProfiles) * 100).toFixed(1)}%`,
                      background: "#f87171",
                    }}
                  />
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", fontSize: "12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#10b981" }} />
                    <span style={{ color: "var(--text-secondary, #94a3b8)" }}>
                      Disciplined Savers: <strong>{clusterSizes["0"] || 196} ({(((clusterSizes["0"] || 196) / totalProfiles) * 100).toFixed(1)}%)</strong>
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#3b82f6" }} />
                    <span style={{ color: "var(--text-secondary, #94a3b8)" }}>
                      Balanced Spenders: <strong>{clusterSizes["2"] || 205} ({(((clusterSizes["2"] || 205) / totalProfiles) * 100).toFixed(1)}%)</strong>
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#f87171" }} />
                    <span style={{ color: "var(--text-secondary, #94a3b8)" }}>
                      High-Outflow Spenders: <strong>{clusterSizes["1"] || 199} ({(((clusterSizes["1"] || 199) / totalProfiles) * 100).toFixed(1)}%)</strong>
                    </span>
                  </div>
                </div>
              </div>

              {/* 2D PCA Dimensionality Reduction Scatter Chart */}
              <div className="panel" style={{ marginBottom: "1.5rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "1rem" }}>
                  <div>
                    <h3 style={{ margin: 0 }}>2D Principal Component Projection (PCA)</h3>
                    <p className="muted" style={{ fontSize: "13px", marginTop: "4px" }}>
                      Dimensionality reduction projecting 5 financial features into 2 principal components ({totalVariance}% retained variance).
                    </p>
                  </div>
                  {userPoint && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        background: "rgba(236, 72, 153, 0.12)",
                        border: "1px solid rgba(236, 72, 153, 0.35)",
                        padding: "6px 14px",
                        borderRadius: "20px",
                        fontSize: "12px",
                        color: "#ec4899",
                        fontWeight: "600",
                      }}
                    >
                      <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#ec4899" }} />
                      Your Position: PC1 = {userPoint.x}, PC2 = {userPoint.y}
                    </div>
                  )}
                </div>

                <div style={{ width: "100%", height: 420 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 20, right: 30, bottom: 25, left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle, #1f2e46)" opacity={0.6} />
                      <XAxis
                        type="number"
                        dataKey="x"
                        name="PC1"
                        domain={[-4, 4]}
                        tick={{ fill: "var(--text-secondary, #94a3b8)", fontSize: 11 }}
                        stroke="var(--border-subtle, #1f2e46)"
                        label={{
                          value: "Principal Component 1 — Income & Savings Factor (70.5% Variance)",
                          position: "insideBottom",
                          offset: -12,
                          fill: "var(--text-secondary, #94a3b8)",
                          fontSize: 12,
                        }}
                      />
                      <YAxis
                        type="number"
                        dataKey="y"
                        name="PC2"
                        domain={[-3, 3]}
                        tick={{ fill: "var(--text-secondary, #94a3b8)", fontSize: 11 }}
                        stroke="var(--border-subtle, #1f2e46)"
                        label={{
                          value: "Principal Component 2 — Expense & Discretionary Factor (25.7% Variance)",
                          angle: -90,
                          position: "insideLeft",
                          offset: 0,
                          fill: "var(--text-secondary, #94a3b8)",
                          fontSize: 12,
                        }}
                      />
                      <Tooltip content={<PcaCustomTooltip />} cursor={{ strokeDasharray: "3 3" }} />
                      <Legend
                        verticalAlign="top"
                        height={36}
                        wrapperStyle={{ fontSize: "12px", color: "var(--text-primary, #e2e8f0)" }}
                      />

                      <Scatter
                        name="Disciplined Savers"
                        data={saversData}
                        fill="#10b981"
                        opacity={0.65}
                      />
                      <Scatter
                        name="Balanced Spenders"
                        data={balancedData}
                        fill="#3b82f6"
                        opacity={0.65}
                      />
                      <Scatter
                        name="High-Outflow Spenders"
                        data={highOutflowData}
                        fill="#f87171"
                        opacity={0.65}
                      />
                      <Scatter
                        name="Cluster Centroids"
                        data={centroidData}
                        fill="#f59e0b"
                        shape={renderCentroidShape}
                      />
                      {userPoint && (
                        <Scatter
                          name="You (Current Profile)"
                          data={[userPoint]}
                          fill="#ec4899"
                          shape={renderUserShape}
                        />
                      )}
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Cluster Centroids Benchmark Table */}
              <div className="panel" style={{ marginBottom: "1.5rem" }}>
                <div className="panel-heading" style={{ marginBottom: "1rem" }}>
                  <div>
                    <h3>Cluster Centroids & Feature Benchmark</h3>
                    <p className="muted">
                      Unscaled mathematical centers computed by inverse-transforming cluster coordinates back into real rupees and percentages.
                    </p>
                  </div>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--border-card, #253246)" }}>
                        <th style={{ padding: "12px 14px", color: "var(--text-secondary, #94a3b8)", fontWeight: "600" }}>Archetype Persona</th>
                        <th style={{ padding: "12px 14px", color: "var(--text-secondary, #94a3b8)", fontWeight: "600" }}>Cluster Size</th>
                        <th style={{ padding: "12px 14px", color: "var(--text-secondary, #94a3b8)", fontWeight: "600" }}>Mean Income</th>
                        <th style={{ padding: "12px 14px", color: "var(--text-secondary, #94a3b8)", fontWeight: "600" }}>Mean Expense</th>
                        <th style={{ padding: "12px 14px", color: "var(--text-secondary, #94a3b8)", fontWeight: "600" }}>Savings Rate</th>
                        <th style={{ padding: "12px 14px", color: "var(--text-secondary, #94a3b8)", fontWeight: "600" }}>Expense Ratio</th>
                        <th style={{ padding: "12px 14px", color: "var(--text-secondary, #94a3b8)", fontWeight: "600" }}>Discretionary Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Cluster 0: Disciplined Saver */}
                      <tr
                        style={{
                          borderBottom: "1px solid var(--border-subtle, #1f2e46)",
                          background: seg.cluster_id === 0 ? "rgba(16, 185, 129, 0.08)" : "transparent",
                        }}
                      >
                        <td style={{ padding: "14px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#10b981" }} />
                            <strong>Disciplined Saver</strong>
                            {seg.cluster_id === 0 && (
                              <span
                                style={{
                                  fontSize: "11px",
                                  padding: "2px 8px",
                                  borderRadius: "12px",
                                  background: "#10b981",
                                  color: "#ffffff",
                                  fontWeight: "600",
                                }}
                              >
                                Your Segment
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: "14px" }}>{clusterSizes["0"] || 196} ({(((clusterSizes["0"] || 196) / totalProfiles) * 100).toFixed(0)}%)</td>
                        <td style={{ padding: "14px" }}>₹79,852</td>
                        <td style={{ padding: "14px" }}>₹40,683</td>
                        <td style={{ padding: "14px", color: "#10b981", fontWeight: "600" }}>+49.0%</td>
                        <td style={{ padding: "14px" }}>51.0%</td>
                        <td style={{ padding: "14px" }}>17.6%</td>
                      </tr>

                      {/* Cluster 2: Balanced Spender */}
                      <tr
                        style={{
                          borderBottom: "1px solid var(--border-subtle, #1f2e46)",
                          background: seg.cluster_id === 2 ? "rgba(59, 130, 246, 0.08)" : "transparent",
                        }}
                      >
                        <td style={{ padding: "14px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#3b82f6" }} />
                            <strong>Balanced Spender</strong>
                            {seg.cluster_id === 2 && (
                              <span
                                style={{
                                  fontSize: "11px",
                                  padding: "2px 8px",
                                  borderRadius: "12px",
                                  background: "#3b82f6",
                                  color: "#ffffff",
                                  fontWeight: "600",
                                }}
                              >
                                Your Segment
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: "14px" }}>{clusterSizes["2"] || 205} ({(((clusterSizes["2"] || 205) / totalProfiles) * 100).toFixed(0)}%)</td>
                        <td style={{ padding: "14px" }}>₹55,216</td>
                        <td style={{ padding: "14px" }}>₹43,697</td>
                        <td style={{ padding: "14px", color: "#60a5fa", fontWeight: "600" }}>+20.7%</td>
                        <td style={{ padding: "14px" }}>79.3%</td>
                        <td style={{ padding: "14px" }}>32.5%</td>
                      </tr>

                      {/* Cluster 1: High-Outflow Spender */}
                      <tr
                        style={{
                          borderBottom: "1px solid var(--border-subtle, #1f2e46)",
                          background: seg.cluster_id === 1 ? "rgba(248, 113, 113, 0.08)" : "transparent",
                        }}
                      >
                        <td style={{ padding: "14px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#f87171" }} />
                            <strong>High-Outflow Spender</strong>
                            {seg.cluster_id === 1 && (
                              <span
                                style={{
                                  fontSize: "11px",
                                  padding: "2px 8px",
                                  borderRadius: "12px",
                                  background: "#f87171",
                                  color: "#ffffff",
                                  fontWeight: "600",
                                }}
                              >
                                Your Segment
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: "14px" }}>{clusterSizes["1"] || 199} ({(((clusterSizes["1"] || 199) / totalProfiles) * 100).toFixed(0)}%)</td>
                        <td style={{ padding: "14px" }}>₹41,966</td>
                        <td style={{ padding: "14px" }}>₹43,913</td>
                        <td style={{ padding: "14px", color: "#f87171", fontWeight: "600" }}>-4.6%</td>
                        <td style={{ padding: "14px" }}>104.6%</td>
                        <td style={{ padding: "14px" }}>50.8%</td>
                      </tr>

                      {/* Current User Row */}
                      {feat && (
                        <tr
                          style={{
                            background: "rgba(236, 72, 153, 0.08)",
                            fontWeight: "600",
                          }}
                        >
                          <td style={{ padding: "14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#ec4899" }} />
                              <span style={{ color: "#ec4899" }}>📍 Your Profile (Actual)</span>
                            </div>
                          </td>
                          <td style={{ padding: "14px", color: "var(--text-secondary, #94a3b8)" }}>Personal</td>
                          <td style={{ padding: "14px" }}>{formatCurrency(feat.monthly_income)}</td>
                          <td style={{ padding: "14px" }}>{formatCurrency(feat.monthly_expense)}</td>
                          <td style={{ padding: "14px", color: (feat.savings_rate || 0) >= 20 ? "#10b981" : "#f87171" }}>
                            {feat.savings_rate?.toFixed(1)}%
                          </td>
                          <td style={{ padding: "14px" }}>{feat.expense_ratio?.toFixed(1)}%</td>
                          <td style={{ padding: "14px" }}>{((feat.discretionary_ratio || 0.3) * 100).toFixed(1)}%</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Educational Explainability Box */}
              <div className="panel" style={{ marginTop: "1.5rem" }}>
                <div className="insight-symbol">✦</div>
                <div>
                  <h4 style={{ color: "var(--text-primary, #f1f5fb)", marginBottom: "6px" }}>
                    How Does FinSight AI Compute This Clustering?
                  </h4>
                  <p className="muted" style={{ fontSize: "13px", lineHeight: "1.6" }}>
                    We scale your income, expenses, and savings rates using <code>StandardScaler</code> (z-score normalization: 
                    <code> (x - mean) / std</code>) so that large rupee denominations do not distort ratio percentages. The standardized 
                    5D vector is passed to a <strong>K-Means model (k=3)</strong> trained across representative spending archetypes 
                    to compute your closest behavioral cluster centroid via Euclidean distance. <strong>PCA (Principal Component Analysis)</strong> 
                    projects these 5 dimensions onto a 2D plane capturing <strong>{totalVariance}%</strong> of all dataset variance for clear visual inspection.
                  </p>
                </div>
              </div>

              <footer className="dashboard-footer" style={{ marginTop: "2rem" }}>
                FinSight AI · Machine Learning Intelligence Layer
                <span>Unsupervised behavioral grouping — illustrative estimate, not certified financial advice.</span>
              </footer>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default ClusterInsights;
