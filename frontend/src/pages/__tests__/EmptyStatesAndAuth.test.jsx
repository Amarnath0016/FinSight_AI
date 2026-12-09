import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SpendingBreakdown from "../SpendingBreakdown";
import WhatIf from "../WhatIf";
import * as api from "../../services/api";

vi.mock("recharts", async () => {
  const actual = await vi.importActual("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => <div>{children}</div>,
  };
});

vi.mock("../../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { name: "New User", email: "new@finsight.ai" },
    logout: vi.fn(),
  }),
}));

vi.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: "dark",
    toggleTheme: vi.fn(),
  }),
}));

vi.mock("../../services/api", async () => {
  const actual = await vi.importActual("../../services/api");
  return {
    ...actual,
    getTransactions: vi.fn(),
    runSimulation: vi.fn(),
    getSavedScenarios: vi.fn(),
  };
});

describe("Empty States for SpendingBreakdown, WhatIf, and Auth Cleanup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("SpendingBreakdown hides KPI grid and fabricated scores on zero transactions", async () => {
    api.getTransactions.mockResolvedValue([]);

    render(
      <MemoryRouter>
        <SpendingBreakdown />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /upload csv/i })).toBeInTheDocument();
    });

    expect(screen.queryByText(/financial health/i)).not.toBeInTheDocument();
    expect(screen.queryByText("45")).not.toBeInTheDocument();
    expect(screen.queryByText(/top expense category/i)).not.toBeInTheDocument();
  });

  it("WhatIf renders empty state and hides baseline/risk/cluster defaults when hasData is false", async () => {
    api.runSimulation.mockResolvedValue({
      success: true,
      hasData: false,
      transactionCount: 0,
      baseline: { hasData: false },
      simulated: null,
      deltas: null,
      riskComparison: null,
      clusterComparison: null,
      forecastComparison: null,
    });
    api.getSavedScenarios.mockResolvedValue([]);

    render(
      <MemoryRouter>
        <WhatIf />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/no data yet\. upload a bank statement csv to build your baseline/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /upload csv/i })).toBeInTheDocument();
    });

    expect(screen.queryByText(/net monthly surplus/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/ml risk vulnerability shift/i)).not.toBeInTheDocument();
  });

  it("clearStoredToken and logoutUser wipe user-scoped storage", () => {
    sessionStorage.setItem("finsight_auth_token", "tok-123");
    sessionStorage.setItem("finsight_auth_user", '{"name":"A"}');
    localStorage.setItem("finsight_auth_user", '{"name":"A"}');

    api.logoutUser();

    expect(sessionStorage.getItem("finsight_auth_token")).toBeNull();
    expect(sessionStorage.getItem("finsight_auth_user")).toBeNull();
    expect(localStorage.getItem("finsight_auth_user")).toBeNull();
  });

  it("SpendingBreakdown syncs with ?month= URL param and filters expenses/merchants to the selected period", async () => {
    api.getTransactions.mockResolvedValue([
      {
        _id: "m1",
        title: "May Dinner",
        merchant: "Swiggy",
        amount: 1200,
        type: "expense",
        category: "Food",
        date: "2026-05-12",
      },
      {
        _id: "m2",
        title: "June Laptop",
        merchant: "Apple",
        amount: 90000,
        type: "expense",
        category: "Shopping",
        date: "2026-06-08",
      },
    ]);

    render(
      <MemoryRouter initialEntries={["/spending?month=2026-05"]}>
        <SpendingBreakdown />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(api.getTransactions).toHaveBeenCalledWith({ limit: "all" });
      expect(screen.getByText(/expenses only \(may 2026\)/i)).toBeInTheDocument();
      expect(screen.getAllByText("Swiggy").length).toBeGreaterThan(0);
    });
    expect(screen.queryByText("Apple")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/select month/i), { target: { value: "2026-06" } });
    await waitFor(() => {
      expect(screen.getByText(/expenses only \(june 2026\)/i)).toBeInTheDocument();
      expect(screen.getAllByText("Apple").length).toBeGreaterThan(0);
    });
    expect(screen.queryByText("Swiggy")).not.toBeInTheDocument();
  });
});
