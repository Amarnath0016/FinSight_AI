import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Transactions from "../Transactions";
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
  getTransactionsPaged: vi.fn(),
  createTransaction: vi.fn(),
  updateTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
}));

const mockTransactionsPage1 = [
  {
    _id: "tx-1",
    title: "Fresh Groceries",
    merchant: "SuperMart",
    amount: 2450,
    type: "expense",
    category: "Food & Dining",
    categorySource: "rule",
    date: "2026-03-01",
  },
  {
    _id: "tx-2",
    title: "Salary Inflow",
    merchant: "Acme Corp",
    amount: 85000,
    type: "income",
    category: "Salary",
    categorySource: "csv",
    date: "2026-03-01",
  },
];

const mockTransactionsPage2 = [
  {
    _id: "tx-3",
    title: "Electricity Bill",
    merchant: "PowerGrid",
    amount: 1800,
    type: "expense",
    category: "Utilities",
    date: "2026-02-28",
  },
];

describe("Transactions Page Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    api.getTransactionsPaged.mockResolvedValue({
      data: mockTransactionsPage1,
      meta: {
        total: 3,
        page: 1,
        pages: 2,
        limit: 2,
      },
    });

    api.createTransaction.mockResolvedValue({
      _id: "tx-new",
      title: "New Fitness Plan",
      merchant: "FitGym",
      amount: 3000,
      type: "expense",
      category: "Health & Fitness",
      date: "2026-03-02",
    });

    api.updateTransaction.mockResolvedValue({
      _id: "tx-1",
      title: "Organic Fresh Groceries",
      merchant: "SuperMart",
      amount: 2800,
      type: "expense",
      category: "Food & Dining",
      date: "2026-03-01",
    });

    api.deleteTransaction.mockResolvedValue({
      success: true,
      id: "tx-1",
    });
  });

  it("renders transaction ledger and rows from API", async () => {
    render(
      <MemoryRouter>
        <Transactions />
      </MemoryRouter>
    );

    expect(screen.getByText(/All Transactions/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Fresh Groceries")).toBeInTheDocument();
      expect(screen.getByText("Salary Inflow")).toBeInTheDocument();
      expect(screen.getByText("SuperMart")).toBeInTheDocument();
    });
  });

  it("opens add transaction modal, fills inputs, and submits new transaction", async () => {
    render(
      <MemoryRouter>
        <Transactions />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Fresh Groceries")).toBeInTheDocument();
    });

    const addBtn = screen.getByRole("button", { name: /\+ add transaction/i });
    fireEvent.click(addBtn);

    // Modal should now be open
    expect(screen.getByRole("heading", { name: /add new transaction/i })).toBeInTheDocument();

    const titleInput = screen.getByPlaceholderText(/e\.g\. supermarket groceries/i);
    const amountInput = screen.getByPlaceholderText(/e\.g\. 1500/i);
    const categoryInput = screen.getByPlaceholderText(/e\.g\. food, utilities, loans/i);

    fireEvent.change(titleInput, { target: { value: "New Fitness Plan" } });
    fireEvent.change(amountInput, { target: { value: "3000" } });
    fireEvent.change(categoryInput, { target: { value: "Health & Fitness" } });

    const submitBtn = screen.getByRole("button", { name: /^save$/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(api.createTransaction).toHaveBeenCalledTimes(1);
      expect(api.createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "New Fitness Plan",
          amount: 3000,
          category: "Health & Fitness",
        })
      );
      expect(screen.getByText(/Transaction added successfully/i)).toBeInTheDocument();
    });
  });

  it("opens edit modal for existing transaction, modifies fields, and saves updates", async () => {
    render(
      <MemoryRouter>
        <Transactions />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Fresh Groceries")).toBeInTheDocument();
    });

    const editButtons = screen.getAllByRole("button", { name: /^edit$/i });
    fireEvent.click(editButtons[0]);

    // Modal should display transaction details
    expect(screen.getByRole("heading", { name: /edit transaction/i })).toBeInTheDocument();

    const titleInput = screen.getByPlaceholderText(/e\.g\. supermarket groceries/i);
    expect(titleInput).toHaveValue("Fresh Groceries");

    fireEvent.change(titleInput, { target: { value: "Organic Fresh Groceries" } });

    const saveBtn = screen.getByRole("button", { name: /^save$/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(api.updateTransaction).toHaveBeenCalledTimes(1);
      expect(api.updateTransaction).toHaveBeenCalledWith(
        "tx-1",
        expect.objectContaining({
          title: "Organic Fresh Groceries",
        })
      );
      expect(screen.getByText(/Transaction updated successfully/i)).toBeInTheDocument();
    });
  });

  it("opens delete confirmation modal and deletes transaction on confirm", async () => {
    render(
      <MemoryRouter>
        <Transactions />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Fresh Groceries")).toBeInTheDocument();
    });

    const deleteButtons = screen.getAllByRole("button", { name: /^delete$/i });
    fireEvent.click(deleteButtons[0]);

    expect(screen.getByRole("heading", { name: /confirm delete/i })).toBeInTheDocument();
    expect(screen.getByText(/are you sure you want to delete/i)).toBeInTheDocument();

    const confirmBtn = screen.getByRole("button", { name: /delete transaction/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(api.deleteTransaction).toHaveBeenCalledTimes(1);
      expect(api.deleteTransaction).toHaveBeenCalledWith("tx-1");
      expect(screen.getByText(/Transaction deleted successfully/i)).toBeInTheDocument();
    });
  });

  it("navigates pagination when clicking next page button", async () => {
    api.getTransactionsPaged
      .mockResolvedValueOnce({
        data: mockTransactionsPage1,
        meta: { total: 3, page: 1, pages: 2, limit: 2 },
      })
      .mockResolvedValueOnce({
        data: mockTransactionsPage2,
        meta: { total: 3, page: 2, pages: 2, limit: 2 },
      });

    render(
      <MemoryRouter>
        <Transactions />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Fresh Groceries")).toBeInTheDocument();
    });

    // Find page 2 button
    const page2Btn = screen.getByRole("button", { name: "2" });
    fireEvent.click(page2Btn);

    await waitFor(() => {
      expect(api.getTransactionsPaged).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 2,
        })
      );
    });
  });

  it("shows Auto badge on auto-categorized rows and sends applyToSimilar when checked in edit modal", async () => {
    render(
      <MemoryRouter>
        <Transactions />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Fresh Groceries")).toBeInTheDocument();
      expect(screen.getByText("Auto")).toBeInTheDocument();
      expect(screen.getByTitle(/keyword rule/i)).toBeInTheDocument();
    });

    const editButtons = screen.getAllByRole("button", { name: /^edit$/i });
    fireEvent.click(editButtons[0]);

    const applyCheckbox = screen.getByLabelText(/apply category to similar transactions/i);
    fireEvent.click(applyCheckbox);

    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(api.updateTransaction).toHaveBeenCalledWith(
        "tx-1",
        expect.objectContaining({
          applyToSimilar: true,
        })
      );
    });
  });
});
