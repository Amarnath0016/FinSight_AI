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
  getHealthScore: vi.fn().mockResolvedValue({ totalScore: 75, label: "Good", components: [] }),
  getUserSubscriptions: vi.fn().mockResolvedValue({ subscriptions: [] }),
  getBudgetPacing: vi.fn().mockResolvedValue({ categories: [] }),
  getBudgets: vi.fn().mockResolvedValue([]),
  updateTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  saveBudget: vi.fn(),
  deleteBudget: vi.fn(),
}));

describe("Dashboard Page - Empty State", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders empty state with upload CTA when user has no transactions", async () => {
    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.getTransactions).toHaveBeenCalled();
      expect(screen.getByText(/no transactions yet/i)).toBeInTheDocument();
      expect(screen.getByText(/start managing your finances by uploading a bank statement csv/i)).toBeInTheDocument();
      const ctaBtn = screen.getByRole("button", { name: /upload bank csv/i });
      expect(ctaBtn).toBeInTheDocument();
    });
  });
});
