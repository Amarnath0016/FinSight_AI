import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Dashboard from "../Dashboard";
import * as api from "../../services/api";

vi.mock("../../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { name: "Demo User", email: "demo@finsight.ai" },
    logout: vi.fn(),
  }),
}));

vi.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: "dark",
    toggleTheme: vi.fn(),
  }),
}));

vi.mock("../../services/api", () => ({
  checkBackendHealth: vi.fn().mockResolvedValue({ success: true, status: "online" }),
  getTransactions: vi.fn().mockResolvedValue([]),
  getHealthScore: vi.fn().mockResolvedValue({
    hasData: false,
    score: null,
    label: null,
    components: [],
    improvementTips: [],
    transactionCount: 0,
  }),
  getHealthScoreHistory: vi.fn().mockResolvedValue([]),
  getUserSubscriptions: vi.fn().mockResolvedValue({ subscriptions: [] }),
  getBudgetPacing: vi.fn().mockResolvedValue({ categories: [] }),
  getBudgets: vi.fn().mockResolvedValue([]),
  updateTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  saveBudget: vi.fn(),
  deleteBudget: vi.fn(),
  loadDemoData: vi.fn().mockResolvedValue({ success: true, insertedCount: 84 }),
  clearDemoData: vi.fn().mockResolvedValue({ success: true, deletedCount: 84 }),
  downloadMonthlyReport: vi.fn().mockResolvedValue(true),
}));

