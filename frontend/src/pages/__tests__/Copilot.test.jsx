import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Copilot from "../Copilot";
import * as api from "../../services/api";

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
  getCopilotHistory: vi.fn(),
  sendCopilotMessage: vi.fn(),
  clearCopilotHistory: vi.fn(),
}));

const mockHistory = [
  {
    role: "user",
    content: "What is my current savings rate?",
    source: "user_data",
    timestamp: "2026-03-01T10:00:00.000Z",
  },
  {
    role: "assistant",
    content: "Based on your data, your savings rate is 50%. You saved ₹5,68,704 out of ₹11,47,000 inflow.",
    source: "user_data",
    timestamp: "2026-03-01T10:00:05.000Z",
  },
  {
    role: "assistant",
    content: "The 50/30/20 rule suggests allocating 50% to needs, 30% to wants, and 20% to savings.",
    source: "general_education",
    timestamp: "2026-03-01T10:05:00.000Z",
  },
];

describe("Copilot Page Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getCopilotHistory.mockResolvedValue(mockHistory);
    api.sendCopilotMessage.mockResolvedValue({
      message: {
        role: "assistant",
        content: "Here is your 3-month projected spend based on your ledger.",
        source: "ml_forecast",
        timestamp: new Date().toISOString(),
      },
    });
    api.clearCopilotHistory.mockResolvedValue({ success: true });

    // Mock scrollIntoView
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("loads conversation history and renders suggested questions", async () => {
    render(
      <MemoryRouter>
        <Copilot />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("What is my current savings rate?")).toBeInTheDocument();
      expect(screen.getByText(/your savings rate is 50%/i)).toBeInTheDocument();
      expect(screen.getByText(/The 50\/30\/20 rule suggests/i)).toBeInTheDocument();
    });

    // Check suggested questions are rendered
    expect(screen.getByRole("button", { name: /📊 Health Score/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /💳 Top Spending/i })).toBeInTheDocument();
  });

  it("renders source badges for grounded user data and educational RAG responses", async () => {
    render(
      <MemoryRouter>
        <Copilot />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("✓ Grounded in your data")).toBeInTheDocument();
      expect(screen.getByText("📖 Financial Education (RAG)")).toBeInTheDocument();
    });
  });

  it("submits question in input box and displays assistant response", async () => {
    render(
      <MemoryRouter>
        <Copilot />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Ask about your health score/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/Ask about your health score/i);
    const sendBtn = screen.getByRole("button", { name: /Send/i });

    fireEvent.change(input, { target: { value: "Forecast my next 3 months" } });
    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(api.sendCopilotMessage).toHaveBeenCalledWith("Forecast my next 3 months");
      expect(
        screen.getByText("Here is your 3-month projected spend based on your ledger.")
      ).toBeInTheDocument();
      expect(screen.getByText("📈 ML Forecast Model")).toBeInTheDocument();
    });
  });

  it("opens modal and clears chat history when confirmed", async () => {
    render(
      <MemoryRouter>
        <Copilot />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Clear Conversation/i })).toBeInTheDocument();
    });

    // Click clear conversation button
    const clearBtn = screen.getByRole("button", { name: /Clear Conversation/i });
    fireEvent.click(clearBtn);

    // Confirmation modal should appear
    expect(screen.getByText(/Clear Conversation History/i)).toBeInTheDocument();

    // Confirm button inside modal
    const confirmDeleteBtn = screen.getByRole("button", { name: /Clear All Messages/i });
    fireEvent.click(confirmDeleteBtn);

    await waitFor(() => {
      expect(api.clearCopilotHistory).toHaveBeenCalledTimes(1);
      expect(
        screen.getByText(/Conversation history cleared/i)
      ).toBeInTheDocument();
    });
  });
});
