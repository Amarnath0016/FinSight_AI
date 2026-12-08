import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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
});
