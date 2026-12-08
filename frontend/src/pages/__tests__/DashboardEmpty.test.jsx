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
});
