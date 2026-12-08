import FinancialHealthCard from "../components/dashboard/FinancialHealthCard";
import { calculateFinancialHealth } from "../utils/financialHealth.mjs";

import TransactionFilters from "../components/dashboard/TransactionFilters";
import CategoryExpenseChart from "../components/dashboard/CategoryExpenseChart";
import {
  filterTransactions,
  calculateFinancialSummary,
  getCategoryExpenseBreakdown,
  getUniqueCategories,
} from "../utils/financialAnalytics";


import { useEffect, useState } from "react";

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
  const [demoLoading, setDemoLoading] = useState(false);
  const [reportMonth, setReportMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [reportLoading, setReportLoading] = useState(false);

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
      const data = await getTransactions();
      const txList = Array.isArray(data) ? data : [];
      setTransactions(txList);
      if (txList.length === 0) {
        setApiHealthScore({ hasData: false, score: null, transactionCount: 0, components: [] });
        setHealthHistory([]);
        setSubscriptionsData(null);
        setBudgetPacingData(null);
        setSubscriptionsLoading(false);
        setBudgetPacingLoading(false);
      } else {
        const months = Array.from(
          new Set(
            txList
              .map((t) => (typeof t.date === "string" ? t.date.slice(0, 7) : ""))
              .filter((m) => /^\d{4}-\d{2}$/.test(m))
          )
        ).sort();
        if (months.length > 0 && !months.includes(reportMonth)) {
          setReportMonth(months[months.length - 1]);
        }
        loadSubscriptions();
        loadBudgetPacing();
        loadHealthScore();
      }
    } catch (error) {
      setTransactionsError(
        error.message || "Could not load transactions."
      );
    } finally {
      setTransactionsLoading(false);
    }
  }

  async function loadHealthScore() {
    try {
      const score = await getHealthScore();
      setApiHealthScore(score);
      if (typeof getHealthScoreHistory === "function") {
        const history = await getHealthScoreHistory().catch(() => []);
        setHealthHistory(Array.isArray(history) ? history : []);
      }
    } catch {
      // Fallback to local calculation if backend is unavailable
    }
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
    setActionError("");
    setReportLoading(true);
    try {
      await downloadMonthlyReport(reportMonth);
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

  async function loadBudgetPacing() {
    try {
      setBudgetPacingLoading(true);
      const [pacingRes, budgetsRes] = await Promise.all([
        getBudgetPacing().catch(() => null),
        getBudgets().catch(() => []),
      ]);
      setBudgetPacingData(pacingRes);
      setBudgetsList(budgetsRes || []);
    } catch (err) {
      console.warn("Failed to load budget pacing:", err.message);
    } finally {
      setBudgetPacingLoading(false);
    }
  }

  async function handleSaveBudget(category, monthlyLimit) {
    await saveBudget(category, monthlyLimit);
    await loadBudgetPacing();
    setIsBudgetModalOpen(false);
  }

  async function handleDeleteBudget(id) {
    await deleteBudget(id);
    await loadBudgetPacing();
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

  const filteredTransactions = filterTransactions(transactions, filters);

  const summary = calculateFinancialSummary(filteredTransactions);

  const categoryBreakdown =
    getCategoryExpenseBreakdown(filteredTransactions);

  const categories = getUniqueCategories(transactions);

  const hasTransactions = transactions.length > 0;
  const hasDemoData = transactions.some((tx) => Boolean(tx.isDemo));
  const hasHealthData =
    hasTransactions && apiHealthScore?.hasData !== false;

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { totalIncome, totalExpenses, netSavings, savingsRate } = summary;

  const formatCurrency = (amount) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount);

  const dashboardStats = [
    {
      label: "TOTAL INCOME",
      value: formatCurrency(totalIncome),
      note: "Based on recorded transactions",
      icon: "↗",
      tone: "green",
    },
    {
      label: "TOTAL EXPENSES",
      value: formatCurrency(totalExpenses),
      note: "Based on recorded transactions",
      icon: "↘",
      tone: "red",
    },
    {
      label: "NET SAVINGS",
      value: formatCurrency(netSavings),
      note: "Income minus expenses",
      icon: "₹",
      tone: "blue",
    },
    {
      label: "SAVINGS RATE",
      value: `${savingsRate.toFixed(2)}%`,
      note: "Savings as a percentage of income",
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
              {hasTransactions && (
                <>
                  <input
                    type="month"
                    aria-label="Report month"
                    value={reportMonth}
                    onChange={(e) => setReportMonth(e.target.value)}
                    className="no-print"
                    style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #2d3d54", background: "#0e1727", color: "#e2e8f0" }}
                  />
                  <button
                    type="button"
                    className="secondary-btn no-print"
                    onClick={handleDownloadReport}
                    disabled={reportLoading}
                    title="Download server-generated PDF monthly report"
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

          {hasTransactions && (
            <>
              <TransactionFilters
                search={filters.search}
                type={filters.type}
                category={filters.category}
                startDate={filters.startDate}
                endDate={filters.endDate}
                categories={categories}
                onChange={handleFilterChange}
                onClear={clearFilters}
                dateError={dateError}
              />

              <div className="stats-grid">
                {dashboardStats.map((stat) => (
                  <StatCard key={stat.label} {...stat} />
                ))}
              </div>

              {financialHealth && <FinancialHealthCard result={financialHealth} />}

              {hasHealthData && <HealthScoreTrendCard history={healthHistory} />}

              <section className="panel chart-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Income vs. expenses</h3>
                    <p className="muted">
                      Summary of your recorded transactions
                    </p>
                  </div>
                </div>

                <ExpenseChart transactions={filteredTransactions} />
              </section>

              <CategoryExpenseChart data={categoryBreakdown} />

              <BudgetPacingCard
                data={budgetPacingData}
                loading={budgetPacingLoading}
                onOpenBudgetModal={() => setIsBudgetModalOpen(true)}
              />

              <SubscriptionsCard
                data={subscriptionsData}
                loading={subscriptionsLoading}
              />
            </>
          )}

          <AddTransactionForm onTransactionAdded={loadTransactions} />

          {hasTransactions && (
            <section className="transactions-section">
              <h2>Recent Transactions</h2>
              <p className="muted">
                Showing {filteredTransactions.length} of {transactions.length} transactions
              </p>

              {transactionsLoading && <p>Loading transactions...</p>}

              {!transactionsLoading && transactionsError && (
                <ErrorBanner message={transactionsError} />
              )}

              {actionError && <ErrorBanner message={actionError} />}

              {!transactionsLoading &&
                !transactionsError &&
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
