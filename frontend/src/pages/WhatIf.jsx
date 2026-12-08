import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import Navbar from "../components/layout/Navbar";
import Sidebar from "../components/layout/Sidebar";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import Modal from "../components/ui/Modal";
import ErrorBanner from "../components/ui/ErrorBanner";
import {
  runSimulation,
  getSavedScenarios,
  saveScenario,
  deleteSavedScenario,
} from "../services/api";

function formatCurrency(val) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(val || 0);
}

function WhatIf() {
  const navigate = useNavigate();

  // State
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const [error, setError] = useState("");
  const [simulationData, setSimulationData] = useState(null);

  // Adjustments
  const [incomeMode, setIncomeMode] = useState("amount"); // "amount" | "percent"
  const [monthlyIncomeDelta, setMonthlyIncomeDelta] = useState(0);
  const [incomePercentChange, setIncomePercentChange] = useState(0);
  const [categoryAdjustments, setCategoryAdjustments] = useState({});
  const [additionalMonthlyExpense, setAdditionalMonthlyExpense] = useState(0);

  // Target Goal
  const [goalName, setGoalName] = useState("Emergency Reserve");
  const [goalAmount, setGoalAmount] = useState(100000);

  // Saved Scenarios
  const [savedScenarios, setSavedScenarios] = useState([]);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [saveScenarioName, setSaveScenarioName] = useState("");
  const [savingScenario, setSavingScenario] = useState(false);
  const [scenarioSuccessMsg, setScenarioSuccessMsg] = useState("");

  const debounceTimerRef = useRef(null);

  // Fetch initial baseline and saved scenarios
  useEffect(() => {
    async function init() {
      try {
        setLoading(true);
        setError("");
        const [simRes, scenariosRes] = await Promise.all([
          runSimulation({
            monthlyIncomeDelta: 0,
            incomePercentChange: 0,
            categoryAdjustments: {},
            additionalMonthlyExpense: 0,
            targetGoal: { name: "Emergency Reserve", targetAmount: 100000 },
          }),
          getSavedScenarios().catch(() => []),
        ]);

        setSimulationData(simRes);
        setSavedScenarios(scenariosRes || []);
      } catch (err) {
        setError(err.message || "Failed to initialize simulation baseline.");
      } finally {
        setLoading(false);
      }
    }

    init();
  }, []);

  // Debounced API simulation calculation
  const triggerSimulation = useCallback(
    (newAdjustments) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(async () => {
        try {
          setSimulating(true);
          const res = await runSimulation(newAdjustments);
          setSimulationData(res);
        } catch (err) {
          setError(err.message || "Simulation calculation failed.");
        } finally {
          setSimulating(false);
        }
      }, 250);
    },
    []
  );

  function handleCategorySliderChange(catName, percent) {
    const updated = {
      ...categoryAdjustments,
      [catName]: Number(percent),
    };
    setCategoryAdjustments(updated);

    triggerSimulation({
      monthlyIncomeDelta: incomeMode === "amount" ? monthlyIncomeDelta : 0,
      incomePercentChange: incomeMode === "percent" ? incomePercentChange : 0,
      categoryAdjustments: updated,
      additionalMonthlyExpense,
      targetGoal: { name: goalName, targetAmount: goalAmount },
    });
  }

  function handleIncomeChange(val, mode) {
    const num = Number(val) || 0;
    if (mode === "amount") {
      setMonthlyIncomeDelta(num);
      triggerSimulation({
        monthlyIncomeDelta: num,
        incomePercentChange: 0,
        categoryAdjustments,
        additionalMonthlyExpense,
        targetGoal: { name: goalName, targetAmount: goalAmount },
      });
    } else {
      setIncomePercentChange(num);
      triggerSimulation({
        monthlyIncomeDelta: 0,
        incomePercentChange: num,
        categoryAdjustments,
        additionalMonthlyExpense,
        targetGoal: { name: goalName, targetAmount: goalAmount },
      });
    }
  }

  function handleAddlExpenseChange(val) {
    const num = Math.max(0, Number(val) || 0);
    setAdditionalMonthlyExpense(num);
    triggerSimulation({
      monthlyIncomeDelta: incomeMode === "amount" ? monthlyIncomeDelta : 0,
      incomePercentChange: incomeMode === "percent" ? incomePercentChange : 0,
      categoryAdjustments,
      additionalMonthlyExpense: num,
      targetGoal: { name: goalName, targetAmount: goalAmount },
    });
  }

  function handleGoalChange(name, amount) {
    setGoalName(name);
    const amt = Math.max(0, Number(amount) || 0);
    setGoalAmount(amt);
    triggerSimulation({
      monthlyIncomeDelta: incomeMode === "amount" ? monthlyIncomeDelta : 0,
      incomePercentChange: incomeMode === "percent" ? incomePercentChange : 0,
      categoryAdjustments,
      additionalMonthlyExpense,
      targetGoal: { name, targetAmount: amt },
    });
  }

  // Presets
  function applyPreset(type) {
    let nextIncomeDelta = 0;
    let nextIncomePct = 0;
    let nextCatAdjustments = {};
    let nextAddlExpense = 0;

    const categories = simulationData?.categoryComparison || [];

    if (type === "frugal") {
      // Cut discretionary categories by 20% to 30%
      categories.forEach((c) => {
        const lower = c.category.toLowerCase();
        if (
          lower.includes("food") ||
          lower.includes("dining") ||
          lower.includes("restaurant") ||
          lower.includes("shopping") ||
          lower.includes("entertainment")
        ) {
          nextCatAdjustments[c.category] = -25;
        }
      });
    } else if (type === "raise") {
      nextIncomePct = 15;
      setIncomeMode("percent");
    } else if (type === "emi") {
      nextAddlExpense = 10000;
    } else if (type === "reset") {
      setIncomeMode("amount");
    }

    setMonthlyIncomeDelta(nextIncomeDelta);
    setIncomePercentChange(nextIncomePct);
    setCategoryAdjustments(nextCatAdjustments);
    setAdditionalMonthlyExpense(nextAddlExpense);

    triggerSimulation({
      monthlyIncomeDelta: nextIncomeDelta,
      incomePercentChange: nextIncomePct,
      categoryAdjustments: nextCatAdjustments,
      additionalMonthlyExpense: nextAddlExpense,
      targetGoal: { name: goalName, targetAmount: goalAmount },
    });
  }

  // Save Scenario
  async function handleSaveScenario(e) {
    e.preventDefault();
    if (!saveScenarioName.trim()) return;

    try {
      setSavingScenario(true);
      setError("");
      const outcome = {
        baselineIncome: simulationData.baseline.monthlyIncome,
        simulatedIncome: simulationData.simulated.monthlyIncome,
        baselineExpenses: simulationData.baseline.monthlyExpenses,
        simulatedExpenses: simulationData.simulated.monthlyExpenses,
        baselineSavings: simulationData.baseline.monthlySavings,
        simulatedSavings: simulationData.simulated.monthlySavings,
        baselineSavingsRate: simulationData.baseline.savingsRate,
        simulatedSavingsRate: simulationData.simulated.savingsRate,
        baselineScore: simulationData.baseline.health?.score ?? null,
        simulatedScore: simulationData.simulated.health?.score ?? null,
        annualDelta: simulationData.deltas.annualSavings,
        monthsToGoalBase: simulationData.goalFeasibility?.monthsToGoalBase ?? null,
        monthsToGoalSim: simulationData.goalFeasibility?.monthsToGoalSim ?? null,
      };

      const res = await saveScenario({
        name: saveScenarioName.trim(),
        adjustments: {
          monthlyIncomeDelta,
          incomePercentChange,
          categoryAdjustments,
          additionalMonthlyExpense,
          targetGoal: { name: goalName, targetAmount: goalAmount },
        },
        simulatedOutcome: outcome,
      });

      if (res.scenario) {
        setSavedScenarios((prev) => [res.scenario, ...prev]);
        setScenarioSuccessMsg(`Scenario "${saveScenarioName}" saved successfully!`);
        setTimeout(() => setScenarioSuccessMsg(""), 3500);
        setSaveScenarioName("");
        setShowSavedModal(false);
      }
    } catch (err) {
      setError(err.message || "Failed to save scenario.");
    } finally {
      setSavingScenario(false);
    }
  }

  async function handleDeleteSavedScenario(id) {
    if (!window.confirm("Delete this saved scenario?")) return;
    try {
      await deleteSavedScenario(id);
      setSavedScenarios((prev) => prev.filter((s) => s._id !== id));
    } catch (err) {
      setError(err.message || "Failed to delete scenario.");
    }
  }

  function handleLoadSavedScenario(sc) {
    const adj = sc.adjustments || {};
    setMonthlyIncomeDelta(adj.monthlyIncomeDelta || 0);
    setIncomePercentChange(adj.incomePercentChange || 0);
    if (adj.incomePercentChange) {
      setIncomeMode("percent");
    } else {
      setIncomeMode("amount");
    }
    const catMap = adj.categoryAdjustments
      ? adj.categoryAdjustments instanceof Map
        ? Object.fromEntries(adj.categoryAdjustments)
        : adj.categoryAdjustments
      : {};
    setCategoryAdjustments(catMap);
    setAdditionalMonthlyExpense(adj.additionalMonthlyExpense || 0);
    if (adj.targetGoal) {
      setGoalName(adj.targetGoal.name || "Emergency Reserve");
      setGoalAmount(adj.targetGoal.targetAmount || 100000);
    }

    triggerSimulation(adj);
    setScenarioSuccessMsg(`Loaded scenario: "${sc.name}"`);
    setTimeout(() => setScenarioSuccessMsg(""), 3000);
  }

  function handleAskCopilotAboutScenario() {
    if (!simulationData) return;
    const { baseline, simulated, deltas, goalFeasibility, riskComparison, clusterComparison } = simulationData;

    const baseRiskTier =
      riskComparison?.baseline?.predicted_class ||
      ((baseline?.savingsRate ?? 0) >= 25 ? "Low" : (baseline?.savingsRate ?? 0) >= 10 ? "Medium" : "High");
    const simRiskTier =
      riskComparison?.simulated?.predicted_class ||
      ((simulated?.savingsRate ?? 0) >= 25 ? "Low" : (simulated?.savingsRate ?? 0) >= 10 ? "Medium" : "High");

    const baseCluster = clusterComparison?.baseline?.cluster_name || "Balanced Spender";
    const simCluster = clusterComparison?.simulated?.cluster_name || "Balanced Spender";

    const promptText =
      `Please explain the impact of this What-If financial change:\n` +
      `• CURRENT / BASELINE STATE:\n` +
      `  - Monthly Income: ${formatCurrency(baseline.monthlyIncome)}\n` +
      `  - Monthly Expenses: ${formatCurrency(baseline.monthlyExpenses)}\n` +
      `  - Net Monthly Savings: ${formatCurrency(baseline.monthlySavings)} (${baseline.savingsRate}% savings rate)\n` +
      `  - Health Score: ${baseline.health?.score ?? "—"}/100\n` +
      `  - Financial Risk Tier: ${baseRiskTier} Risk${riskComparison?.isEstimated ? " (Estimated)" : " (ML Classified)"}\n` +
      `  - Behavioral Cluster: ${baseCluster}\n\n` +
      `• SIMULATED / WHAT-IF STATE:\n` +
      `  - Monthly Income: ${formatCurrency(simulated.monthlyIncome)} (${deltas.income >= 0 ? "+" : ""}${formatCurrency(deltas.income)})\n` +
      `  - Monthly Expenses: ${formatCurrency(simulated.monthlyExpenses)} (${deltas.expenses >= 0 ? "+" : ""}${formatCurrency(deltas.expenses)})\n` +
      `  - Net Monthly Savings: ${formatCurrency(simulated.monthlySavings)} (${deltas.savings >= 0 ? "+" : ""}${formatCurrency(deltas.savings)}/mo, ${simulated.savingsRate}% rate)\n` +
      `  - Health Score: ${simulated.health?.score ?? "—"}/100\n` +
      `  - Financial Risk Tier: ${simRiskTier} Risk${riskComparison?.isEstimated ? " (Estimated)" : " (ML Classified)"}\n` +
      `  - Behavioral Cluster: ${simCluster}\n\n` +
      `• 3-MONTH PROJECTED OUTFLOW COMPARISON:\n` +
      forecast3MonthData.map((f) => `  - ${f.month}: Current ${formatCurrency(f.Baseline)} → Simulated ${formatCurrency(f.Simulated)} (${f.deltaExpense >= 0 ? "+" : ""}${formatCurrency(f.deltaExpense)})`).join("\n") + "\n\n" +
      `• ANNUAL SURPLUS DELTA: ${deltas.annualSavings >= 0 ? "+" : ""}${formatCurrency(deltas.annualSavings)}/year\n` +
      (goalFeasibility
        ? `• TARGET GOAL (${goalFeasibility.name}): Reached in ${goalFeasibility.monthsToGoalSim ? `${goalFeasibility.monthsToGoalSim} months` : "Unreachable"}` +
          (goalFeasibility.monthsSaved ? ` (accelerated by ${goalFeasibility.monthsSaved} months)` : "") + "\n"
        : "") +
      `What are the strategic advantages, potential risks, and recommendations to achieve this?`;

    navigate("/copilot", { state: { initialPrompt: promptText } });
  }

  const baseline = simulationData?.baseline;
  const simulated = simulationData?.simulated;
  const deltas = simulationData?.deltas;
  const hasSimData = Boolean(
    simulationData &&
      simulationData.hasData !== false &&
      baseline?.hasData !== false &&
      simulated
  );
  const categoryComparison = simulationData?.categoryComparison || [];
  const goal = simulationData?.goalFeasibility;
  const insights = simulationData?.insights || [];
  const riskComparison = simulationData?.riskComparison;
  const clusterComparison = simulationData?.clusterComparison;
  const forecastComparison = simulationData?.forecastComparison;

  const isRiskEstimated = Boolean(riskComparison?.isEstimated);
  const isForecastEstimated = Boolean(forecastComparison?.isEstimated);
  const isClusterEstimated = Boolean(clusterComparison?.isEstimated);

  const getRiskMeta = (predClass) => {
    const c = String(predClass || "").toLowerCase();
    if (c === "low") {
      return { tier: "Low Risk", color: "#10b981", bg: "rgba(16, 185, 129, 0.15)", desc: "Solid liquidity reserve & low distress vulnerability" };
    }
    if (c === "high") {
      return { tier: "High Risk", color: "#ef4444", bg: "rgba(239, 68, 68, 0.15)", desc: "Elevated financial vulnerability to expenditure shocks" };
    }
    return { tier: "Medium Risk", color: "#f59e0b", bg: "rgba(245, 158, 11, 0.15)", desc: "Moderate cash-flow cushion & solvency buffer" };
  };

  const baseRiskClass =
    riskComparison?.baseline?.predicted_class ||
    ((baseline?.savingsRate ?? 0) >= 25 ? "Low" : (baseline?.savingsRate ?? 0) >= 10 ? "Medium" : "High");
  const simRiskClass =
    riskComparison?.simulated?.predicted_class ||
    ((simulated?.savingsRate ?? 0) >= 25 ? "Low" : (simulated?.savingsRate ?? 0) >= 10 ? "Medium" : "High");

  const baseRisk = getRiskMeta(baseRiskClass);
  const simRisk = getRiskMeta(simRiskClass);

  // 3-Month Spending Forecast Comparison
  const forecast3MonthData =
    forecastComparison?.comparison && forecastComparison.comparison.length > 0
      ? forecastComparison.comparison.map((pt) => ({
          month: pt.month,
          Baseline: Number(pt.baselineExpense ?? pt.Baseline ?? 0),
          Simulated: Number(pt.simulatedExpense ?? pt.Simulated ?? 0),
          deltaExpense: Number(
            pt.deltaExpense !== undefined
              ? pt.deltaExpense
              : (Number(pt.simulatedExpense ?? pt.Baseline ?? 0) - Number(pt.baselineExpense ?? pt.Baseline ?? 0))
          ),
        }))
      : baseline && simulated
      ? [
          { month: "Month +1", Baseline: baseline.monthlyExpenses, Simulated: simulated.monthlyExpenses, deltaExpense: simulated.monthlyExpenses - baseline.monthlyExpenses },
          { month: "Month +2", Baseline: Math.round(baseline.monthlyExpenses * 1.01), Simulated: Math.round(simulated.monthlyExpenses * 1.005), deltaExpense: Math.round(simulated.monthlyExpenses * 1.005 - baseline.monthlyExpenses * 1.01) },
          { month: "Month +3", Baseline: Math.round(baseline.monthlyExpenses * 1.02), Simulated: Math.round(simulated.monthlyExpenses * 1.01), deltaExpense: Math.round(simulated.monthlyExpenses * 1.01 - baseline.monthlyExpenses * 1.02) },
        ]
      : [];

  // Cluster Persona Comparison
  const getPersona = (clusterName, rate) => {
    if (clusterName) {
      const c = String(clusterName).toLowerCase();
      if (c.includes("disciplined") || c.includes("saver")) {
        return { label: clusterName, color: "#10b981", tag: "Wealth Builder" };
      }
      if (c.includes("high-outflow") || c.includes("outflow")) {
        return { label: clusterName, color: "#f59e0b", tag: "Needs Cushion" };
      }
      return { label: clusterName, color: "#38bdf8", tag: "Prudent Steward" };
    }
    if (rate >= 30) return { label: "Disciplined Wealth Builder", color: "#10b981" };
    if (rate >= 15) return { label: "Moderate Balanced Spender", color: "#38bdf8" };
    if (rate >= 0) return { label: "Tight Margin Spender", color: "#f59e0b" };
    return { label: "Deficit Spender", color: "#ef4444" };
  };

  const basePersona = getPersona(
    clusterComparison?.baseline?.cluster_name,
    baseline?.savingsRate || 0
  );
  const simPersona = getPersona(
    clusterComparison?.simulated?.cluster_name,
    simulated?.savingsRate || 0
  );

  const clusterComparisonData = baseline && simulated
    ? [
        { metric: "Savings Rate (%)", Baseline: Math.max(0, baseline.savingsRate), Simulated: Math.max(0, simulated.savingsRate) },
        { metric: "Health Score (pts)", Baseline: baseline.health?.score || 50, Simulated: simulated.health?.score || 50 },
        { metric: "Surplus Ratio (%)", Baseline: Math.min(100, Math.max(0, Math.round((baseline.monthlySavings / (baseline.monthlyIncome || 1)) * 100))), Simulated: Math.min(100, Math.max(0, Math.round((simulated.monthlySavings / (simulated.monthlyIncome || 1)) * 100))) },
      ]
    : [];

  // Recharts Comparison Data
  const comparisonChartData = baseline && simulated
    ? [
        {
          metric: "Income",
          Baseline: baseline.monthlyIncome,
          Simulated: simulated.monthlyIncome,
        },
        {
          metric: "Expenses",
          Baseline: baseline.monthlyExpenses,
          Simulated: simulated.monthlyExpenses,
        },
        {
          metric: "Net Savings",
          Baseline: Math.max(0, baseline.monthlySavings),
          Simulated: Math.max(0, simulated.monthlySavings),
        },
      ]
    : [];

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="main-panel">
        <Navbar />

        <section className="dashboard-content">
          {/* Header & Presets */}
          <div className="welcome-row">
            <div>
              <p className="eyebrow">PREDICTIVE INTELLIGENCE & EXPERIMENTATION</p>
              <h2>What-If Financial Simulator</h2>
              <p className="muted">
                Model hypothetical raises, category spending reductions, and new loans. Real transaction records remain completely unchanged.
              </p>
            </div>

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setShowSavedModal(true)}
                disabled={!hasSimData}
              >
                💾 Save Scenario
              </button>

              <Button
                variant="primary"
                onClick={handleAskCopilotAboutScenario}
                disabled={!hasSimData}
              >
                ✧ Ask Copilot to explain this change
              </Button>
            </div>
          </div>

          {/* Quick Preset Buttons */}
          {hasSimData && (
          <div
            style={{
              display: "flex",
              gap: "8px",
              flexWrap: "wrap",
              margin: "12px 0 24px",
              padding: "12px 16px",
              backgroundColor: "rgba(18, 28, 45, 0.7)",
              borderRadius: "12px",
              border: "1px solid #1f2e46",
              alignItems: "center",
            }}
          >
            <span style={{ fontSize: "12px", color: "#94a3b8", fontWeight: 600 }}>QUICK PRESETS:</span>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyPreset("frugal")}
              title="Cut dining & shopping by 25%"
            >
              🌿 Frugal Month (-25% Dining & Shopping)
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyPreset("raise")}
              title="Add 15% salary hike"
            >
              🚀 Career Boost (+15% Income)
            </button>
            <button
              type="button"
              className="chip-btn"
              onClick={() => applyPreset("emi")}
              title="Simulate adding ₹10,000 monthly EMI"
            >
              🚗 New Car EMI (+₹10,000 Outflow)
            </button>
            <button
              type="button"
              className="chip-btn danger"
              onClick={() => applyPreset("reset")}
              title="Reset all adjustments to 0"
            >
              ↺ Reset to Baseline
            </button>

            {simulating && (
              <span style={{ fontSize: "12px", color: "#60a5fa", marginLeft: "auto" }}>
                Calculating simulation...
              </span>
            )}
          </div>
          )}

          {scenarioSuccessMsg && (
            <div
              style={{
                backgroundColor: "rgba(16, 185, 129, 0.15)",
                border: "1px solid #10b981",
                color: "#6ee7b7",
                padding: "10px 16px",
                borderRadius: "8px",
                marginBottom: "16px",
                fontSize: "14px",
              }}
            >
              ✓ {scenarioSuccessMsg}
            </div>
          )}

          {error && (
            <ErrorBanner message={error} onDismiss={() => setError("")} style={{ marginBottom: "16px" }} />
          )}

          {loading ? (
            <div style={{ padding: "64px 0", textAlign: "center", color: "#94a3b8" }}>
              <p>Loading historical financial baseline...</p>
            </div>
          ) : !hasSimData ? (
            <EmptyState
              icon="🔮"
              title="No data yet"
              description="No data yet. Upload a bank statement CSV to build your baseline before running What-If simulations."
              actionLabel="Upload CSV"
              actionHref="/upload"
            />
          ) : (
            <>
              {/* Top Delta Metric Summary Cards */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "12px", marginBottom: "24px" }}>
                {/* Monthly Income Card */}
                <div className="stat-card">
                  <span className="stat-label">MONTHLY INCOME</span>
                  <strong className="stat-value">{formatCurrency(simulated?.monthlyIncome)}</strong>
                  <div style={{ fontSize: "12px", marginTop: "4px" }}>
                    <span className="muted">Base: {formatCurrency(baseline?.monthlyIncome)} </span>
                    {deltas?.income !== 0 && (
                      <span style={{ color: deltas?.income > 0 ? "#34d399" : "#f87171", fontWeight: 600 }}>
                        ({deltas?.income > 0 ? `+${formatCurrency(deltas?.income)}` : `-${formatCurrency(Math.abs(deltas?.income))}`})
                      </span>
                    )}
                  </div>
                </div>

                {/* Monthly Expenses Card */}
                <div className="stat-card">
                  <span className="stat-label">MONTHLY EXPENSES</span>
                  <strong className="stat-value">{formatCurrency(simulated?.monthlyExpenses)}</strong>
                  <div style={{ fontSize: "12px", marginTop: "4px" }}>
                    <span className="muted">Base: {formatCurrency(baseline?.monthlyExpenses)} </span>
                    {deltas?.expenses !== 0 && (
                      <span style={{ color: deltas?.expenses < 0 ? "#34d399" : "#f87171", fontWeight: 600 }}>
                        ({deltas?.expenses < 0 ? `Saves ${formatCurrency(Math.abs(deltas?.expenses))}` : `+${formatCurrency(deltas?.expenses)}`})
                      </span>
                    )}
                  </div>
                </div>

                {/* Net Monthly Savings Card */}
                <div className="stat-card">
                  <span className="stat-label">NET MONTHLY SURPLUS</span>
                  <strong
                    className="stat-value"
                    style={{ color: simulated?.monthlySavings >= 0 ? "#34d399" : "#f87171" }}
                  >
                    {formatCurrency(simulated?.monthlySavings)}
                  </strong>
                  <div style={{ fontSize: "12px", marginTop: "4px" }}>
                    <span className="muted">Rate: {simulated?.savingsRate}% </span>
                    {deltas?.savingsRate !== 0 && (
                      <span style={{ color: deltas?.savingsRate > 0 ? "#34d399" : "#f87171", fontWeight: 600 }}>
                        ({deltas?.savingsRate > 0 ? `+${deltas?.savingsRate}%` : `${deltas?.savingsRate}%`})
                      </span>
                    )}
                  </div>
                </div>

                {/* Health Score Card */}
                <div className="stat-card">
                  <span className="stat-label">HEALTH SCORE</span>
                  <strong className="stat-value" style={{ color: "#60a5fa" }}>
                    {simulated?.health?.score ?? "—"}/100
                  </strong>
                  <div style={{ fontSize: "12px", marginTop: "4px" }}>
                    <span className="muted">Base: {baseline?.health?.score ?? "—"} </span>
                    {deltas?.score !== null && deltas?.score !== 0 && (
                      <span style={{ color: deltas?.score > 0 ? "#34d399" : "#f87171", fontWeight: 600 }}>
                        ({deltas?.score > 0 ? `+${deltas?.score} pts` : `${deltas?.score} pts`})
                      </span>
                    )}
                  </div>
                </div>

                {/* Annual Impact Card */}
                <div className="stat-card">
                  <span className="stat-label">1-YEAR SURPLUS GAIN</span>
                  <strong
                    className="stat-value"
                    style={{ color: deltas?.annualSavings >= 0 ? "#34d399" : "#f87171" }}
                  >
                    {deltas?.annualSavings >= 0 ? `+${formatCurrency(deltas?.annualSavings)}` : `-${formatCurrency(Math.abs(deltas?.annualSavings))}`}
                  </strong>
                  <div style={{ fontSize: "12px", marginTop: "4px" }}>
                    <span className="muted">Annual projection</span>
                  </div>
                </div>
              </div>

              <div className="whatif-main-grid">
              {/* Left Column: Interactive Adjustment Controls */}
              <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                {/* Income Adjustment Card */}
                <div className="card" style={{ padding: "20px" }}>
                  <h3 style={{ fontSize: "16px", marginBottom: "8px", color: "#f1f5fb" }}>
                    1. Monthly Income Adjustment
                  </h3>
                  <p style={{ fontSize: "12px", color: "#94a3b8", marginBottom: "14px" }}>
                    Baseline Income: <strong>{formatCurrency(baseline?.monthlyIncome)}/mo</strong>
                  </p>

                  <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
                    <button
                      type="button"
                      className={`chip-btn ${incomeMode === "amount" ? "active" : ""}`}
                      onClick={() => {
                        setIncomeMode("amount");
                        handleIncomeChange(monthlyIncomeDelta, "amount");
                      }}
                    >
                      Fixed INR (₹)
                    </button>
                    <button
                      type="button"
                      className={`chip-btn ${incomeMode === "percent" ? "active" : ""}`}
                      onClick={() => {
                        setIncomeMode("percent");
                        handleIncomeChange(incomePercentChange, "percent");
                      }}
                    >
                      Percentage (%)
                    </button>
                  </div>

                  {incomeMode === "amount" ? (
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "4px" }}>
                        <span className="muted">Change (₹):</span>
                        <strong style={{ color: monthlyIncomeDelta >= 0 ? "#34d399" : "#f87171" }}>
                          {monthlyIncomeDelta >= 0 ? `+₹${monthlyIncomeDelta.toLocaleString("en-IN")}` : `-₹${Math.abs(monthlyIncomeDelta).toLocaleString("en-IN")}`}
                        </strong>
                      </div>
                      <input
                        type="range"
                        min="-50000"
                        max="100000"
                        step="1000"
                        value={monthlyIncomeDelta}
                        onChange={(e) => handleIncomeChange(e.target.value, "amount")}
                        style={{ width: "100%", accentColor: "#10b981" }}
                      />
                    </div>
                  ) : (
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "4px" }}>
                        <span className="muted">Percentage Change:</span>
                        <strong style={{ color: incomePercentChange >= 0 ? "#34d399" : "#f87171" }}>
                          {incomePercentChange >= 0 ? `+${incomePercentChange}%` : `${incomePercentChange}%`}
                        </strong>
                      </div>
                      <input
                        type="range"
                        min="-50"
                        max="100"
                        step="5"
                        value={incomePercentChange}
                        onChange={(e) => handleIncomeChange(e.target.value, "percent")}
                        style={{ width: "100%", accentColor: "#10b981" }}
                      />
                    </div>
                  )}
                </div>

                {/* Category Reductions Card */}
                <div className="card" style={{ padding: "20px", flex: 1, display: "flex", flexDirection: "column" }}>
                  <h3 style={{ fontSize: "16px", marginBottom: "8px", color: "#f1f5fb" }}>
                    2. Category Spending Adjustments
                  </h3>
                  <p style={{ fontSize: "12px", color: "#94a3b8", marginBottom: "14px" }}>
                    Slide left to cut expenses, right to increase:
                  </p>

                  {categoryComparison.length === 0 ? (
                    <p style={{ fontSize: "13px", color: "#94a3b8" }}>No expense categories recorded yet.</p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "16px", maxHeight: "340px", overflowY: "auto", paddingRight: "6px" }}>
                      {categoryComparison.map((cat) => {
                        const pct = categoryAdjustments[cat.category] || 0;
                        const isCut = pct < 0;
                        const isHike = pct > 0;

                        return (
                          <div key={cat.category} style={{ borderBottom: "1px solid #1f2e46", paddingBottom: "10px" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "2px" }}>
                              <strong>{cat.category}</strong>
                              <span style={{ color: isCut ? "#34d399" : isHike ? "#f87171" : "#94a3b8" }}>
                                {pct > 0 ? `+${pct}%` : `${pct}%`} ({formatCurrency(cat.simulatedAmount)})
                              </span>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "#94a3b8", marginBottom: "6px" }}>
                              <span>Baseline: {formatCurrency(cat.baselineAmount)}/mo</span>
                              {cat.deltaAmount !== 0 && (
                                <span style={{ color: isCut ? "#34d399" : "#f87171" }}>
                                  {isCut ? `Saves ${formatCurrency(Math.abs(cat.deltaAmount))}` : `+${formatCurrency(cat.deltaAmount)}`}
                                </span>
                              )}
                            </div>
                            <input
                              type="range"
                              min="-100"
                              max="100"
                              step="5"
                              value={pct}
                              onChange={(e) => handleCategorySliderChange(cat.category, e.target.value)}
                              style={{ width: "100%", accentColor: isCut ? "#10b981" : isHike ? "#ef4444" : "#60a5fa" }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Additional Fixed Expense / Loan */}
                <div className="card" style={{ padding: "20px" }}>
                  <h3 style={{ fontSize: "16px", marginBottom: "8px", color: "#f1f5fb" }}>
                    3. Additional Monthly Outflow (EMI / Rent)
                  </h3>
                  <p style={{ fontSize: "12px", color: "#94a3b8", marginBottom: "12px" }}>
                    Test recurring obligations like a new car loan, appliance EMI, or housing upgrade.
                  </p>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ color: "#94a3b8" }}>₹</span>
                    <input
                      type="number"
                      min="0"
                      step="500"
                      value={additionalMonthlyExpense}
                      onChange={(e) => handleAddlExpenseChange(e.target.value)}
                      placeholder="0"
                      style={{
                        flex: 1,
                        background: "#0c1524",
                        border: "1px solid #1f2e46",
                        color: "#f1f5fb",
                        padding: "8px 12px",
                        borderRadius: "8px",
                      }}
                    />
                  </div>
                </div>

                {/* Target Savings Goal */}
                <div className="card" style={{ padding: "20px" }}>
                  <h3 style={{ fontSize: "16px", marginBottom: "8px", color: "#f1f5fb" }}>
                    4. Target Savings Goal
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    <input
                      type="text"
                      value={goalName}
                      onChange={(e) => handleGoalChange(e.target.value, goalAmount)}
                      placeholder="Goal Name (e.g. Vacation, Bike)"
                      style={{
                        background: "#0c1524",
                        border: "1px solid #1f2e46",
                        color: "#f1f5fb",
                        padding: "8px 12px",
                        borderRadius: "8px",
                        fontSize: "13px",
                      }}
                    />
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ color: "#94a3b8" }}>₹</span>
                      <input
                        type="number"
                        min="1000"
                        step="5000"
                        value={goalAmount}
                        onChange={(e) => handleGoalChange(goalName, e.target.value)}
                        placeholder="Target Amount"
                        style={{
                          flex: 1,
                          background: "#0c1524",
                          border: "1px solid #1f2e46",
                          color: "#f1f5fb",
                          padding: "8px 12px",
                          borderRadius: "8px",
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Dynamic Simulation Results & Charts */}
              <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                {/* Target Goal Timeline Banner */}
                {goal && (
                  <div
                    style={{
                      background: "linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(59, 130, 246, 0.08) 100%)",
                      border: "1px solid rgba(16, 185, 129, 0.3)",
                      borderRadius: "14px",
                      padding: "18px 24px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "16px",
                    }}
                  >
                    <div>
                      <div style={{ fontSize: "12px", color: "#6ee7b7", fontWeight: 600, letterSpacing: "0.5px" }}>
                        🎯 GOAL FEASIBILITY: {goal.name.toUpperCase()} ({formatCurrency(goal.targetAmount)})
                      </div>
                      <div style={{ fontSize: "16px", color: "#f1f5fb", marginTop: "4px" }}>
                        {goal.isReachableSimulated ? (
                          <span>
                            Under this scenario, you will reach your goal in{" "}
                            <strong style={{ color: "#34d399" }}>{goal.monthsToGoalSim} months</strong>.
                            {goal.monthsSaved !== null && goal.monthsSaved > 0 && (
                              <span style={{ color: "#60a5fa" }}> That saves you {goal.monthsSaved} months!</span>
                            )}
                          </span>
                        ) : (
                          <span style={{ color: "#f87171" }}>
                            Unreachable under this scenario due to zero or negative net monthly savings.
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: "13px", color: "#94a3b8" }}>
                      Baseline Timeline: {goal.monthsToGoalBase ? `${goal.monthsToGoalBase} months` : "Unreachable"}
                    </div>
                  </div>
                )}

                {/* Visual Chart Comparison */}
                <div className="card" style={{ padding: "20px", flex: 1, display: "flex", flexDirection: "column" }}>
                  <h3 style={{ fontSize: "16px", marginBottom: "4px", color: "#f1f5fb" }}>
                    Baseline vs. Simulated Cash Flow
                  </h3>
                  <p style={{ fontSize: "12px", color: "#94a3b8", marginBottom: "16px" }}>
                    Visualizing how your income, expenses, and savings shift under this hypothetical scenario.
                  </p>

                  <div style={{ width: "100%", flex: 1, minHeight: 240 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={comparisonChartData} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2e46" />
                        <XAxis dataKey="metric" stroke="#94a3b8" />
                        <YAxis tickFormatter={(val) => `₹${val}`} stroke="#94a3b8" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#111c2d",
                            border: "1px solid #34445c",
                            borderRadius: "10px",
                            color: "#f1f5fb",
                          }}
                          formatter={(value) => [formatCurrency(value), ""]}
                        />
                        <Legend />
                        <Bar dataKey="Baseline" fill="#64748b" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Simulated" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Risk Classification & 3-Month Spending Forecast Comparison */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "16px" }}>
                  {/* Risk Tier Comparison Card */}
                  <div className="card" style={{ padding: "20px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px", gap: "10px" }}>
                      <div>
                        <h3 style={{ fontSize: "16px", margin: "0 0 4px 0", color: "#f1f5fb" }}>
                          🛡️ ML Risk Vulnerability Shift
                        </h3>
                        <p style={{ fontSize: "12px", color: "#94a3b8", margin: 0 }}>
                          Multi-class risk rating under current baseline versus simulated behavior.
                        </p>
                      </div>
                      {isRiskEstimated ? (
                        <span
                          style={{
                            fontSize: "11px",
                            padding: "3px 8px",
                            borderRadius: "6px",
                            background: "rgba(245, 158, 11, 0.15)",
                            border: "1px solid rgba(245, 158, 11, 0.35)",
                            color: "#fbbf24",
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                          }}
                        >
                          Estimated
                        </span>
                      ) : (
                        <span
                          style={{
                            fontSize: "11px",
                            padding: "3px 8px",
                            borderRadius: "6px",
                            background: "rgba(16, 185, 129, 0.15)",
                            border: "1px solid rgba(16, 185, 129, 0.3)",
                            color: "#10b981",
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                          }}
                        >
                          ML Verified
                        </span>
                      )}
                    </div>

                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", background: "rgba(15, 23, 42, 0.6)", padding: "16px", borderRadius: "10px", border: "1px solid #1f2e46", marginTop: "12px" }}>
                      <div>
                        <span style={{ fontSize: "11px", color: "#94a3b8", textTransform: "uppercase", fontWeight: 600 }}>
                          Current State
                        </span>
                        <div style={{ marginTop: "4px" }}>
                          <span style={{ fontSize: "13px", padding: "3px 10px", borderRadius: "6px", background: baseRisk.bg, color: baseRisk.color, fontWeight: 700 }}>
                            {baseRisk.tier}
                          </span>
                        </div>
                        <span style={{ fontSize: "11px", color: "#94a3b8", display: "block", marginTop: "4px" }}>
                          {baseRisk.desc}
                        </span>
                      </div>

                      <div style={{ fontSize: "18px", color: "#60a5fa" }}>➔</div>

                      <div>
                        <span style={{ fontSize: "11px", color: "#94a3b8", textTransform: "uppercase", fontWeight: 600 }}>
                          Simulated State
                        </span>
                        <div style={{ marginTop: "4px" }}>
                          <span style={{ fontSize: "13px", padding: "3px 10px", borderRadius: "6px", background: simRisk.bg, color: simRisk.color, fontWeight: 700 }}>
                            {simRisk.tier}
                          </span>
                        </div>
                        <span style={{ fontSize: "11px", color: "#94a3b8", display: "block", marginTop: "4px" }}>
                          {simRisk.desc}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 3-Month Spending Forecast Trajectory */}
                  <div className="card" style={{ padding: "20px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "6px", gap: "10px" }}>
                      <div>
                        <h3 style={{ fontSize: "16px", margin: "0 0 4px 0", color: "#f1f5fb" }}>
                          📈 3-Month Forward Forecast Comparison
                        </h3>
                        <p style={{ fontSize: "12px", color: "#94a3b8", margin: 0 }}>
                          Outflow trajectory projected across next quarter under each scenario.
                        </p>
                      </div>
                      {isForecastEstimated ? (
                        <span
                          style={{
                            fontSize: "11px",
                            padding: "3px 8px",
                            borderRadius: "6px",
                            background: "rgba(245, 158, 11, 0.15)",
                            border: "1px solid rgba(245, 158, 11, 0.35)",
                            color: "#fbbf24",
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                          }}
                        >
                          Estimated
                        </span>
                      ) : (
                        <span
                          style={{
                            fontSize: "11px",
                            padding: "3px 8px",
                            borderRadius: "6px",
                            background: "rgba(16, 185, 129, 0.15)",
                            border: "1px solid rgba(16, 185, 129, 0.3)",
                            color: "#10b981",
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                          }}
                        >
                          ML Forecast
                        </span>
                      )}
                    </div>

                    <div style={{ width: "100%", height: 160 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={forecast3MonthData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1f2e46" />
                          <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} />
                          <YAxis tickFormatter={(val) => `₹${(val / 1000).toFixed(0)}k`} stroke="#94a3b8" fontSize={11} />
                          <Tooltip
                            contentStyle={{ backgroundColor: "#111c2d", border: "1px solid #34445c", borderRadius: "8px", color: "#f1f5fb", fontSize: "11px" }}
                            formatter={(value) => [formatCurrency(value), ""]}
                          />
                          <Bar dataKey="Baseline" fill="#64748b" radius={[3, 3, 0, 0]} />
                          <Bar dataKey="Simulated" fill="#8b5cf6" radius={[3, 3, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Full-Width Insights, Cluster Persona & Saved Scenarios */}
            <div style={{ display: "flex", flexDirection: "column", gap: "24px", marginTop: "24px" }}>
                {/* Cluster Persona Comparison Chart */}
                <div className="card" style={{ padding: "20px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
                    <div>
                      <h3 style={{ fontSize: "16px", margin: 0, color: "#f1f5fb" }}>
                        ✦ Cluster Persona Shift: {basePersona.label} → {simPersona.label}
                      </h3>
                      <p style={{ fontSize: "12px", color: "#94a3b8", margin: "4px 0 0 0" }}>
                        How user segmentation coordinates adjust across savings, health index, and surplus ratio.
                      </p>
                    </div>
                    {isClusterEstimated ? (
                      <span
                        style={{
                          fontSize: "11px",
                          padding: "3px 8px",
                          borderRadius: "6px",
                          background: "rgba(245, 158, 11, 0.15)",
                          border: "1px solid rgba(245, 158, 11, 0.35)",
                          color: "#fbbf24",
                          fontWeight: 600,
                        }}
                      >
                        Estimated
                      </span>
                    ) : (
                      <span
                        style={{
                          fontSize: "11px",
                          padding: "4px 10px",
                          borderRadius: "6px",
                          background: "rgba(16, 185, 129, 0.15)",
                          border: "1px solid rgba(16, 185, 129, 0.3)",
                          color: "#10b981",
                          fontWeight: 600,
                        }}
                      >
                        K-Means Vector Shift
                      </span>
                    )}
                  </div>

                  <div style={{ width: "100%", height: 200 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={clusterComparisonData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2e46" />
                        <XAxis dataKey="metric" stroke="#94a3b8" fontSize={12} />
                        <YAxis stroke="#94a3b8" fontSize={12} />
                        <Tooltip
                          contentStyle={{ backgroundColor: "#111c2d", border: "1px solid #34445c", borderRadius: "8px", color: "#f1f5fb" }}
                        />
                        <Legend wrapperStyle={{ fontSize: "12px" }} />
                        <Bar dataKey="Baseline" fill="#475569" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Simulated" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Copilot Deep-Dive Action Banner */}
                <div
                  style={{
                    padding: "18px 24px",
                    borderRadius: "14px",
                    background: "linear-gradient(135deg, rgba(16, 185, 129, 0.15) 0%, rgba(139, 92, 246, 0.12) 100%)",
                    border: "1px solid rgba(16, 185, 129, 0.35)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "16px",
                  }}
                >
                  <div>
                    <strong style={{ fontSize: "15px", color: "#f1f5fb", display: "block" }}>
                      ✧ Unpack this simulation with FinSight AI Copilot
                    </strong>
                    <span style={{ fontSize: "13px", color: "#cbd5e1" }}>
                      Send both current and simulated financial states to receive strategic execution advice and risk mitigation steps.
                    </span>
                  </div>

                  <Button variant="primary" onClick={handleAskCopilotAboutScenario}>
                    ✧ Ask Copilot to explain this change
                  </Button>
                </div>

                {/* Prescriptive Insights Takeaways */}
                <div className="card" style={{ padding: "20px" }}>
                  <h3 style={{ fontSize: "16px", marginBottom: "8px", color: "#f1f5fb" }}>
                    ✧ Scenario Prescriptions & Insights
                  </h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
                    {insights.map((ins, idx) => {
                      let borderColor = "#1f2e46";
                      let textColor = "#f1f5fb";
                      let icon = "•";

                      if (ins.type === "positive") {
                        borderColor = "rgba(16, 185, 129, 0.4)";
                        textColor = "#a7f3d0";
                        icon = "✓";
                      } else if (ins.type === "warning") {
                        borderColor = "rgba(245, 158, 11, 0.4)";
                        textColor = "#fde68a";
                        icon = "⚠";
                      } else if (ins.type === "danger") {
                        borderColor = "rgba(239, 68, 68, 0.4)";
                        textColor = "#fca5a5";
                        icon = "✕";
                      }

                      return (
                        <div
                          key={idx}
                          style={{
                            padding: "10px 14px",
                            borderRadius: "8px",
                            backgroundColor: "rgba(15, 23, 42, 0.6)",
                            border: `1px solid ${borderColor}`,
                            fontSize: "13px",
                            color: textColor,
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "8px",
                          }}
                        >
                          <span style={{ fontWeight: "bold" }}>{icon}</span>
                          <span>{ins.text}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Saved Scenarios List */}
                {savedScenarios.length > 0 && (
                  <div className="card" style={{ padding: "20px" }}>
                    <h3 style={{ fontSize: "16px", marginBottom: "8px", color: "#f1f5fb" }}>
                      📁 Previously Saved Scenarios ({savedScenarios.length})
                    </h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "12px" }}>
                      {savedScenarios.map((sc) => (
                        <div
                          key={sc._id}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "12px 16px",
                            backgroundColor: "#0d1829",
                            borderRadius: "8px",
                            border: "1px solid #1f2e46",
                          }}
                        >
                          <div>
                            <strong style={{ color: "#f1f5fb", fontSize: "14px" }}>{sc.name}</strong>
                            <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "2px" }}>
                              Simulated Savings: {formatCurrency(sc.simulatedOutcome?.simulatedSavings)}/mo (
                              {sc.simulatedOutcome?.simulatedSavingsRate}%) · Health: {sc.simulatedOutcome?.simulatedScore ?? "—"}/100
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              type="button"
                              className="chip-btn"
                              onClick={() => handleLoadSavedScenario(sc)}
                            >
                              Load
                            </button>
                            <button
                              type="button"
                              className="chip-btn danger"
                              onClick={() => handleDeleteSavedScenario(sc._id)}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Save Scenario Modal */}
          <Modal
            isOpen={showSavedModal}
            onClose={() => setShowSavedModal(false)}
            title="Save Simulation Scenario"
            description="Give this hypothetical plan a memorable name so you can reload or compare it anytime."
          >
            <form onSubmit={handleSaveScenario}>
              <input
                type="text"
                required
                maxLength={100}
                value={saveScenarioName}
                onChange={(e) => setSaveScenarioName(e.target.value)}
                placeholder="e.g. Aggressive Debt Repayment or Post-Hike Plan"
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  background: "#0c1524",
                  border: "1px solid #1f2e46",
                  color: "#f1f5fb",
                  borderRadius: "8px",
                  marginBottom: "16px",
                  fontSize: "14px",
                }}
              />

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                <Button
                  variant="secondary"
                  onClick={() => setShowSavedModal(false)}
                  disabled={savingScenario}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={savingScenario || !saveScenarioName.trim()}
                  isLoading={savingScenario}
                >
                  Save Scenario
                </Button>
              </div>
            </form>
          </Modal>
        </section>
      </main>
    </div>
  );
}

export default WhatIf;
