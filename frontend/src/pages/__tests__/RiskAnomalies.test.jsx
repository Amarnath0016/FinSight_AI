import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import RiskAnomalies from "../RiskAnomalies";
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
  getRiskAssessment: vi.fn(),
  recalculateRiskAssessment: vi.fn(),
  getRiskModelDiagnostics: vi.fn(),
  detectAnomalies: vi.fn(),
  getFlaggedAnomalies: vi.fn(),
  markAnomalyAsNormal: vi.fn(),
}));

const mockAssessment = {
  data: {
    predicted_class: "Low",
    risk_score: 18,
    confidence_score: 91,
    probabilities: { Low: 0.91, Medium: 0.07, High: 0.02 },
    input_features: {
      savings_rate: 0.42,
      debt_to_income: 0.12,
      emergency_fund_ratio: 4.5,
      expense_volatility: 0.15,
      discretionary_ratio: 0.22,
    },
    top_risk_drivers: [
      { name: "Emergency Fund Runway", impact: "Lowers Risk" },
    ],
  },
};

const mockDiagnostics = {
  metrics: {
    accuracy: 0.94,
    macro_f1: 0.93,
    test_samples: 500,
  },
  feature_importances: {
    savings_rate: 0.35,
    debt_to_income: 0.28,
    emergency_fund_ratio: 0.18,
    expense_volatility: 0.12,
    discretionary_ratio: 0.07,
  },
  confusion_matrix: [
    [188, 12, 0],
    [8, 172, 10],
    [0, 5, 105],
  ],
};

const mockAnomalies = {
  anomalies: [
    {
      _id: "anom-1",
      title: "Luxury Electronics Store",
      merchant: "MegaTech",
      amount: 45000,
      category: "Electronics",
      date: "2026-03-02",
      anomalyScore: 88,
      anomalyReason: "Transaction amount exceeds 3.5x category median",
    },
  ],
};

describe("RiskAnomalies Page Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getRiskAssessment.mockResolvedValue(mockAssessment);
    api.getRiskModelDiagnostics.mockResolvedValue(mockDiagnostics);
    api.getFlaggedAnomalies.mockResolvedValue(mockAnomalies);
    api.markAnomalyAsNormal.mockResolvedValue({ success: true });
    api.detectAnomalies.mockResolvedValue({
      method: "IsolationForest",
      anomalies: [],
    });
  });

  it("renders risk tier assessment, confidence score, and flagged anomalies table", async () => {
    render(
      <MemoryRouter>
        <RiskAnomalies />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Low Risk Tier")).toBeInTheDocument();
      expect(screen.getByText("18")).toBeInTheDocument();
      expect(screen.getByText("Luxury Electronics Store")).toBeInTheDocument();
      expect(screen.getByText(/exceeds 3.5x category median/i)).toBeInTheDocument();
    });
  });

  it("marks an anomaly as normal, calls API, and removes the transaction from view", async () => {
    render(
      <MemoryRouter>
        <RiskAnomalies />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Luxury Electronics Store")).toBeInTheDocument();
    });

    const markBtn = screen.getByRole("button", { name: /mark as normal/i });
    fireEvent.click(markBtn);

    await waitFor(() => {
      expect(api.markAnomalyAsNormal).toHaveBeenCalledTimes(1);
      expect(api.markAnomalyAsNormal).toHaveBeenCalledWith("anom-1", "marked_normal");
      expect(screen.queryByText("Luxury Electronics Store")).not.toBeInTheDocument();
      expect(screen.getByText(/Transaction marked as normal/i)).toBeInTheDocument();
    });
  });

  it("scans for anomalies when clicking the scan button", async () => {
    render(
      <MemoryRouter>
        <RiskAnomalies />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /scan for anomalies/i })).toBeInTheDocument();
    });

    const scanBtn = screen.getByRole("button", { name: /scan for anomalies/i });
    fireEvent.click(scanBtn);

    await waitFor(() => {
      expect(api.detectAnomalies).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Scan complete: 0 anomalies detected/i)).toBeInTheDocument();
    });
  });

  it("handles risk assessment fetch failure gracefully", async () => {
    api.getRiskAssessment.mockRejectedValue(new Error("Risk ML microservice offline"));

    render(
      <MemoryRouter>
        <RiskAnomalies />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Risk ML microservice offline/i)).toBeInTheDocument();
    });
  });

  it("renders empty state with Upload CSV CTA and hides risk/softmax UI when hasData is false", async () => {
    api.getRiskAssessment.mockResolvedValue({
      success: true,
      data: {
        hasData: false,
        predicted_class: null,
        risk_score: null,
        probabilities: null,
        has_transactions: false,
        total_transactions: 0,
      },
    });
    api.getFlaggedAnomalies.mockResolvedValue({ success: true, hasData: false, anomalies: [] });

    render(
      <MemoryRouter>
        <RiskAnomalies />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/no data yet\. upload a bank statement csv/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /upload csv/i })).toBeInTheDocument();
    });

    expect(screen.queryByText(/risk tier/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/continuous risk index/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/softmax probability distribution/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/engineered features & local risk contributions/i)).not.toBeInTheDocument();
  });
});
