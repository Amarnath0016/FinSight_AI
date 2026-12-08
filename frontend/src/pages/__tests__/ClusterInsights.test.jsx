import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ClusterInsights from "../ClusterInsights";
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
  getUserSegmentation: vi.fn(),
  getClusterPcaData: vi.fn(),
}));

const mockSegmentation = {
  hasData: true,
  segmentation: {
    available: true,
    cluster_id: 2,
    cluster_name: "Balanced Spender",
    description: "Moderate savings with controlled discretionary expenditures across multiple living categories.",
    model_version: "kmeans-v1.0",
    recommendation: "Target a 5% increase in your monthly automated savings deposit.",
    pca_coordinates: { x: 0.42, y: -0.15 },
  },
  features: {
    income: 85000,
    savings_rate: 35.5,
    discretionary_ratio: 0.28,
  },
};

const mockPcaData = {
  pca_points: [
    { x: -1.2, y: 0.5, cluster_id: 0, cluster_name: "Disciplined Saver" },
    { x: 0.4, y: -0.1, cluster_id: 2, cluster_name: "Balanced Spender" },
  ],
  centroids: [
    { x: -1.1, y: 0.4, cluster_id: 0, cluster_name: "Disciplined Saver" },
    { x: 0.5, y: -0.2, cluster_id: 2, cluster_name: "Balanced Spender" },
  ],
  total_explained_variance: 0.962,
  cluster_sizes: { "0": 200, "1": 180, "2": 220 },
  metrics: {
    silhouette_score: 0.41,
    davies_bouldin_index: 1.01,
  },
};

describe("ClusterInsights Page Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getUserSegmentation.mockResolvedValue(mockSegmentation);
    api.getClusterPcaData.mockResolvedValue(mockPcaData);
  });

  it("renders cluster persona name, archetype description, and recommendations", async () => {
    render(
      <MemoryRouter>
        <ClusterInsights />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText("Balanced Spender").length).toBeGreaterThanOrEqual(1);
      expect(
        screen.getByText(/Moderate savings with controlled discretionary expenditures/i)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Target a 5% increase in your monthly automated savings/i)
      ).toBeInTheDocument();
    });
  });

  it("renders model diagnostics with total variance and cluster sizes", async () => {
    render(
      <MemoryRouter>
        <ClusterInsights />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/96\.2%/).length).toBeGreaterThanOrEqual(1);
    });
  });

  it("displays error banner when segmentation service fails", async () => {
    api.getUserSegmentation.mockRejectedValue(new Error("K-Means service offline"));

    render(
      <MemoryRouter>
        <ClusterInsights />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/K-Means service offline/i)).toBeInTheDocument();
    });
  });

  it("renders empty state with Upload CSV CTA when hasData is false", async () => {
    api.getUserSegmentation.mockResolvedValue({
      success: true,
      hasData: false,
      transactionCount: 0,
      features: null,
      segmentation: null,
    });

    render(
      <MemoryRouter>
        <ClusterInsights />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/no transaction data recorded yet/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /upload csv/i })).toBeInTheDocument();
    });

    expect(screen.queryByText(/your behavioral archetype/i)).not.toBeInTheDocument();
  });
});
