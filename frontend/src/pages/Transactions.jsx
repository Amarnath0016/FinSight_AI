import { useState, useEffect, useCallback } from "react";
import Navbar from "../components/layout/Navbar";
import Sidebar from "../components/layout/Sidebar";
import EmptyState from "../components/ui/EmptyState";
import {
  getTransactionsPaged,
  updateTransaction,
  deleteTransaction,
  createTransaction,
} from "../services/api";

const CATEGORY_SUGGESTIONS = [
  "Food",
  "Groceries",
  "Transportation",
  "Entertainment",
  "Utilities",
  "Housing",
  "Shopping",
  "Healthcare",
  "Loans",
  "Travel",
  "Education",
  "Insurance",
  "Cash",
  "Investments",
  "Salary",
  "Freelance",
  "Interest",
  "Other",
];

const AUTO_SOURCE_TOOLTIPS = {
  user_rule: "Auto-categorized via your saved rule",
  rule: "Auto-categorized via keyword rule",
  ml: "Auto-categorized via ML model",
};

function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

function Transactions() {
  const [transactions, setTransactions] = useState([]);
  const [meta, setMeta] = useState({
    total: 0,
    page: 1,
    pages: 1,
    limit: 20,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState({ type: "", text: "" });

  // Filter and Sort states
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sortBy, setSortBy] = useState("date");
  const [order, setOrder] = useState("desc");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [deletingTransaction, setDeletingTransaction] = useState(null);
  const [modalSaving, setModalSaving] = useState(false);
  const [modalError, setModalError] = useState("");
  const [applyToSimilar, setApplyToSimilar] = useState(false);

  // Edit / Add Form State
  const [formData, setFormData] = useState({
    title: "",
    merchant: "",
    amount: "",
    type: "expense",
    category: "",
    date: new Date().toLocaleDateString("en-CA"),
  });

  const fetchTransactions = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = {
        page,
        limit,
        sortBy,
        order,
      };

      if (search.trim()) params.search = search.trim();
      if (type) params.type = type;
      if (category.trim()) params.category = category.trim();
      if (from) params.from = from;
      if (to) params.to = to;

      const result = await getTransactionsPaged(params);
      setTransactions(result.data || []);
      setMeta(result.meta || { total: 0, page: 1, pages: 1, limit });
    } catch (err) {
      setError(err.message || "Failed to load transactions.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, sortBy, order, search, type, category, from, to]);

  useEffect(() => {
    let ignore = false;
    Promise.resolve().then(() => {
      if (!ignore) {
        fetchTransactions();
      }
    });
    return () => {
      ignore = true;
    };
  }, [fetchTransactions]);

  // Handle Search Input Debounce / Enter
  function handleFilterSubmit(e) {
    if (e) e.preventDefault();
    setPage(1);
    fetchTransactions();
  }

  function handleClearFilters() {
    setSearch("");
    setType("");
    setCategory("");
    setFrom("");
    setTo("");
    setSortBy("date");
    setOrder("desc");
    setPage(1);
  }

  // Open Edit Modal
  function handleOpenEdit(tx) {
    setEditingTransaction(tx);
    setApplyToSimilar(false);
    setFormData({
      title: tx.title || "",
      merchant: tx.merchant || "",
      amount: String(tx.amount || ""),
      type: tx.type || "expense",
      category: tx.category || "",
      date: tx.date || new Date().toLocaleDateString("en-CA"),
    });
    setModalError("");
  }

  // Open Add Modal
  function handleOpenAdd() {
    setIsAddModalOpen(true);
    setApplyToSimilar(false);
    setFormData({
      title: "",
      merchant: "",
      amount: "",
      type: "expense",
      category: "",
      date: new Date().toLocaleDateString("en-CA"),
    });
    setModalError("");
  }

  // Save Edit
  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingTransaction) return;

    const amountNum = Number(formData.amount);
    if (!formData.title.trim() || isNaN(amountNum) || amountNum <= 0) {
      setModalError("Please provide a valid title and positive amount.");
      return;
    }

    try {
      setModalSaving(true);
      setModalError("");
      await updateTransaction(editingTransaction._id, {
        ...formData,
        amount: amountNum,
        ...(applyToSimilar ? { applyToSimilar: true } : {}),
      });

      setEditingTransaction(null);
      setApplyToSimilar(false);
      setActionMessage({ type: "success", text: "Transaction updated successfully." });
      setTimeout(() => setActionMessage({ type: "", text: "" }), 4000);
      await fetchTransactions();
    } catch (err) {
      setModalError(err.message || "Failed to update transaction.");
    } finally {
      setModalSaving(false);
    }
  }

  // Save Add
  async function handleSaveAdd(e) {
    e.preventDefault();
    const amountNum = Number(formData.amount);
    if (!formData.title.trim() || isNaN(amountNum) || amountNum <= 0) {
      setModalError("Please provide a valid title and positive amount.");
      return;
    }

    try {
      setModalSaving(true);
      setModalError("");
      await createTransaction({
        ...formData,
        amount: amountNum,
      });

      setIsAddModalOpen(false);
      setActionMessage({ type: "success", text: "Transaction added successfully." });
      setTimeout(() => setActionMessage({ type: "", text: "" }), 4000);
      setPage(1);
      await fetchTransactions();
    } catch (err) {
      setModalError(err.message || "Failed to add transaction.");
    } finally {
      setModalSaving(false);
    }
  }

  // Confirm Delete
  async function handleConfirmDelete() {
    if (!deletingTransaction) return;

    try {
      setModalSaving(true);
      await deleteTransaction(deletingTransaction._id);
      setDeletingTransaction(null);
      setActionMessage({ type: "success", text: "Transaction deleted successfully." });
      setTimeout(() => setActionMessage({ type: "", text: "" }), 4000);
      await fetchTransactions();
    } catch (err) {
      setActionMessage({ type: "error", text: err.message || "Failed to delete transaction." });
    } finally {
      setModalSaving(false);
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
              <p className="eyebrow">LEDGER & TRANSACTIONS</p>
              <h2>All Transactions</h2>
              <p className="muted">
                Search, filter, paginate, and manage your full financial record.
              </p>
            </div>

            <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <button
                type="button"
                className="primary-btn"
                onClick={handleOpenAdd}
                style={{ padding: "9px 18px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" }}
              >
                + Add Transaction
              </button>
            </div>
          </div>

          {actionMessage.text && (
            <div
              className={`panel ${actionMessage.type === "error" ? "error-banner" : "success-banner"}`}
              style={{
                marginBottom: "16px",
                padding: "12px 18px",
                borderLeft: actionMessage.type === "error" ? "4px solid #ef4444" : "4px solid #10b981",
              }}
            >
              {actionMessage.text}
            </div>
          )}

          {/* Filter Bar */}
          <div className="panel" style={{ marginBottom: "20px" }}>
            <form onSubmit={handleFilterSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                  Search
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Title, merchant, category..."
                    style={{ padding: "8px 12px", borderRadius: "6px" }}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                  Type
                  <select
                    value={type}
                    onChange={(e) => {
                      setType(e.target.value);
                      setPage(1);
                    }}
                    style={{ padding: "8px 12px", borderRadius: "6px" }}
                  >
                    <option value="">All Types</option>
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                    <option value="debt">Debt (Loan / EMI)</option>
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                  Category
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="e.g. Food, Utilities"
                    style={{ padding: "8px 12px", borderRadius: "6px" }}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                  From Date
                  <input
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    style={{ padding: "8px 12px", borderRadius: "6px" }}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                  To Date
                  <input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    style={{ padding: "8px 12px", borderRadius: "6px" }}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                  Sort By
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    style={{ padding: "8px 12px", borderRadius: "6px" }}
                  >
                    <option value="date">Date</option>
                    <option value="amount">Amount</option>
                    <option value="title">Title</option>
                    <option value="merchant">Merchant</option>
                    <option value="category">Category</option>
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                  Direction
                  <select
                    value={order}
                    onChange={(e) => setOrder(e.target.value)}
                    style={{ padding: "8px 12px", borderRadius: "6px" }}
                  >
                    <option value="desc">Descending (High to Low / Newest)</option>
                    <option value="asc">Ascending (Low to High / Oldest)</option>
                  </select>
                </label>
              </div>

              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="secondary-btn"
                  style={{ padding: "8px 16px", borderRadius: "6px", cursor: "pointer" }}
                >
                  Clear Filters
                </button>
                <button
                  type="submit"
                  className="primary-btn"
                  style={{ padding: "8px 18px", borderRadius: "6px", cursor: "pointer" }}
                >
                  Apply Filters
                </button>
              </div>
            </form>
          </div>

          {/* Transactions Table Section */}
          <section className="panel" style={{ padding: "0", overflow: "hidden" }}>
            <div
              style={{
                padding: "16px 20px",
                borderBottom: "1px solid var(--border, rgba(255,255,255,0.08))",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div>
                <h3 style={{ margin: 0 }}>Transaction Records</h3>
                <span className="muted" style={{ fontSize: "0.85rem" }}>
                  Showing {transactions.length} of {meta.total} records (Page {meta.page} of {meta.pages || 1})
                </span>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "0.85rem" }}>Rows per page:</span>
                <select
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value));
                    setPage(1);
                  }}
                  style={{ padding: "4px 8px", borderRadius: "4px" }}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            {loading && (
              <div style={{ padding: "40px", textAlign: "center" }}>
                <p>Loading transactions...</p>
              </div>
            )}

            {!loading && error && (
              <div style={{ padding: "30px", textAlign: "center", color: "#ef4444" }}>
                <p>{error}</p>
              </div>
            )}

            {!loading && !error && transactions.length === 0 && (
              !search && !type && !category && !from && !to ? (
                <div style={{ padding: "24px" }}>
                  <EmptyState
                    icon="📭"
                    title="No data yet"
                    description="No transactions recorded yet. Upload a bank statement CSV or add a transaction to populate your ledger."
                    actionLabel="Upload CSV"
                    actionHref="/upload"
                  />
                </div>
              ) : (
                <div style={{ padding: "50px 20px", textAlign: "center" }}>
                  <p className="muted" style={{ fontSize: "1.1rem" }}>
                    No transactions match your current search and filter criteria.
                  </p>
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="secondary-btn"
                    style={{ marginTop: "10px" }}
                  >
                    Reset Filters
                  </button>
                </div>
              )
            )}

            {!loading && !error && transactions.length > 0 && (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                  <thead>
                    <tr
                      style={{
                        background: "rgba(255, 255, 255, 0.03)",
                        borderBottom: "1px solid var(--border, rgba(255,255,255,0.08))",
                      }}
                    >
                      <th style={{ padding: "12px 16px", fontWeight: "600", fontSize: "0.85rem" }}>DATE</th>
                      <th style={{ padding: "12px 16px", fontWeight: "600", fontSize: "0.85rem" }}>TITLE</th>
                      <th style={{ padding: "12px 16px", fontWeight: "600", fontSize: "0.85rem" }}>MERCHANT</th>
                      <th style={{ padding: "12px 16px", fontWeight: "600", fontSize: "0.85rem" }}>CATEGORY</th>
                      <th style={{ padding: "12px 16px", fontWeight: "600", fontSize: "0.85rem" }}>TYPE</th>
                      <th style={{ padding: "12px 16px", fontWeight: "600", fontSize: "0.85rem", textAlign: "right" }}>AMOUNT</th>
                      <th style={{ padding: "12px 16px", fontWeight: "600", fontSize: "0.85rem", textAlign: "center" }}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((tx) => (
                      <tr
                        key={tx._id}
                        style={{
                          borderBottom: "1px solid var(--border, rgba(255,255,255,0.05))",
                        }}
                      >
                        <td style={{ padding: "12px 16px", fontSize: "0.9rem", whiteSpace: "nowrap" }}>{tx.date}</td>
                        <td style={{ padding: "12px 16px", fontSize: "0.95rem", fontWeight: "500" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                            <span>{tx.title}</span>
                            {tx.isAnomaly && (
                              <span
                                title={tx.anomalyReason || `Flagged as spending anomaly (Score: ${tx.anomalyScore || "N/A"})`}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  background: "rgba(239, 68, 68, 0.15)",
                                  color: "#ef4444",
                                  border: "1px solid rgba(239, 68, 68, 0.35)",
                                  padding: "2px 7px",
                                  borderRadius: "12px",
                                  fontSize: "0.75rem",
                                  fontWeight: "600",
                                  cursor: "help",
                                }}
                              >
                                ⚠️ Anomaly{tx.anomalyScore ? ` (${tx.anomalyScore})` : ""}
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px", fontSize: "0.9rem", color: "var(--muted, #9ca3af)" }}>
                          {tx.merchant || "—"}
                        </td>
                        <td style={{ padding: "12px 16px", fontSize: "0.9rem" }}>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                            <span
                              style={{
                                background: "rgba(255,255,255,0.06)",
                                padding: "3px 8px",
                                borderRadius: "4px",
                                fontSize: "0.8rem",
                              }}
                            >
                              {tx.category}
                            </span>
                            {["user_rule", "rule", "ml"].includes(tx.categorySource) && (
                              <span
                                title={
                                  tx.categorySource === "ml" && typeof tx.categoryConfidence === "number"
                                    ? `${AUTO_SOURCE_TOOLTIPS.ml} (${Math.round(tx.categoryConfidence * 100)}% confidence)`
                                    : AUTO_SOURCE_TOOLTIPS[tx.categorySource] || "Auto-categorized"
                                }
                                style={{
                                  padding: "2px 6px",
                                  borderRadius: "4px",
                                  fontSize: "0.7rem",
                                  fontWeight: "600",
                                  background: "rgba(56, 189, 248, 0.16)",
                                  color: "#38bdf8",
                                  border: "1px solid rgba(56, 189, 248, 0.35)",
                                  cursor: "help",
                                }}
                              >
                                Auto
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <span
                            style={{
                              padding: "3px 8px",
                              borderRadius: "4px",
                              fontSize: "0.75rem",
                              fontWeight: "600",
                              textTransform: "uppercase",
                              background:
                                tx.type === "income"
                                  ? "rgba(16, 185, 129, 0.15)"
                                  : tx.type === "debt"
                                  ? "rgba(245, 158, 11, 0.15)"
                                  : "rgba(239, 68, 68, 0.15)",
                              color:
                                tx.type === "income"
                                  ? "#10b981"
                                  : tx.type === "debt"
                                  ? "#f59e0b"
                                  : "#ef4444",
                            }}
                          >
                            {tx.type}
                          </span>
                        </td>
                        <td
                          style={{
                            padding: "12px 16px",
                            textAlign: "right",
                            fontWeight: "600",
                            fontSize: "0.95rem",
                            color:
                              tx.type === "income"
                                ? "#10b981"
                                : tx.type === "debt"
                                ? "#f59e0b"
                                : "#ef4444",
                          }}
                        >
                          {tx.type === "income" ? "+" : "-"}
                          {formatCurrency(Number(tx.amount))}
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "center", whiteSpace: "nowrap" }}>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(tx)}
                            style={{
                              padding: "4px 10px",
                              marginRight: "6px",
                              borderRadius: "4px",
                              border: "1px solid var(--border, rgba(255,255,255,0.2))",
                              background: "transparent",
                              color: "inherit",
                              cursor: "pointer",
                              fontSize: "0.8rem",
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTransaction(tx)}
                            style={{
                              padding: "4px 10px",
                              borderRadius: "4px",
                              border: "1px solid rgba(239, 68, 68, 0.3)",
                              background: "rgba(239, 68, 68, 0.1)",
                              color: "#ef4444",
                              cursor: "pointer",
                              fontSize: "0.8rem",
                            }}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            {!loading && meta.pages > 1 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "14px 20px",
                  borderTop: "1px solid var(--border, rgba(255,255,255,0.08))",
                  flexWrap: "wrap",
                  gap: "10px",
                }}
              >
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  style={{ opacity: page <= 1 ? 0.5 : 1, cursor: page <= 1 ? "not-allowed" : "pointer" }}
                >
                  ← Previous
                </button>

                <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                  {Array.from({ length: meta.pages }, (_, i) => i + 1)
                    .filter((p) => p === 1 || p === meta.pages || Math.abs(p - page) <= 2)
                    .map((p, idx, arr) => {
                      const showEllipsis = idx > 0 && p - arr[idx - 1] > 1;
                      return (
                        <span key={p} style={{ display: "inline-flex", alignItems: "center" }}>
                          {showEllipsis && <span style={{ padding: "0 4px", opacity: 0.5 }}>...</span>}
                          <button
                            type="button"
                            onClick={() => setPage(p)}
                            style={{
                              padding: "6px 12px",
                              borderRadius: "6px",
                              border: p === page ? "1px solid #10b981" : "1px solid var(--border, rgba(255,255,255,0.1))",
                              background: p === page ? "rgba(16, 185, 129, 0.2)" : "transparent",
                              color: p === page ? "#10b981" : "inherit",
                              fontWeight: p === page ? "600" : "normal",
                              cursor: "pointer",
                            }}
                          >
                            {p}
                          </button>
                        </span>
                      );
                    })}
                </div>

                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setPage((p) => Math.min(meta.pages, p + 1))}
                  disabled={page >= meta.pages}
                  style={{ opacity: page >= meta.pages ? 0.5 : 1, cursor: page >= meta.pages ? "not-allowed" : "pointer" }}
                >
                  Next →
                </button>
              </div>
            )}
          </section>

          {/* Edit or Add Transaction Modal */}
          {(editingTransaction || isAddModalOpen) && (
            <div
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: "rgba(0, 0, 0, 0.75)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 1000,
                padding: "20px",
              }}
            >
              <div
                className="panel"
                style={{
                  maxWidth: "500px",
                  width: "100%",
                  maxHeight: "90vh",
                  overflowY: "auto",
                  background: "var(--surface, #1e293b)",
                  borderRadius: "12px",
                  boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.5)",
                }}
              >
                <h3 style={{ marginTop: 0 }}>
                  {editingTransaction ? "Edit Transaction" : "Add New Transaction"}
                </h3>
                <p className="muted" style={{ fontSize: "0.9rem", marginTop: "-6px", marginBottom: "16px" }}>
                  {editingTransaction
                    ? "Modify transaction details. Changes are updated immediately."
                    : "Create a new record in your personal financial ledger."}
                </p>

                {modalError && (
                  <p style={{ color: "#ef4444", marginBottom: "14px" }}>
                    {modalError}
                  </p>
                )}

                <form
                  onSubmit={editingTransaction ? handleSaveEdit : handleSaveAdd}
                  style={{ display: "flex", flexDirection: "column", gap: "12px" }}
                >
                  <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                    Title *
                    <input
                      type="text"
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="e.g. Supermarket Groceries"
                      required
                      style={{ padding: "8px 12px", borderRadius: "6px" }}
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                    Merchant (optional)
                    <input
                      type="text"
                      value={formData.merchant}
                      onChange={(e) => setFormData({ ...formData, merchant: e.target.value })}
                      placeholder="e.g. Whole Foods, Amazon, HDFC Bank"
                      style={{ padding: "8px 12px", borderRadius: "6px" }}
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                    Amount (₹) *
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={formData.amount}
                      onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                      placeholder="e.g. 1500"
                      required
                      style={{ padding: "8px 12px", borderRadius: "6px" }}
                    />
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                    Type *
                    <select
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                      style={{ padding: "8px 12px", borderRadius: "6px" }}
                    >
                      <option value="expense">Expense</option>
                      <option value="income">Income</option>
                      <option value="debt">Debt (Loan / EMI)</option>
                    </select>
                  </label>

                  <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                    Category *
                    <input
                      type="text"
                      list="tx-category-suggestions"
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      placeholder="e.g. Food, Utilities, Loans"
                      required
                      style={{ padding: "8px 12px", borderRadius: "6px" }}
                    />
                    <datalist id="tx-category-suggestions">
                      {CATEGORY_SUGGESTIONS.map((cat) => (
                        <option key={cat} value={cat} />
                      ))}
                    </datalist>
                  </label>

                  {editingTransaction && (
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={applyToSimilar}
                        onChange={(e) => setApplyToSimilar(e.target.checked)}
                      />
                      <span>
                        Apply category to similar transactions ({editingTransaction.merchant || editingTransaction.title})
                      </span>
                    </label>
                  )}

                  <label style={{ display: "flex", flexDirection: "column", fontSize: "0.85rem", gap: "4px" }}>
                    Date *
                    <input
                      type="date"
                      value={formData.date}
                      onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                      required
                      style={{ padding: "8px 12px", borderRadius: "6px" }}
                    />
                  </label>

                  <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "14px" }}>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => {
                        setEditingTransaction(null);
                        setIsAddModalOpen(false);
                      }}
                      disabled={modalSaving}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="primary-btn"
                      disabled={modalSaving}
                      style={{ padding: "8px 20px" }}
                    >
                      {modalSaving ? "Saving..." : "Save"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Delete Confirmation Modal */}
          {deletingTransaction && (
            <div
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: "rgba(0, 0, 0, 0.75)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 1000,
                padding: "20px",
              }}
            >
              <div
                className="panel"
                style={{
                  maxWidth: "440px",
                  width: "100%",
                  background: "var(--surface, #1e293b)",
                  borderRadius: "12px",
                  padding: "24px",
                }}
              >
                <h3 style={{ marginTop: 0, color: "#ef4444" }}>Confirm Delete</h3>
                <p style={{ fontSize: "0.95rem" }}>
                  Are you sure you want to delete transaction:
                  <br />
                  <strong>"{deletingTransaction.title}"</strong> (
                  {formatCurrency(Number(deletingTransaction.amount))})?
                </p>
                <p className="muted" style={{ fontSize: "0.85rem" }}>
                  This action cannot be undone.
                </p>

                <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "20px" }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => setDeletingTransaction(null)}
                    disabled={modalSaving}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    disabled={modalSaving}
                    style={{
                      background: "#ef4444",
                      color: "white",
                      border: "none",
                      padding: "8px 16px",
                      borderRadius: "6px",
                      fontWeight: "600",
                      cursor: "pointer",
                    }}
                  >
                    {modalSaving ? "Deleting..." : "Delete Transaction"}
                  </button>
                </div>
              </div>
            </div>
          )}

          <footer className="dashboard-footer" style={{ marginTop: "30px" }}>
            FinSight AI · Personal Finance Intelligence Platform
            <span>Educational tracking tool — not financial advice</span>
          </footer>
        </section>
      </main>
    </div>
  );
}

export default Transactions;
