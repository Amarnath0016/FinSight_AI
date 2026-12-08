import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/layout/Navbar";
import Sidebar from "../components/layout/Sidebar";
import EmptyState from "../components/ui/EmptyState";
import ErrorBanner from "../components/ui/ErrorBanner";
import { getGoals, createGoal, updateGoal, deleteGoal } from "../services/api";

function formatCurrency(val) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(val) || 0);
}

const STATUS_STYLES = {
  "On track": { bg: "rgba(16, 185, 129, 0.16)", color: "#34d399", border: "rgba(16, 185, 129, 0.35)" },
  Tight: { bg: "rgba(245, 158, 11, 0.16)", color: "#fbbf24", border: "rgba(245, 158, 11, 0.35)" },
  "Off track": { bg: "rgba(239, 68, 68, 0.16)", color: "#f87171", border: "rgba(239, 68, 68, 0.35)" },
};

function getDefaultTargetDate() {
  const d = new Date();
  d.setMonth(d.getMonth() + 6);
  return d.toISOString().slice(0, 10);
}

function Goals() {
  const [goals, setGoals] = useState([]);
  const [hasIncomeData, setHasIncomeData] = useState(false);
  const [averageMonthlySurplus, setAverageMonthlySurplus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState(null);
  const [form, setForm] = useState({
    name: "",
    targetAmount: "",
    savedSoFar: "0",
    targetDate: getDefaultTargetDate(),
  });

  const loadGoals = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await getGoals();
      setGoals(res.data || []);
      setHasIncomeData(Boolean(res.hasIncomeData));
      setAverageMonthlySurplus(res.averageMonthlySurplus ?? null);
    } catch (err) {
      setError(err.message || "Failed to load savings goals.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    Promise.resolve().then(() => {
      if (!ignore) {
        loadGoals();
      }
    });
    return () => {
      ignore = true;
    };
  }, [loadGoals]);

  function resetForm() {
    setEditingGoalId(null);
    setForm({
      name: "",
      targetAmount: "",
      savedSoFar: "0",
      targetDate: getDefaultTargetDate(),
    });
  }

  function startEdit(goal) {
    setEditingGoalId(goal._id);
    setForm({
      name: goal.name || "",
      targetAmount: String(goal.targetAmount || ""),
      savedSoFar: String(goal.savedSoFar ?? 0),
      targetDate: goal.targetDate || getDefaultTargetDate(),
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const payload = {
      name: form.name.trim(),
      targetAmount: Number(form.targetAmount),
      savedSoFar: Number(form.savedSoFar || 0),
      targetDate: form.targetDate,
    };

    if (!payload.name || !Number.isFinite(payload.targetAmount) || payload.targetAmount <= 0 || !payload.targetDate) {
      setError("Please enter a goal name, positive target amount, and target date.");
      return;
    }

    try {
      setSaving(true);
      if (editingGoalId) {
        await updateGoal(editingGoalId, payload);
      } else {
        await createGoal(payload);
      }
      resetForm();
      await loadGoals();
    } catch (err) {
      setError(err.message || "Could not save goal.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id) {
    try {
      setError("");
      await deleteGoal(id);
      if (editingGoalId === id) resetForm();
      await loadGoals();
    } catch (err) {
      setError(err.message || "Could not delete goal.");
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
              <p className="eyebrow">SAVINGS PLANNER</p>
              <h2>Savings Goals</h2>
              <p className="muted">
                Track target milestones and see whether your monthly cash-flow surplus keeps you on pace.
              </p>
            </div>
            <Link to="/" className="secondary-btn" style={{ textDecoration: "none", alignSelf: "flex-start" }}>
              ← Back to Dashboard
            </Link>
          </div>

          {error && <ErrorBanner message={error} onDismiss={() => setError("")} />}

          {/* Income / Surplus Status Banner */}
          {!loading && (
            <div
              className="panel"
              style={{
                marginTop: "1rem",
                marginBottom: "1.5rem",
                padding: "14px 18px",
                borderLeft: hasIncomeData ? "4px solid #10b981" : "4px solid #f59e0b",
              }}
            >
              {hasIncomeData ? (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <strong>Average Monthly Surplus:</strong>{" "}
                    <span style={{ color: averageMonthlySurplus > 0 ? "#34d399" : "#f87171", fontWeight: "700" }}>
                      {formatCurrency(averageMonthlySurplus)}/mo
                    </span>
                  </div>
                  <span className="muted" style={{ fontSize: "0.85rem" }}>
                    Calculated from your recorded income, expenses, and debt obligations.
                  </span>
                </div>
              ) : (
                <div>
                  <strong>Income data needed for surplus projections</strong>
                  <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.9rem" }}>
                    No income data found yet. Upload a bank statement CSV or add income transactions so we can compare your monthly surplus and estimate goal completion dates.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Create / Edit Goal Form */}
          <div className="panel" style={{ marginBottom: "1.5rem" }}>
            <h3 style={{ marginTop: 0 }}>
              {editingGoalId ? "Edit Savings Goal" : "Add New Goal"}
            </h3>
            <form
              onSubmit={handleSubmit}
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: "12px",
                alignItems: "end",
              }}
            >
              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "0.85rem" }}>
                Goal Name *
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Emergency Fund"
                  required
                  style={{ padding: "8px 12px", borderRadius: "6px" }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "0.85rem" }}>
                Target Amount (₹) *
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.targetAmount}
                  onChange={(e) => setForm({ ...form, targetAmount: e.target.value })}
                  placeholder="e.g. 200000"
                  required
                  style={{ padding: "8px 12px", borderRadius: "6px" }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "0.85rem" }}>
                Saved So Far (₹)
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={form.savedSoFar}
                  onChange={(e) => setForm({ ...form, savedSoFar: e.target.value })}
                  placeholder="0"
                  style={{ padding: "8px 12px", borderRadius: "6px" }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "0.85rem" }}>
                Target Date *
                <input
                  type="date"
                  value={form.targetDate}
                  onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
                  required
                  style={{ padding: "8px 12px", borderRadius: "6px" }}
                />
              </label>

              <div style={{ display: "flex", gap: "8px" }}>
                <button type="submit" className="primary-btn" disabled={saving} style={{ marginTop: 0 }}>
                  {saving ? "Saving..." : editingGoalId ? "Update Goal" : "Add Goal"}
                </button>
                {editingGoalId && (
                  <button type="button" className="secondary-btn" onClick={resetForm}>
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Goals List */}
          {loading ? (
            <p>Loading goals...</p>
          ) : goals.length === 0 ? (
            <EmptyState
              icon="🎯"
              title="No savings goals yet"
              description="Create a target goal above (such as an emergency fund or vacation) to track required monthly savings."
            />
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "16px" }}>
              {goals.map((goal) => {
                const badgeStyle = goal.status ? STATUS_STYLES[goal.status] : null;
                return (
                  <article className="panel" key={goal._id} style={{ padding: "18px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px", marginBottom: "10px" }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: "1.05rem" }}>{goal.name}</h3>
                        <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.82rem" }}>
                          Target date: {goal.targetDate}
                        </p>
                      </div>
                      {badgeStyle ? (
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: "12px",
                            fontSize: "0.75rem",
                            fontWeight: "700",
                            background: badgeStyle.bg,
                            color: badgeStyle.color,
                            border: `1px solid ${badgeStyle.border}`,
                          }}
                        >
                          {goal.status}
                        </span>
                      ) : (
                        <span
                          style={{
                            padding: "3px 10px",
                            borderRadius: "12px",
                            fontSize: "0.75rem",
                            fontWeight: "600",
                            background: "rgba(148, 163, 184, 0.15)",
                            color: "#94a3b8",
                          }}
                        >
                          Needs income data
                        </span>
                      )}
                    </div>

                    <div style={{ marginBottom: "10px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", marginBottom: "4px" }}>
                        <span>{formatCurrency(goal.savedSoFar)} saved</span>
                        <strong>{formatCurrency(goal.targetAmount)}</strong>
                      </div>
                      <div
                        style={{
                          width: "100%",
                          height: "8px",
                          background: "rgba(255,255,255,0.08)",
                          borderRadius: "999px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            width: `${goal.progressPercent || 0}%`,
                            height: "100%",
                            background: "#10b981",
                          }}
                        />
                      </div>
                    </div>

                    <div style={{ fontSize: "0.85rem", display: "flex", flexDirection: "column", gap: "4px", marginBottom: "12px" }}>
                      <div>
                        <span className="muted">Required monthly saving: </span>
                        <strong>{formatCurrency(goal.requiredMonthlySaving)}/mo</strong>
                      </div>
                      {goal.hasIncomeData ? (
                        <>
                          <div>
                            <span className="muted">Estimated completion: </span>
                            <strong>{goal.estimatedCompletionDate || "Not reachable with current surplus"}</strong>
                          </div>
                          {goal.statusNote && (
                            <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.8rem" }}>
                              {goal.statusNote}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="muted" style={{ margin: "4px 0 0", fontSize: "0.8rem" }}>
                          {goal.statusNote}
                        </p>
                      )}
                    </div>

                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        type="button"
                        className="secondary-btn"
                        onClick={() => startEdit(goal)}
                        style={{ padding: "5px 12px", fontSize: "0.8rem" }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(goal._id)}
                        style={{
                          padding: "5px 12px",
                          fontSize: "0.8rem",
                          borderRadius: "6px",
                          border: "1px solid rgba(239, 68, 68, 0.35)",
                          background: "rgba(239, 68, 68, 0.1)",
                          color: "#f87171",
                          cursor: "pointer",
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default Goals;
