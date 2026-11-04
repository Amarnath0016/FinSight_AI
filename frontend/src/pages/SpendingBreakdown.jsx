import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Sidebar from "../components/layout/Sidebar";
import KpiFilterGrid from "../components/dashboard/KpiFilterGrid";
import LineChartCard from "../components/charts/LineChartCard";
import BarChartCard from "../components/charts/BarChartCard";
import DonutChartCard from "../components/charts/DonutChartCard";
import PageSkeleton from "../components/common/PageSkeleton";
import EmptyState from "../components/ui/EmptyState";
import ErrorBanner from "../components/ui/ErrorBanner";
import Button from "../components/ui/Button";
import { getTransactions } from "../services/api";
import { formatCurrencyINR } from "../utils/forecastUtils";

function SpendingBreakdown() {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const fetchTransactions = async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      setError("");

      const res = await getTransactions({ limit: 1000 });
      setTransactions(res?.data || res?.transactions || (Array.isArray(res) ? res : []));
    } catch (err) {
      setError(err.message || "Failed to load spending transactions.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    getTransactions({ limit: 1000 })
      .then((res) => {
        if (!ignore) {
          setTransactions(res?.data || res?.transactions || (Array.isArray(res) ? res : []));
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!ignore) {
          setError(err.message || "Failed to load spending transactions.");
          setLoading(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, []);

  // Distinct category names for filter dropdown
  const availableCategories = useMemo(() => {
    const set = new Set();
    transactions.forEach((tx) => {
      if (tx.category && typeof tx.category === "string" && tx.category.trim()) {
        set.add(tx.category.trim());
      }
    });
    return Array.from(set).sort();
  }, [transactions]);

  // Category aggregate totals
  const categoryStats = useMemo(() => {
    const map = {};
    let totalExpense = 0;

    transactions.forEach((tx) => {
      const type = (tx.type || "expense").toLowerCase();
      if (type === "expense" || type === "debt") {
        const amt = Number(tx.amount) || 0;
        const cat = tx.category || "Uncategorized";
        map[cat] = (map[cat] || 0) + amt;
        totalExpense += amt;
      }
    });

    const list = Object.entries(map).map(([name, value]) => ({
      name,
      value: Math.round(value),
      percentage: totalExpense > 0 ? Math.round((value / totalExpense) * 100) : 0,
    }));

    list.sort((a, b) => b.value - a.value);
    return { list, totalExpense };
  }, [transactions]);

  // Top Merchants aggregate totals
  const merchantStats = useMemo(() => {
    const map = {};
    let totalMerchantSpend = 0;

    transactions.forEach((tx) => {
      const type = (tx.type || "expense").toLowerCase();
      if (type === "expense" || type === "debt") {
        const amt = Number(tx.amount) || 0;
        const m = (tx.merchant || tx.title || "Unknown Merchant").trim();
        if (!map[m]) map[m] = { name: m, amount: 0, count: 0 };
        map[m].amount += amt;
        map[m].count += 1;
        totalMerchantSpend += amt;
      }
    });

    const list = Object.values(map);
    list.sort((a, b) => b.amount - a.amount);

    return {
      topList: list.slice(0, 8),
      allCount: list.length,
      totalSpend: totalMerchantSpend,
    };
  }, [transactions]);

  // Monthly trends (Income vs Expenses vs Net)
  const monthlyTrends = useMemo(() => {
    const map = {};
    transactions.forEach((tx) => {
      const d = tx.date ? String(tx.date).slice(0, 7) : "Unknown";
      if (!map[d]) map[d] = { month: d, income: 0, expense: 0, debt: 0, net: 0 };
      const amt = Number(tx.amount) || 0;
      const type = (tx.type || "expense").toLowerCase();
      if (type === "income") map[d].income += amt;
      else if (type === "debt") map[d].debt += amt;
      else map[d].expense += amt;
    });

    const sortedMonths = Object.keys(map).sort();
    return sortedMonths.map((m) => {
      const data = map[m];
      const totalOutflow = data.expense + data.debt;
      return {
        month: m,
        income: Math.round(data.income),
        expense: Math.round(totalOutflow),
        net: Math.round(data.income - totalOutflow),
      };
    });
  }, [transactions]);

  const topCategoryName = categoryStats.list.length > 0 ? categoryStats.list[0].name : "N/A";
  const topCategoryAmount = categoryStats.list.length > 0 ? categoryStats.list[0].value : 0;
  const topCategoryPct = categoryStats.list.length > 0 ? categoryStats.list[0].percentage : 0;

  if (loading) {
    return (
      <div className="app-shell">
        <Sidebar />
        <main className="main-panel">
          <Navbar />
          <PageSkeleton />
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="main-panel">
        <Navbar />

        <section className="dashboard-content">
          {/* Header */}
          <div className="welcome-row">
            <div>
              <p className="eyebrow">PORTFOLIO INTELLIGENCE · ANALYTICS</p>
              <h2>Spending Breakdown & Merchant Intelligence</h2>
              <p className="muted">
                Granular expense categorization, merchant concentration analytics, and chronological outflow pacing.
              </p>
            </div>
            <div style={{ display: "flex", gap: "10px", alignSelf: "flex-start" }}>
              <Button
                variant="secondary"
                onClick={() => fetchTransactions(true)}
                isLoading={refreshing}
              >
                ↻ Refresh
              </Button>
              <Link to="/transactions" style={{ textDecoration: "none" }}>
                <Button variant="outline">View Transactions</Button>
              </Link>
            </div>
          </div>

          {error && <ErrorBanner message={error} onRetry={() => fetchTransactions(true)} />}

          {/* URL Synced KPI Cards */}
          <KpiFilterGrid
            transactions={transactions}
            availableCategories={availableCategories}
          />

          {transactions.length === 0 ? (
            <EmptyState
              icon="📊"
              title="No transactions logged yet"
              description="Upload a CSV statement or add records to unlock deep merchant analysis, category distribution, and timeline curves."
              actionLabel="Upload Bank CSV"
              actionHref="/upload"
            />
          ) : (
            <>
              {/* Highlight Stats Row */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "14px",
                  marginBottom: "20px",
                }}
              >
                <div className="card" style={{ padding: "18px" }}>
                  <span className="muted" style={{ fontSize: "0.8rem", textTransform: "uppercase" }}>
                    Top Expense Category
                  </span>
                  <div style={{ fontSize: "1.5rem", fontWeight: "700", color: "#38bdf8", margin: "6px 0" }}>
                    {topCategoryName}
                  </div>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary, #95a3b8)" }}>
                    {formatCurrencyINR(topCategoryAmount)} ({topCategoryPct}% of spend)
                  </span>
                </div>

                <div className="card" style={{ padding: "18px" }}>
                  <span className="muted" style={{ fontSize: "0.8rem", textTransform: "uppercase" }}>
                    Unique Merchants
                  </span>
                  <div style={{ fontSize: "1.5rem", fontWeight: "700", color: "#10b981", margin: "6px 0" }}>
                    {merchantStats.allCount} Merchants
                  </div>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary, #95a3b8)" }}>
                    Across {transactions.length} total entries
                  </span>
                </div>

                <div className="card" style={{ padding: "18px" }}>
                  <span className="muted" style={{ fontSize: "0.8rem", textTransform: "uppercase" }}>
                    Top Merchant Concentration
                  </span>
                  <div style={{ fontSize: "1.5rem", fontWeight: "700", color: "#f59e0b", margin: "6px 0" }}>
                    {merchantStats.topList.length > 0 ? merchantStats.topList[0].name : "N/A"}
                  </div>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary, #95a3b8)" }}>
                    {merchantStats.topList.length > 0
                      ? `${formatCurrencyINR(merchantStats.topList[0].amount)} (${merchantStats.topList[0].count} txs)`
                      : "-"}
                  </span>
                </div>

                <div className="card" style={{ padding: "18px" }}>
                  <span className="muted" style={{ fontSize: "0.8rem", textTransform: "uppercase" }}>
                    Total Cash Outflow
                  </span>
                  <div style={{ fontSize: "1.5rem", fontWeight: "700", color: "#f87171", margin: "6px 0" }}>
                    {formatCurrencyINR(categoryStats.totalExpense)}
                  </div>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary, #95a3b8)" }}>
                    Includes living expenses and EMIs
                  </span>
                </div>
              </div>

              {/* Main Charts: Donut Category Distribution + Monthly Trends */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))",
                  gap: "20px",
                  marginBottom: "20px",
                }}
              >
                {/* Donut Chart: Category Share */}
                <DonutChartCard
                  title="Category Expenditure Share"
                  subtitle="Proportional breakdown across spending buckets"
                  data={categoryStats.list}
                  nameKey="name"
                  valueKey="value"
                  centerValue={formatCurrencyINR(categoryStats.totalExpense)}
                  centerLabel="Total Outflow"
                  height={320}
                />

                {/* Monthly Cash Flow Trend */}
                <LineChartCard
                  title="Monthly Cash-Flow Pacing"
                  subtitle="Inflows vs. total expenditures and net savings"
                  data={monthlyTrends}
                  xKey="month"
                  lines={[
                    { key: "income", name: "Inflow / Income", stroke: "#10b981", strokeWidth: 2.5 },
                    { key: "expense", name: "Total Outflow", stroke: "#ef4444", strokeWidth: 2.5 },
                    { key: "net", name: "Net Cash Flow", stroke: "#38bdf8", strokeWidth: 2, strokeDasharray: "4 4" },
                  ]}
                  height={320}
                />
              </div>

              {/* Top Merchants Chart and Table */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))",
                  gap: "20px",
                  marginBottom: "24px",
                }}
              >
                {/* Horizontal Bar Chart for Merchants */}
                <BarChartCard
                  title="Top Merchants by Total Spend"
                  subtitle="Entities receiving the highest aggregate capital volume"
                  data={merchantStats.topList.map((m) => ({ name: m.name, amount: m.amount }))}
                  xKey="name"
                  bars={[{ key: "amount", name: "Spend Amount", fill: "#38bdf8" }]}
                  layout="vertical"
                  colorCells={true}
                  height={320}
                />

                {/* Ranked Merchants Table Card */}
                <div className="card" style={{ padding: "20px", borderRadius: "14px", background: "var(--bg-card, #101a2a)", border: "1px solid var(--border-card, #253246)" }}>
                  <h3 style={{ margin: "0 0 4px 0", fontSize: "1.1rem" }}>Ranked Merchant Roster</h3>
                  <p className="muted" style={{ margin: "0 0 16px 0", fontSize: "0.85rem" }}>
                    Summary of top counterparty transactions and exposure
                  </p>

                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid var(--border-subtle, #1f2e46)", textAlign: "left", color: "var(--text-secondary, #95a3b8)" }}>
                          <th style={{ padding: "8px 10px" }}>Merchant</th>
                          <th style={{ padding: "8px 10px" }}>Tx Count</th>
                          <th style={{ padding: "8px 10px" }}>Total Volume</th>
                          <th style={{ padding: "8px 10px" }}>Share</th>
                        </tr>
                      </thead>
                      <tbody>
                        {merchantStats.topList.map((m, idx) => {
                          const pct = merchantStats.totalSpend > 0 ? Math.round((m.amount / merchantStats.totalSpend) * 100) : 0;
                          return (
                            <tr key={idx} style={{ borderBottom: "1px solid rgba(255, 255, 255, 0.05)" }}>
                              <td style={{ padding: "10px", fontWeight: "600", color: "var(--text-primary, #e8edf6)" }}>
                                {m.name}
                              </td>
                              <td style={{ padding: "10px", color: "var(--text-secondary, #95a3b8)" }}>
                                {m.count} txs
                              </td>
                              <td style={{ padding: "10px", fontWeight: "600", color: "#38bdf8" }}>
                                {formatCurrencyINR(m.amount)}
                              </td>
                              <td style={{ padding: "10px" }}>
                                <span style={{ fontSize: "0.78rem", padding: "2px 8px", borderRadius: "10px", background: "rgba(56, 189, 248, 0.15)", color: "#38bdf8", fontWeight: "600" }}>
                                  {pct}%
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

export default SpendingBreakdown;
