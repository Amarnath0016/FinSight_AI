import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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
  getUserSubscriptions: vi.fn().mockResolvedValue({ subscriptions: [] }),
  getBudgetPacing: vi.fn().mockResolvedValue({ categories: [] }),
  getBudgets: vi.fn().mockResolvedValue([]),
  updateTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  saveBudget: vi.fn(),
  deleteBudget: vi.fn(),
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
});
