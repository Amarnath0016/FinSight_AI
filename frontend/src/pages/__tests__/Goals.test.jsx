import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Goals from "../Goals";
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
  getGoals: vi.fn(),
  createGoal: vi.fn(),
  updateGoal: vi.fn(),
  deleteGoal: vi.fn(),
}));

describe("Goals Page Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows explanation without fake surplus numbers when user has no income data", async () => {
    api.getGoals.mockResolvedValueOnce({
      success: true,
      hasIncomeData: false,
      averageMonthlySurplus: null,
      data: [
        {
          _id: "g-1",
          name: "Emergency Fund",
          targetAmount: 100000,
          savedSoFar: 10000,
          targetDate: "2027-06-01",
          progressPercent: 10,
          requiredMonthlySaving: 15000,
          hasIncomeData: false,
          averageMonthlySurplus: null,
          status: null,
          estimatedCompletionDate: null,
          statusNote: "No income data recorded yet. Add income transactions or upload a statement.",
        },
      ],
    });

    render(
      <MemoryRouter>
        <Goals />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Emergency Fund")).toBeInTheDocument();
      expect(screen.getByText(/income data needed for surplus projections/i)).toBeInTheDocument();
      expect(screen.getByText(/needs income data/i)).toBeInTheDocument();
    });

    expect(screen.queryByText(/average monthly surplus:/i)).not.toBeInTheDocument();
  });

  it("creates a goal and displays status badge and estimated completion date when income exists", async () => {
    api.getGoals
      .mockResolvedValueOnce({
        success: true,
        hasIncomeData: true,
        averageMonthlySurplus: 45000,
        data: [],
      })
      .mockResolvedValueOnce({
        success: true,
        hasIncomeData: true,
        averageMonthlySurplus: 45000,
        data: [
          {
            _id: "g-2",
            name: "Laptop Upgrade",
            targetAmount: 90000,
            savedSoFar: 0,
            targetDate: "2027-06-01",
            progressPercent: 0,
            requiredMonthlySaving: 15000,
            hasIncomeData: true,
            averageMonthlySurplus: 45000,
            status: "On track",
            estimatedCompletionDate: "2027-02-08",
            statusNote: "Your average monthly surplus covers the required amount.",
          },
        ],
      });

    api.createGoal.mockResolvedValueOnce({ success: true });

    render(
      <MemoryRouter>
        <Goals />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/no savings goals yet/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/e\.g\. emergency fund/i), {
      target: { value: "Laptop Upgrade" },
    });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. 200000/i), {
      target: { value: "90000" },
    });
    fireEvent.click(screen.getByRole("button", { name: /add goal/i }));

    await waitFor(() => {
      expect(api.createGoal).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Laptop Upgrade")).toBeInTheDocument();
      expect(screen.getByText("On track")).toBeInTheDocument();
      expect(screen.getByText("2027-02-08")).toBeInTheDocument();
    });
  });
});
