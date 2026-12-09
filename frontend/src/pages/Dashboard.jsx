import FinancialHealthCard from "../components/dashboard/FinancialHealthCard";
import { calculateFinancialHealth } from "../utils/financialHealth.mjs";

import TransactionFilters from "../components/dashboard/TransactionFilters";
import CategoryExpenseChart from "../components/dashboard/CategoryExpenseChart";
import { useSearchParams } from "react-router-dom";
import {
  filterTransactions,
  calculateFinancialSummary,
  getCategoryExpenseBreakdown,
  getUniqueCategories,
  formatMonthLabel,
} from "../utils/financialAnalytics";


import { useEffect, useRef, useState } from "react";

import {
  checkBackendHealth,
  getTransactions,
  getHealthScore,
  getHealthScoreHistory,
  updateTransaction,
  deleteTransaction,
  getUserSubscriptions,
  getBudgetPacing,
  getBudgets,
  saveBudget,
  deleteBudget,
  loadDemoData,
  clearDemoData,
  downloadMonthlyReport,
} from "../services/api";

import Navbar from "../components/layout/Navbar";
import Sidebar from "../components/layout/Sidebar";
import StatCard from "../components/dashboard/StatCard";
import ExpenseChart from "../components/dashboard/ExpenseChart";
import HealthScoreTrendCard from "../components/dashboard/HealthScoreTrendCard";
import AddTransactionForm from "../components/dashboard/AddTransactionForm";
import SubscriptionsCard from "../components/dashboard/SubscriptionsCard";
import BudgetPacingCard from "../components/dashboard/BudgetPacingCard";
import BudgetModal from "../components/dashboard/BudgetModal";
import EmptyState from "../components/ui/EmptyState";
import ErrorBanner from "../components/ui/ErrorBanner";

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function getMonthBounds(ym) {
  if (!MONTH_REGEX.test(ym || "")) return { minDate: "", maxDate: "" };
  const [year, month] = ym.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    minDate: `${ym}-01`,
    maxDate: `${ym}-${String(lastDay).padStart(2, "0")}`,
  };
}

const emptyForm = {
  title: "",
  amount: "",
  type: "expense",
  category: "",
  date: new Date().toLocaleDateString("en-CA"),
};