describe("Dashboard Page - Empty State & Data State", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders empty state with upload CTA and hides score/totals when user has no transactions", async () => {
    api.getTransactions.mockResolvedValue([]);
    api.getHealthScore.mockResolvedValue({
      hasData: false,
      score: null,
      label: null,
      components: [],
      improvementTips: [],
      transactionCount: 0,
    });

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.getTransactions).toHaveBeenCalled();
      expect(screen.getByText(/no data yet\. upload a bank statement csv to see your financial health/i)).toBeInTheDocument();
      const ctaBtn = screen.getByRole("button", { name: /upload csv/i });
      expect(ctaBtn).toBeInTheDocument();
    });

    expect(screen.queryByText(/financial health score/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/score breakdown by pillar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/total income/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/needs attention/i)).not.toBeInTheDocument();
  });

  it("renders health score and totals normally when user has transactions", async () => {
    api.getTransactions.mockResolvedValue([
      {
        _id: "tx-1",
        title: "Monthly Salary",
        amount: 75000,
        type: "income",
        category: "Salary",
        date: "2026-10-01",
      },
      {
        _id: "tx-2",
        title: "House Rent",
        amount: 18000,
        type: "expense",
        category: "Housing",
        date: "2026-10-02",
      },
    ]);
    api.getHealthScore.mockResolvedValue({
      hasData: true,
      score: 97,
      label: "Excellent",
      formulaVersion: "2.0",
      components: [{ key: "savings", name: "Savings Rate", score: 30, maxScore: 30, value: "76%" }],
      improvementTips: [],
      transactionCount: 2,
    });

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/financial health score/i)).toBeInTheDocument();
      expect(screen.getByText("97")).toBeInTheDocument();
      expect(screen.getByText("Excellent")).toBeInTheDocument();
      expect(screen.getByText(/total income/i)).toBeInTheDocument();
    });
  });

  it("renders Health Score Trend with change summary when >= 2 snapshots exist, and triggers Download report & Load/Clear demo data", async () => {
    api.getTransactions.mockResolvedValueOnce([]);
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /load demo data/i })).toBeInTheDocument();
    });

    api.getTransactions.mockResolvedValue([
      {
        _id: "tx-demo-1",
        title: "Salary Credit",
        amount: 120000,
        type: "income",
        category: "Salary",
        date: "2026-10-01",
        isDemo: true,
      },
    ]);
    api.getHealthScore.mockResolvedValue({
      hasData: true,
      score: 88,
      label: "Excellent",
      formulaVersion: "2.0.0",
      components: [{ key: "savings", name: "Savings Rate", score: 30, maxScore: 30, value: "70%" }],
      improvementTips: [],
      transactionCount: 1,
    });
    api.getHealthScoreHistory.mockResolvedValue([
      {
        _id: "h1",
        totalScore: 74,
        createdAt: "2026-10-01T00:00:00.000Z",
        components: [{ key: "savings", name: "Savings Rate", score: 16, maxScore: 30 }],
      },
      {
        _id: "h2",
        totalScore: 88,
        createdAt: "2026-10-15T00:00:00.000Z",
        components: [{ key: "savings", name: "Savings Rate", score: 30, maxScore: 30 }],
      },
    ]);

    fireEvent.click(screen.getByRole("button", { name: /load demo data/i }));

    await waitFor(() => {
      expect(api.loadDemoData).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/health score trend/i)).toBeInTheDocument();
      expect(screen.getByText(/score changed from 74 to 88: biggest change was savings rate/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /clear demo data/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /download report/i }));
    await waitFor(() => {
      expect(api.downloadMonthlyReport).toHaveBeenCalledWith("2026-10");
    });

    fireEvent.click(screen.getByRole("button", { name: /clear demo data/i }));
    await waitFor(() => {
      expect(api.clearDemoData).toHaveBeenCalledTimes(1);
    });
  });

  it("uses single calendar month picker, defaults to latest data month, scopes everything, and handles empty/invalid months", async () => {
    api.getTransactions.mockResolvedValue([
      {
        _id: "tx-may-1",
        title: "May Salary",
        amount: 50000,
        type: "income",
        category: "Salary",
        date: "2026-05-01",
      },
      {
        _id: "tx-may-2",
        title: "May Rent",
        amount: 10000,
        type: "expense",
        category: "Housing",
        date: "2026-05-02",
      },
      {
        _id: "tx-jun-1",
        title: "June Groceries",
        amount: 2500,
        type: "expense",
        category: "Food",
        date: "2026-06-05",
      },
    ]);
    api.getHealthScore.mockResolvedValue({
      hasData: true,
      score: 75,
      label: "Good",
      formulaVersion: "2.0.0",
      components: [{ key: "savings", name: "Savings Rate", score: 20, maxScore: 30, value: "80%" }],
      improvementTips: [],
      transactionCount: 2,
    });

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    // (a) No "All months" text and no "Show month" dropdown; defaults to latest data month (2026-06)
    await waitFor(() => {
      expect(api.getTransactions).toHaveBeenCalledWith({ limit: "all" });
      expect(screen.getByText("June Groceries")).toBeInTheDocument();
    });
    expect(screen.queryByText(/all months/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/show month/i)).not.toBeInTheDocument();

    const monthInput = screen.getByLabelText(/select month/i);
    expect(monthInput).toHaveAttribute("type", "month");
    expect(monthInput.value).toBe("2026-06");
    expect(screen.queryByText("May Salary")).not.toBeInTheDocument();

    // (h) Zero income in June shows N/A savings rate (never 0.00%)
    expect(screen.getByText("N/A")).toBeInTheDocument();
    expect(screen.getByText(/requires recorded income \(june 2026\)/i)).toBeInTheDocument();

    // (i) Download report uses picked month (2026-06)
    fireEvent.click(screen.getByRole("button", { name: /download report/i }));
    await waitFor(() => {
      expect(api.downloadMonthlyReport).toHaveBeenCalledWith("2026-06");
    });

    // (c) Change calendar picker to 2026-05
    fireEvent.change(monthInput, { target: { value: "2026-05" } });
    await waitFor(() => {
      expect(api.getHealthScore).toHaveBeenCalledWith("2026-05", expect.any(Object));
      expect(api.getBudgetPacing).toHaveBeenCalledWith("2026-05", expect.any(Object));
      expect(screen.getByText(/recorded income \(may 2026\)/i)).toBeInTheDocument();
      expect(screen.getByText("May Salary")).toBeInTheDocument();
      expect(screen.getByText("May Rent")).toBeInTheDocument();
    });
    expect(screen.queryByText("June Groceries")).not.toBeInTheDocument();

    // Download report uses newly selected 2026-05
    fireEvent.click(screen.getByRole("button", { name: /download report/i }));
    await waitFor(() => {
      expect(api.downloadMonthlyReport).toHaveBeenCalledWith("2026-05");
    });

    // (e) Clearing the field or typing invalid/partial input keeps previous valid month (2026-05)
    fireEvent.change(monthInput, { target: { value: "" } });
    expect(monthInput.value).toBe("2026-05");
    fireEvent.change(monthInput, { target: { value: "2026-99" } });
    expect(monthInput.value).toBe("2026-05");
    expect(screen.getByText("May Salary")).toBeInTheDocument();

    // (d) Picking a month with no data (2026-02) shows empty message, "-" cards, and disables report button
    fireEvent.change(monthInput, { target: { value: "2026-02" } });
    await waitFor(() => {
      expect(
        screen.getAllByText(/no transactions recorded for february 2026\. pick another month or upload a csv that includes this month\./i).length
      ).toBeGreaterThan(0);
    });
    expect(screen.getAllByText("-").length).toBe(3);
    expect(screen.getAllByText(/no data for february 2026/i).length).toBe(4);
    expect(screen.getByText("N/A")).toBeInTheDocument();
    expect(screen.queryByText(/financial health score/i)).not.toBeInTheDocument();
    const downloadBtn = screen.getByRole("button", { name: /download report/i });
    expect(downloadBtn).toBeDisabled();
    expect(downloadBtn).toHaveAttribute("title", "No data to report for February 2026");
  });

  it("restores ?month= URL param on reload, displays Debt Payments card, and ignores stale responses on rapid month switches", async () => {
    const months = ["2026-03", "2026-05", "2026-08", "2026-10"];
    const fixtures = months.flatMap((m, idx) => [
      {
        _id: `inc-${m}`,
        title: `Salary ${m}`,
        amount: 38000,
        type: "income",
        category: "Salary",
        date: `${m}-01`,
      },
      {
        _id: `exp-${m}`,
        title: `Expense ${m}`,
        amount: 20000 + idx * 1000,
        type: "expense",
        category: "Food",
        date: `${m}-10`,
      },
      {
        _id: `debt-${m}`,
        title: `Loan EMI ${m}`,
        amount: 5000,
        type: "debt",
        category: "EMI",
        date: `${m}-15`,
      },
    ]);
    api.getTransactions.mockResolvedValue(fixtures);

    let resolveSlowMay;
    api.getHealthScore.mockImplementation((month) => {
      if (month === "2026-05") {
        return Promise.resolve({
          hasData: true,
          score: 72,
          label: "Good",
          formulaVersion: "2.0.0",
          components: [{ key: "savings", name: "Savings Rate", score: 18, maxScore: 30, value: "34%" }],
          improvementTips: [],
          transactionCount: 3,
        });
      }
      if (month === "2026-03") {
        return new Promise((resolve) => {
          resolveSlowMay = resolve;
        });
      }
      return Promise.resolve({
        hasData: true,
        score: 89,
        label: "Excellent",
        formulaVersion: "2.0.0",
        components: [{ key: "savings", name: "Savings Rate", score: 25, maxScore: 30, value: "45%" }],
        improvementTips: [],
        transactionCount: 3,
      });
    });

    // (f) Restore ?month=2026-05 on reload
    render(
      <MemoryRouter initialEntries={["/?month=2026-05"]}>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.getHealthScore).toHaveBeenCalledWith("2026-05", expect.any(Object));
      expect(screen.getByText("72")).toBeInTheDocument();
      expect(screen.getByText("DEBT PAYMENTS")).toBeInTheDocument();
    });

    const monthInput = screen.getByLabelText(/select month/i);
    expect(monthInput.value).toBe("2026-05");
    expect(screen.getByText("Salary 2026-05")).toBeInTheDocument();
    expect(screen.queryByText("Salary 2026-10")).not.toBeInTheDocument();

    // (g) Rapidly switch 2026-03 (slow) -> 2026-08 (fast), then resolve 2026-03 late with fake stale score 11
    fireEvent.change(monthInput, { target: { value: "2026-03" } });
    fireEvent.change(monthInput, { target: { value: "2026-08" } });

    await waitFor(() => {
      expect(screen.getByText("89")).toBeInTheDocument();
      expect(screen.getByText("Salary 2026-08")).toBeInTheDocument();
    });

    resolveSlowMay({
      hasData: true,
      score: 11,
      label: "Stale",
      formulaVersion: "2.0.0",
      components: [],
      improvementTips: [],
      transactionCount: 3,
    });

    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByText("89")).toBeInTheDocument();
    expect(screen.queryByText("Stale")).not.toBeInTheDocument();
  });
});
