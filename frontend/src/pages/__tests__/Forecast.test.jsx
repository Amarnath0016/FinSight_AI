import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Forecast from "../Forecast";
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
    user: { name: "Test Investor", email: "investor@finsight.ai" },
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
  getSpendingForecast: vi.fn(),
}));

const mockSuccessfulForecast = {
  data: {
    model_name: "Holt-Winters Exponential Smoothing",
    model_version: "forecast-v1.0",
    is_low_confidence: false,
    historical_series: [
      { month: "2025-10", expense: 32000, income: 75000 },
      { month: "2025-11", expense: 34500, income: 75000 },
      { month: "2025-12", expense: 38000, income: 75000 },
      { month: "2026-01", expense: 31000, income: 80000 },
      { month: "2026-02", expense: 33500, income: 80000 },
      { month: "2026-03", expense: 35000, income: 80000 },
      { month: "2026-04", expense: 36000, income: 80000 },
      { month: "2026-05", expense: 34000, income: 80000 },
      { month: "2026-06", expense: 37000, income: 80000 },
      { month: "2026-07", expense: 35500, income: 80000 },
      { month: "2026-08", expense: 36500, income: 80000 },
      { month: "2026-09", expense: 36000, income: 80000 },
    ],
    predictions: [
      { month: "2026-10", predicted_expense: 37200, lower_bound: 34000, upper_bound: 40400 },
      { month: "2026-11", predicted_expense: 37800, lower_bound: 34200, upper_bound: 41400 },
      { month: "2026-12", predicted_expense: 39500, lower_bound: 35500, upper_bound: 43500 },
    ],
    metrics: {
      mae: 1450,
      rmse: 1820,
      mape: 4.8,
    },
    candidate_evaluations: {
      "Holt-Winters": { mae: 1450, rmse: 1820, mape: 4.8 },
      "Linear Regression": { mae: 2100, rmse: 2600, mape: 6.9 },
    },
  },
};

const mockLowConfidenceForecast = {
  data: {
    model_name: "3-Month Moving Average",
    model_version: "forecast-v1.0",
    is_low_confidence: true,
    warning: "Account has fewer than 6 months of ledger history.",
    historical_series: [
      { month: "2026-01", expense: 30000, income: 70000 },
      { month: "2026-02", expense: 32000, income: 70000 },
      { month: "2026-03", expense: 31000, income: 70000 },
    ],
    predictions: [
      { month: "2026-04", predicted_expense: 31000, lower_bound: 27900, upper_bound: 34100 },
    ],
    metrics: { mae: 1000, rmse: 1200, mape: 3.2 },
  },
};

describe("Forecast Page Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("displays loading indicator during initial data fetch", () => {
    api.getSpendingForecast.mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter>
        <Forecast />
      </MemoryRouter>
    );

    expect(
      screen.getByText(/Aggregating monthly series, performing model backtests/i)
    ).toBeInTheDocument();
  });

  it("displays error banner when forecast API fails", async () => {
    api.getSpendingForecast.mockRejectedValue(new Error("Forecasting service unavailable"));

    render(
      <MemoryRouter>
        <Forecast />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Forecasting service unavailable/i)).toBeInTheDocument();
    });
  });

  it("displays low-confidence warning banner when account has limited historical baseline", async () => {
    api.getSpendingForecast.mockResolvedValue(mockLowConfidenceForecast);

    render(
      <MemoryRouter>
        <Forecast />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Limited Historical Baseline")).toBeInTheDocument();
      expect(
        screen.getByText(/fewer than 6 months of ledger history/i)
      ).toBeInTheDocument();
    });
  });

  it("renders 3-month forecast projections, metrics, and winning model name", async () => {
    api.getSpendingForecast.mockResolvedValue(mockSuccessfulForecast);

    render(
      <MemoryRouter>
        <Forecast />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Holt-Winters Exponential Smoothing")).toBeInTheDocument();
      expect(screen.getByText(/3-month predictive cash-flow forecasting/i)).toBeInTheDocument();
      expect(screen.getAllByText("₹37,200").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("renders empty state with Upload CSV CTA when hasData is false", async () => {
    api.getSpendingForecast.mockResolvedValue({
      success: true,
      data: {
        hasData: false,
        predictions: [],
        historical_series: [],
        historical_months_count: 0,
        transactionCount: 0,
      },
    });

    render(
      <MemoryRouter>
        <Forecast />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/no data yet\. upload a bank statement csv/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /upload csv/i })).toBeInTheDocument();
    });

    expect(screen.queryByText(/next month projected spend/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/limited historical baseline/i)).not.toBeInTheDocument();
  });
});