function Dashboard() {
  const [backendStatus, setBackendStatus] = useState("Checking...");
  const [backendError, setBackendError] = useState("");

  const [transactions, setTransactions] = useState([]);
  const [transactionsLoading, setTransactionsLoading] = useState(true);
  const [transactionsError, setTransactionsError] = useState("");
  const [actionError, setActionError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [savingEdit, setSavingEdit] = useState(false);
  const [filters, setFilters] = useState({
    search: "",
    type: "all",
    category: "all",
    startDate: "",
    endDate: "",
  });

  // Industry Features: Subscriptions & Budget Pacing State
  const [subscriptionsData, setSubscriptionsData] = useState(null);
  const [subscriptionsLoading, setSubscriptionsLoading] = useState(true);
  const [budgetPacingData, setBudgetPacingData] = useState(null);
  const [budgetPacingLoading, setBudgetPacingLoading] = useState(true);
  const [budgetsList, setBudgetsList] = useState([]);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [apiHealthScore, setApiHealthScore] = useState(null);
  const [healthHistory, setHealthHistory] = useState([]);
  const [monthAnalyticsLoading, setMonthAnalyticsLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlMonthParam = searchParams.get("month") || "";
  const [selectedMonth, setSelectedMonth] = useState(() =>
    MONTH_REGEX.test(urlMonthParam) ? urlMonthParam : ""
  );
  const [reportLoading, setReportLoading] = useState(false);
  const monthAbortRef = useRef(null);
  const monthRequestSeqRef = useRef(0);

  const dateError =
    filters.startDate &&
    filters.endDate &&
    filters.startDate > filters.endDate
      ? "Start date must be on or before the end date."
      : "";

  useEffect(() => {
    checkBackendHealth()
      .then((data) => {
        setBackendStatus(
          data.success || data.status === "online"
            ? "Connected"
            : "Unavailable"
        );
      })
      .catch(() => {
        setBackendStatus("Unavailable");
        setBackendError("Could not connect to the backend.");
      });
  }, []);

  async function loadTransactions() {
    setTransactionsError("");

    try {
      const data = await getTransactions({ limit: "all" });
      const txList = Array.isArray(data) ? data : [];
      setTransactions(txList);
      if (txList.length === 0) {
        if (monthAbortRef.current) monthAbortRef.current.abort();
        monthRequestSeqRef.current += 1;
        setSelectedMonth("");
        setSearchParams(
          (prev) => {
            if (!prev.has("month")) return prev;
            const next = new URLSearchParams(prev);
            next.delete("month");
            return next;
          },
          { replace: true }
        );
        setApiHealthScore({ hasData: false, score: null, transactionCount: 0, components: [] });
        setHealthHistory([]);
        setSubscriptionsData(null);
        setBudgetPacingData(null);
        setSubscriptionsLoading(false);
        setBudgetPacingLoading(false);
        setMonthAnalyticsLoading(false);
      } else {
        const months = Array.from(
          new Set(
            txList
              .map((t) => (typeof t.date === "string" ? t.date.slice(0, 7) : ""))
              .filter((m) => MONTH_REGEX.test(m))
          )
        ).sort();

        const latestMonth = months.length > 0 ? months[months.length - 1] : "";
        const currentUrlMonth = searchParams.get("month") || "";
        const validUrlMonth = MONTH_REGEX.test(currentUrlMonth) ? currentUrlMonth : "";
        const validSelectedMonth = MONTH_REGEX.test(selectedMonth || "") ? selectedMonth : "";
        const activeMonth = validUrlMonth || validSelectedMonth || latestMonth;

        if (activeMonth && activeMonth !== selectedMonth) {
          setSelectedMonth(activeMonth);
        }
        if (activeMonth && currentUrlMonth !== activeMonth) {
          setSearchParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              next.set("month", activeMonth);
              return next;
            },
            { replace: true }
          );
        }

        loadSubscriptions();
        if (activeMonth) {
          loadMonthAnalytics(activeMonth);
        }
      }
    } catch (error) {
      setTransactionsError(
        error.message || "Could not load transactions."
      );
    } finally {
      setTransactionsLoading(false);
    }
  }

  async function loadMonthAnalytics(month) {
    if (!MONTH_REGEX.test(month || "")) return;

    if (monthAbortRef.current) {
      monthAbortRef.current.abort();
    }
    const controller = new AbortController();
    monthAbortRef.current = controller;
    const seq = ++monthRequestSeqRef.current;

    setMonthAnalyticsLoading(true);
    setBudgetPacingLoading(true);
    setApiHealthScore(null);
    setBudgetPacingData(null);

    try {
      const [score, history, pacingRes, budgetsRes] = await Promise.all([
        getHealthScore(month, { signal: controller.signal }).catch((err) => {
          if (err?.name === "AbortError") throw err;
          return undefined;
        }),
        typeof getHealthScoreHistory === "function"
          ? getHealthScoreHistory({ signal: controller.signal }).catch((err) => {
              if (err?.name === "AbortError") throw err;
              return [];
            })
          : Promise.resolve([]),
        getBudgetPacing(month, { signal: controller.signal }).catch((err) => {
          if (err?.name === "AbortError") throw err;
          return null;
        }),
        getBudgets({ signal: controller.signal }).catch((err) => {
          if (err?.name === "AbortError") throw err;
          return [];
        }),
      ]);

      if (seq !== monthRequestSeqRef.current || controller.signal.aborted) {
        return;
      }

      setApiHealthScore(score === undefined ? null : score);
      setHealthHistory(Array.isArray(history) ? history : []);
      setBudgetPacingData(pacingRes);
      setBudgetsList(budgetsRes || []);
    } catch (err) {
      if (err?.name === "AbortError" || seq !== monthRequestSeqRef.current) {
        return;
      }
    } finally {
      if (seq === monthRequestSeqRef.current) {
        setMonthAnalyticsLoading(false);
        setBudgetPacingLoading(false);
      }
    }
  }

  async function handleMonthChange(newMonth) {
    const trimmed = typeof newMonth === "string" ? newMonth.trim() : "";
    if (!MONTH_REGEX.test(trimmed)) {
      return;
    }
    setSelectedMonth(trimmed);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("month", trimmed);
        return next;
      },
      { replace: true }
    );
    setFilters((current) => ({
      ...current,
      startDate: "",
      endDate: "",
    }));
    await loadMonthAnalytics(trimmed);
  }

  async function handleLoadDemo() {
    setActionError("");
    setDemoLoading(true);
    try {
      await loadDemoData();
      await loadTransactions();
    } catch (err) {
      setActionError(err.message || "Could not load demo data.");
    } finally {
      setDemoLoading(false);
    }
  }

  async function handleClearDemo() {
    setActionError("");
    setDemoLoading(true);
    try {
      await clearDemoData();
      await loadTransactions();
    } catch (err) {
      setActionError(err.message || "Could not clear demo data.");
    } finally {
      setDemoLoading(false);
    }
  }

  async function handleDownloadReport() {
    if (!selectedMonth || !hasMonthTransactions) return;
    setActionError("");
    setReportLoading(true);
    try {
      await downloadMonthlyReport(selectedMonth);
    } catch (err) {
      setActionError(err.message || "Could not download monthly report.");
    } finally {
      setReportLoading(false);
    }
  }

  async function loadSubscriptions() {
    try {
      setSubscriptionsLoading(true);
      const res = await getUserSubscriptions();
      setSubscriptionsData(res);
    } catch (err) {
      console.warn("Failed to load subscriptions:", err.message);
    } finally {
      setSubscriptionsLoading(false);
    }
  }

  async function handleSaveBudget(category, monthlyLimit) {
    await saveBudget(category, monthlyLimit);
    if (selectedMonth) {
      await loadMonthAnalytics(selectedMonth);
    }
    setIsBudgetModalOpen(false);
  }

  async function handleDeleteBudget(id) {
    await deleteBudget(id);
    if (selectedMonth) {
      await loadMonthAnalytics(selectedMonth);
    }
  }

  function handleFilterChange(name, value) {
    setFilters((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function clearFilters() {
    setFilters({
      search: "",
      type: "all",
      category: "all",
      startDate: "",
      endDate: "",
    });
  }

  const monthPrefix = selectedMonth ? `${selectedMonth}-` : "";
  const monthScopedTransactions = selectedMonth
    ? transactions.filter(
        (tx) => typeof tx.date === "string" && tx.date.startsWith(monthPrefix)
      )
    : [];

  const filteredTransactions = filterTransactions(monthScopedTransactions, filters);

  const summary = calculateFinancialSummary(filteredTransactions);

  const categoryBreakdown =
    getCategoryExpenseBreakdown(filteredTransactions);

  const categories = getUniqueCategories(monthScopedTransactions);
  const { minDate, maxDate } = getMonthBounds(selectedMonth);

  const hasTransactions = transactions.length > 0;
  const hasMonthTransactions = Boolean(selectedMonth) && monthScopedTransactions.length > 0;
  const hasDemoData = transactions.some((tx) => Boolean(tx.isDemo));
  const hasHealthData =
    hasTransactions &&
    hasMonthTransactions &&
    !monthAnalyticsLoading &&
    apiHealthScore?.hasData !== false;

  const selectedMonthDisplay = selectedMonth
    ? formatMonthLabel(selectedMonth, "long")
    : "";

  const financialHealth = hasHealthData
    ? apiHealthScore ||
      (filteredTransactions.length > 0
        ? calculateFinancialHealth(filteredTransactions)
        : null)
    : null;

  useEffect(() => {
    Promise.resolve().then(() => {
      loadTransactions();
    });
    return () => {
      if (monthAbortRef.current) {
        monthAbortRef.current.abort();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!MONTH_REGEX.test(urlMonthParam) || urlMonthParam === selectedMonth) {
      return;
    }
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      setSelectedMonth(urlMonthParam);
      setFilters((current) => ({ ...current, startDate: "", endDate: "" }));
      if (transactions.length > 0) {
        loadMonthAnalytics(urlMonthParam);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlMonthParam]);

  const { totalIncome, totalExpenses, totalDebt, netSavings, savingsRate } = summary;

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount);

  const dashboardStats = hasMonthTransactions
    ? [
        {
          label: "TOTAL INCOME",
          value: formatCurrency(totalIncome),
          note: `Recorded income (${selectedMonthDisplay})`,
          icon: "↗",
          tone: "green",
        },
        {
          label: "TOTAL EXPENSES",
          value: formatCurrency(totalExpenses),
          note: `Recorded expenses (${selectedMonthDisplay})`,
          icon: "↘",
          tone: "red",
        },
        ...(totalDebt > 0
          ? [
              {
                label: "DEBT PAYMENTS",
                value: formatCurrency(totalDebt),
                note: `Debt & EMI payments (${selectedMonthDisplay})`,
                icon: "🏛",
                tone: "red",
              },
            ]
          : []),
        {
          label: "NET SAVINGS",
          value: formatCurrency(netSavings),
          note: `Income minus expenses and debt payments (${selectedMonthDisplay})`,
          icon: "₹",
          tone: "blue",
        },
        {
          label: "SAVINGS RATE",
          value: savingsRate === null ? "N/A" : `${savingsRate.toFixed(2)}%`,
          note:
            savingsRate === null
              ? `Requires recorded income (${selectedMonthDisplay})`
              : `Savings as a percentage of income (${selectedMonthDisplay})`,
          icon: "%",
          tone: "purple",
        },
      ]
    : [
        {
          label: "TOTAL INCOME",
          value: "-",
          note: `No data for ${selectedMonthDisplay}`,
          icon: "↗",
          tone: "green",
        },
        {
          label: "TOTAL EXPENSES",
          value: "-",
          note: `No data for ${selectedMonthDisplay}`,
          icon: "↘",
          tone: "red",
        },
        {
          label: "NET SAVINGS",
          value: "-",
          note: `No data for ${selectedMonthDisplay}`,
          icon: "₹",
          tone: "blue",
        },
        {
          label: "SAVINGS RATE",
          value: "N/A",
          note: `No data for ${selectedMonthDisplay}`,
          icon: "%",
          tone: "purple",
        },
      ];

  function startEditing(transaction) {
    setActionError("");
    setEditingId(transaction._id);
    setEditForm({
      title: transaction.title,
      amount: String(transaction.amount),
      type: transaction.type,
      category: transaction.category,
      date: transaction.date,
    });
  }

  async function saveEdit(event) {
    event.preventDefault();
    setActionError("");

    if (
      !editForm.title.trim() ||
      !editForm.category.trim() ||
      !editForm.date ||
      !Number.isFinite(Number(editForm.amount)) ||
      Number(editForm.amount) <= 0
    ) {
      setActionError("Enter a valid title, amount, category and date.");
      return;
    }

    try {
      setSavingEdit(true);

      await updateTransaction(editingId, {
        ...editForm,
        title: editForm.title.trim(),
        category: editForm.category.trim(),
        amount: Number(editForm.amount),
      });

      setEditingId(null);
      await loadTransactions();
    } catch (error) {
      setActionError(error.message || "Could not update transaction.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(transaction) {
    const confirmed = window.confirm(
      `Delete "${transaction.title}"? This cannot be undone.`
    );

    if (!confirmed) return;

    setActionError("");

    try {
      await deleteTransaction(transaction._id);

      if (editingId === transaction._id) {
        setEditingId(null);
      }

      await loadTransactions();
    } catch (error) {
      setActionError(error.message || "Could not delete transaction.");
    }
  }

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="main-panel">
        <Navbar />

        <section className="dashboard-content">
          <div className="welcome-row">
            <div>
              <p className="eyebrow">YOUR FINANCIAL OVERVIEW</p>
              <h2>Understand your money.</h2>
              <p className="muted">
                A clearer view of your income, spending, and savings.
              </p>
            </div>

            <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
              {hasTransactions && selectedMonth && (
                <>
                  <input
                    type="month"
                    aria-label="Select month"
                    value={selectedMonth}
                    onChange={(e) => handleMonthChange(e.target.value)}
                    placeholder="YYYY-MM"
                    pattern="\d{4}-(0[1-9]|1[0-2])"
                    className="no-print"
                    style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #2d3d54", background: "#0e1727", color: "#e2e8f0" }}
                  />
                  <button
                    type="button"
                    className="secondary-btn no-print"
                    onClick={handleDownloadReport}
                    disabled={reportLoading || !hasMonthTransactions}
                    title={
                      !hasMonthTransactions
                        ? `No data to report for ${selectedMonthDisplay}`
                        : `Download PDF report for ${selectedMonthDisplay}`
                    }
                  >
                    {reportLoading ? "Generating PDF..." : "Download report"}
                  </button>
                </>
              )}
              {hasDemoData && (
                <button
                  type="button"
                  className="secondary-btn no-print"
                  onClick={handleClearDemo}
                  disabled={demoLoading}
                >
                  {demoLoading ? "Clearing..." : "Clear demo data"}
                </button>
              )}
              <span className="demo-badge">{hasDemoData ? "DEMO DATA" : "LIVE DATA"}</span>
            </div>
          </div>

          <div className="backend-status">
            <strong>Backend API:</strong> {backendStatus}
            {backendError && <p role="alert">{backendError}</p>}
          </div>

          {!transactionsLoading && !transactionsError && !hasTransactions && (
            <EmptyState
              icon="📭"
              title="No data yet"
              description="No data yet. Upload a bank statement CSV to see your financial health"
              actionLabel="Upload CSV"
              actionHref="/upload"
            >
              <button
                type="button"
                className="secondary-btn"
                onClick={handleLoadDemo}
                disabled={demoLoading}
              >
                {demoLoading ? "Loading demo data..." : "Load demo data"}
              </button>
            </EmptyState>
          )}

          {hasTransactions && Boolean(selectedMonth) && (
            <>
              {hasMonthTransactions && (
                <TransactionFilters
                  search={filters.search}
                  type={filters.type}
                  category={filters.category}
                  startDate={filters.startDate}
                  endDate={filters.endDate}
                  minDate={minDate}
                  maxDate={maxDate}
                  categories={categories}
                  onChange={handleFilterChange}
                  onClear={clearFilters}
                  dateError={dateError}
                />
              )}

              <div className="stats-grid">
                {dashboardStats.map((stat) => (
                  <StatCard key={stat.label} {...stat} />
                ))}
              </div>

              {!hasMonthTransactions ? (
                <EmptyState
                  icon="📭"
                  title={`No transactions for ${selectedMonthDisplay}`}
                  description={`No transactions recorded for ${selectedMonthDisplay}. Pick another month or upload a CSV that includes this month.`}
                  actionLabel="Upload CSV"
                  actionHref="/upload"
                />
              ) : (
                <>
                  {monthAnalyticsLoading && (
                    <p className="muted" role="status">
                      Loading {selectedMonthDisplay} score &amp; budget pacing...
                    </p>
                  )}

                  {financialHealth && <FinancialHealthCard result={financialHealth} />}

                  {hasHealthData && <HealthScoreTrendCard history={healthHistory} />}

                  <section className="panel chart-panel">
                    <div className="panel-heading">
                      <div>
                        <h3>Income vs. expenses</h3>
                        <p className="muted">
                          Summary of your recorded transactions ({selectedMonthDisplay})
                        </p>
                      </div>
                    </div>

                    <ExpenseChart transactions={filteredTransactions} />
                  </section>

                  <CategoryExpenseChart data={categoryBreakdown} />

                  {!monthAnalyticsLoading && (
                    <BudgetPacingCard
                      data={budgetPacingData}
                      loading={budgetPacingLoading}
                      onOpenBudgetModal={() => setIsBudgetModalOpen(true)}
                    />
                  )}

                  <SubscriptionsCard
                    data={subscriptionsData}
                    loading={subscriptionsLoading}
                  />
                </>
              )}
            </>
          )}

          <AddTransactionForm onTransactionAdded={loadTransactions} />

          {hasTransactions && Boolean(selectedMonth) && (
            <section className="transactions-section">
              <h2>Recent Transactions</h2>
              <p className="muted">
                Showing {filteredTransactions.length} of {monthScopedTransactions.length} transactions for {selectedMonthDisplay}
              </p>

              {transactionsLoading && <p>Loading transactions...</p>}

              {!transactionsLoading && transactionsError && (
                <ErrorBanner message={transactionsError} />
              )}

              {actionError && <ErrorBanner message={actionError} />}

              {!transactionsLoading &&
                !transactionsError &&
                !hasMonthTransactions && (
                  <p className="muted">
                    No transactions recorded for {selectedMonthDisplay}. Pick another month or upload a CSV that includes this month.
                  </p>
                )}

              {!transactionsLoading &&
                !transactionsError &&
                hasMonthTransactions &&
                filteredTransactions.length === 0 && (
                  <EmptyState
                    icon="🔍"
                    title="No matching transactions"
                    description="No transactions match your current search and filter criteria. Try resetting or adjusting your filters."
                    actionLabel="Clear Filters"
                    onAction={clearFilters}
                  />
                )}

            {!transactionsLoading &&
              !transactionsError &&
              filteredTransactions.length > 0 && (
                <div className="transactions-list">
                  {filteredTransactions.map((transaction) => (
                    <div className="transaction-item" key={transaction._id}>
                      {editingId === transaction._id ? (
                        <form onSubmit={saveEdit} className="edit-transaction-form">
                          <label>
                            Title
                            <input
                              value={editForm.title}
                              onChange={(event) =>
                                setEditForm({
                                  ...editForm,
                                  title: event.target.value,
                                })
                              }
                              required
                            />
                          </label>

                          <label>
                            Amount (₹)
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={editForm.amount}
                              onChange={(event) =>
                                setEditForm({
                                  ...editForm,
                                  amount: event.target.value,
                                })
                              }
                              required
                            />
                          </label>

                          <label>
                            Type
                            <select
                              value={editForm.type}
                              onChange={(event) =>
                                setEditForm({
                                  ...editForm,
                                  type: event.target.value,
                                })
                              }
                            >
                              <option value="income">Income</option>
                              <option value="expense">Expense</option>
                            </select>
                          </label>

                          <label>
                            Category
                            <input
                              value={editForm.category}
                              onChange={(event) =>
                                setEditForm({
                                  ...editForm,
                                  category: event.target.value,
                                })
                              }
                              required
                            />
                          </label>

                          <label>
                            Date
                            <input
                              type="date"
                              value={editForm.date}
                              onChange={(event) =>
                                setEditForm({
                                  ...editForm,
                                  date: event.target.value,
                                })
                              }
                              required
                            />
                          </label>

                          <div className="transaction-actions">
                            <button type="submit" disabled={savingEdit}>
                              {savingEdit ? "Saving..." : "Save"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              disabled={savingEdit}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="transaction-details">
                            <h3>{transaction.title}</h3>
                            <p>
                              {transaction.category} · {transaction.date}
                            </p>
                          </div>

                          <strong
                            className={
                              transaction.type === "income"
                                ? "transaction-income"
                                : "transaction-expense"
                            }
                          >
                            {transaction.type === "income" ? "+" : "-"}
                            {formatCurrency(Number(transaction.amount))}
                          </strong>

                          <div className="transaction-actions">
                            <button
                              type="button"
                              onClick={() => startEditing(transaction)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(transaction)}
                            >
                              Delete
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {transactionsLoading && <p>Loading transactions...</p>}
          {!transactionsLoading && transactionsError && (
            <ErrorBanner message={transactionsError} />
          )}

          <section className="insight-panel">
            <div className="insight-symbol">✧</div>
            <div>
              <p className="eyebrow">FINSIGHT INSIGHT</p>
              <h3>Your financial story starts here.</h3>
              <p className="muted">
                Your totals are calculated from saved transactions. More
                advanced spending insights will be added in a later milestone.
              </p>
            </div>
          </section>

          <footer className="dashboard-footer">
            FinSight AI · Personal Finance Intelligence Platform
            <span>Educational tracking tool — not financial advice</span>
          </footer>

          <BudgetModal
            isOpen={isBudgetModalOpen}
            onClose={() => setIsBudgetModalOpen(false)}
            categories={categories}
            currentBudgets={budgetsList}
            onSaveBudget={handleSaveBudget}
            onDeleteBudget={handleDeleteBudget}
          />
        </section>
      </main>
    </div>
  );
}

export default Dashboard;
