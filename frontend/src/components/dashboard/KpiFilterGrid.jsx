import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { formatCurrencyINR } from "../../utils/forecastUtils";

function KpiFilterGrid({
  transactions = [],
  healthScore = null,
  availableCategories = [],
  onFilterChange = null,
}) {
  const [searchParams, setSearchParams] = useSearchParams();

  // Read URL search params with safe fallbacks
  const currentPreset = searchParams.get("preset") || "all";
  const currentCategory = searchParams.get("category") || "all";
  const currentType = searchParams.get("type") || "all";

  // Updates search params in URL
  const updateFilter = (key, value) => {
    const nextParams = new URLSearchParams(searchParams);
    if (!value || value === "all") {
      nextParams.delete(key);
    } else {
      nextParams.set(key, value);
    }
    setSearchParams(nextParams, { replace: true });
    if (onFilterChange) onFilterChange(nextParams);
  };

  const resetFilters = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("preset");
    nextParams.delete("category");
    nextParams.delete("type");
    setSearchParams(nextParams, { replace: true });
    if (onFilterChange) onFilterChange(nextParams);
  };

  const hasActiveFilters = currentPreset !== "all" || currentCategory !== "all" || currentType !== "all";

  // Filter transactions based on URL search parameters
  const filteredTransactions = useMemo(() => {
    if (!Array.isArray(transactions)) return [];

    let list = [...transactions];

    // Filter by type
    if (currentType !== "all") {
      list = list.filter((tx) => (tx.type || "expense").toLowerCase() === currentType.toLowerCase());
    }

    // Filter by category
    if (currentCategory !== "all") {
      list = list.filter((tx) => (tx.category || "").toLowerCase() === currentCategory.toLowerCase());
    }

    // Filter by date preset
    if (currentPreset !== "all") {
      const now = new Date();
      let days = 30;
      if (currentPreset === "3m") days = 90;
      else if (currentPreset === "6m") days = 180;
      else if (currentPreset === "1y") days = 365;

      const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
      list = list.filter((tx) => {
        if (!tx.date) return true;
        const txDate = new Date(tx.date);
        return !isNaN(txDate.getTime()) && txDate >= cutoff;
      });
    }

    return list;
  }, [transactions, currentPreset, currentCategory, currentType]);

  // Aggregate KPI stats
  const kpis = useMemo(() => {
    let income = 0;
    let expense = 0;
    let debt = 0;

    filteredTransactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      const type = (tx.type || "expense").toLowerCase();
      if (type === "income") income += amt;
      else if (type === "debt") debt += amt;
      else expense += amt;
    });

    const totalOutflow = expense + debt;
    const netSavings = income - totalOutflow;
    const savingsRate = income > 0 ? Number(((netSavings / income) * 100).toFixed(1)) : null;
    const dtiRatio = income > 0 ? Math.round((debt / income) * 100) : debt > 0 ? 100 : null;

    return {
      income,
      expense,
      debt,
      totalOutflow,
      netSavings,
      savingsRate,
      dtiRatio,
      count: filteredTransactions.length,
    };
  }, [filteredTransactions]);

  const scoreVal =
    kpis.count === 0
      ? null
      : healthScore?.totalScore ?? (kpis.savingsRate > 20 ? 82 : kpis.savingsRate > 0 ? 68 : 45);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px", margin: "16px 0" }}>
      {/* URL-Synced Filter Controls Bar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          padding: "12px 18px",
          borderRadius: "12px",
          background: "var(--bg-card, #101a2a)",
          border: "1px solid var(--border-card, #253246)",
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
          {/* Preset Date Range Chips */}
          <span style={{ fontSize: "0.8rem", color: "var(--text-muted, #8190a5)", fontWeight: "600", textTransform: "uppercase" }}>
            Period:
          </span>
          {[
            { id: "all", label: "All Time" },
            { id: "1m", label: "1 Month" },
            { id: "3m", label: "3 Months" },
            { id: "6m", label: "6 Months" },
            { id: "1y", label: "1 Year" },
          ].map((p) => {
            const active = currentPreset === p.id;
            return (
              <button
                key={p.id}
                onClick={() => updateFilter("preset", p.id)}
                style={{
                  background: active ? "rgba(16, 185, 129, 0.2)" : "transparent",
                  color: active ? "#10b981" : "var(--text-secondary, #95a3b8)",
                  border: `1px solid ${active ? "#10b981" : "var(--border-subtle, #1f2e46)"}`,
                  borderRadius: "20px",
                  padding: "4px 12px",
                  fontSize: "0.8rem",
                  fontWeight: active ? "600" : "500",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                {p.label}
              </button>
            );
          })}

          <div style={{ width: "1px", height: "20px", background: "var(--border-subtle, #1f2e46)", margin: "0 4px" }} />

          {/* Type Filter */}
          <select
            value={currentType}
            onChange={(e) => updateFilter("type", e.target.value)}
            style={{
              background: "var(--input-bg, #0c1524)",
              color: "var(--text-primary, #e8edf6)",
              border: "1px solid var(--input-border, #1f2e46)",
              borderRadius: "8px",
              padding: "4px 10px",
              fontSize: "0.82rem",
              outline: "none",
            }}
          >
            <option value="all">All Types</option>
            <option value="expense">Expenses Only</option>
            <option value="income">Income Only</option>
            <option value="debt">Debt / EMI Only</option>
          </select>

          {/* Category Filter */}
          {availableCategories.length > 0 && (
            <select
              value={currentCategory}
              onChange={(e) => updateFilter("category", e.target.value)}
              style={{
                background: "var(--input-bg, #0c1524)",
                color: "var(--text-primary, #e8edf6)",
                border: "1px solid var(--input-border, #1f2e46)",
                borderRadius: "8px",
                padding: "4px 10px",
                fontSize: "0.82rem",
                outline: "none",
              }}
            >
              <option value="all">All Categories</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Clear Filters CTA */}
        {hasActiveFilters && (
          <button
            onClick={resetFilters}
            style={{
              background: "transparent",
              border: "none",
              color: "#f59e0b",
              fontSize: "0.8rem",
              fontWeight: "600",
              cursor: "pointer",
              padding: "4px 8px",
            }}
          >
            ✕ Reset Filters
          </button>
        )}
      </div>

      {/* 5 Core KPI Cards Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: "14px",
        }}
      >
        {/* KPI 1: Total Income */}
        <div className="card kpi-card" style={{ padding: "18px", borderRadius: "12px", background: "var(--bg-card, #101a2a)", border: "1px solid var(--border-card, #253246)" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: "600", textTransform: "uppercase", color: "var(--text-muted, #8190a5)", letterSpacing: "0.5px" }}>
            Total Income
          </span>
          <div style={{ fontSize: "1.7rem", fontWeight: "700", color: "#10b981", margin: "6px 0" }}>
            {formatCurrencyINR(kpis.income)}
          </div>
          <span style={{ fontSize: "0.8rem", color: "var(--text-secondary, #95a3b8)" }}>
            Inflow across {kpis.count} txs
          </span>
        </div>

        {/* KPI 2: Total Expense */}
        <div className="card kpi-card" style={{ padding: "18px", borderRadius: "12px", background: "var(--bg-card, #101a2a)", border: "1px solid var(--border-card, #253246)" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: "600", textTransform: "uppercase", color: "var(--text-muted, #8190a5)", letterSpacing: "0.5px" }}>
            Total Expense
          </span>
          <div style={{ fontSize: "1.7rem", fontWeight: "700", color: "#f87171", margin: "6px 0" }}>
            {formatCurrencyINR(kpis.expense)}
          </div>
          <span style={{ fontSize: "0.8rem", color: "var(--text-secondary, #95a3b8)" }}>
            + {formatCurrencyINR(kpis.debt)} debt service
          </span>
        </div>

        {/* KPI 3: Savings Rate */}
        <div className="card kpi-card" style={{ padding: "18px", borderRadius: "12px", background: "var(--bg-card, #101a2a)", border: "1px solid var(--border-card, #253246)" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: "600", textTransform: "uppercase", color: "var(--text-muted, #8190a5)", letterSpacing: "0.5px" }}>
            Savings Rate
          </span>
          <div
            style={{
              fontSize: "1.7rem",
              fontWeight: "700",
              color:
                kpis.savingsRate === null
                  ? "#94a3b8"
                  : kpis.savingsRate >= 20
                  ? "#10b981"
                  : kpis.savingsRate >= 0
                  ? "#f59e0b"
                  : "#ef4444",
              margin: "6px 0",
            }}
          >
            {kpis.savingsRate === null ? "N/A" : `${kpis.savingsRate}%`}
          </div>
          <span style={{ fontSize: "0.8rem", color: "var(--text-secondary, #95a3b8)" }}>
            {kpis.savingsRate === null
              ? "No income recorded in selection"
              : kpis.savingsRate >= 20
              ? "Target (≥20%) Met"
              : "Below 20% benchmark"}
          </span>
        </div>

        {/* KPI 4: Debt-to-Income (DTI) */}
        <div className="card kpi-card" style={{ padding: "18px", borderRadius: "12px", background: "var(--bg-card, #101a2a)", border: "1px solid var(--border-card, #253246)" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: "600", textTransform: "uppercase", color: "var(--text-muted, #8190a5)", letterSpacing: "0.5px" }}>
            Debt Ratio (DTI)
          </span>
          <div
            style={{
              fontSize: "1.7rem",
              fontWeight: "700",
              color:
                kpis.dtiRatio === null
                  ? "#94a3b8"
                  : kpis.dtiRatio <= 36
                  ? "#10b981"
                  : kpis.dtiRatio <= 45
                  ? "#f59e0b"
                  : "#ef4444",
              margin: "6px 0",
            }}
          >
            {kpis.dtiRatio === null ? "N/A" : `${kpis.dtiRatio}%`}
          </div>
          <span style={{ fontSize: "0.8rem", color: "var(--text-secondary, #95a3b8)" }}>
            {kpis.dtiRatio === null
              ? "No income recorded"
              : kpis.dtiRatio <= 36
              ? "Healthy cushion (≤36%)"
              : "Elevated debt exposure"}
          </span>
        </div>

        {/* KPI 5: Health Score */}
        <div className="card kpi-card" style={{ padding: "18px", borderRadius: "12px", background: "var(--bg-card, #101a2a)", border: "1px solid var(--border-card, #253246)" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: "600", textTransform: "uppercase", color: "var(--text-muted, #8190a5)", letterSpacing: "0.5px" }}>
            Financial Health
          </span>
          <div style={{ fontSize: "1.7rem", fontWeight: "700", color: "#38bdf8", margin: "6px 0" }}>
            {scoreVal !== null ? scoreVal : "—"}
            <span style={{ fontSize: "0.95rem", color: "var(--text-muted, #8190a5)", fontWeight: "500" }}>/100</span>
          </div>
          <span
            style={{
              display: "inline-block",
              fontSize: "0.72rem",
              padding: "2px 8px",
              borderRadius: "4px",
              fontWeight: "600",
              background:
                scoreVal === null
                  ? "rgba(148, 163, 184, 0.15)"
                  : scoreVal >= 80
                    ? "rgba(16, 185, 129, 0.15)"
                    : scoreVal >= 60
                      ? "rgba(245, 158, 11, 0.15)"
                      : "rgba(239, 68, 68, 0.15)",
              color:
                scoreVal === null
                  ? "#94a3b8"
                  : scoreVal >= 80
                    ? "#10b981"
                    : scoreVal >= 60
                      ? "#f59e0b"
                      : "#ef4444",
            }}
          >
            {scoreVal === null ? "No Data" : scoreVal >= 80 ? "Excellent" : scoreVal >= 60 ? "Moderate" : "At Risk"}
          </span>
        </div>
      </div>
    </div>
  );
}

export default KpiFilterGrid;
