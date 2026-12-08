import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Upload from "../Upload";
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
  previewCsvUpload: vi.fn(),
  commitCsvUpload: vi.fn(),
  loadDemoData: vi.fn().mockResolvedValue({ success: true, message: "Loaded 84 demo transactions." }),
  clearDemoData: vi.fn().mockResolvedValue({ success: true, message: "Removed 84 demo transactions." }),
}));

describe("Upload Page & CSV Preview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders upload drag and drop dropzone initially", () => {
    render(
      <MemoryRouter>
        <Upload />
      </MemoryRouter>
    );

    expect(screen.getByText(/drag and drop your transaction csv here/i)).toBeInTheDocument();
    expect(screen.getByText(/browse files/i)).toBeInTheDocument();
  });

  it("selects CSV file and displays preview on submit", async () => {
    const mockPreviewResult = {
      filename: "statement.csv",
      summary: {
        totalRows: 3,
        validCount: 2,
        invalidCount: 1,
        duplicateCount: 0,
        totalIncome: 65000,
        totalExpenses: 25000,
      },
      validTransactions: [
        { date: "2026-10-01", title: "TechCorp Salary", category: "Salary", type: "income", amount: 65000 },
        { date: "2026-10-05", title: "Apartment Rent", category: "Housing", type: "expense", amount: 25000 },
      ],
      invalidRows: [
        { rowNumber: 3, data: { amount: "INVALID" }, reasons: ["Amount must be a positive number"] },
      ],
    };

    api.previewCsvUpload.mockResolvedValueOnce(mockPreviewResult);

    render(
      <MemoryRouter>
        <Upload />
      </MemoryRouter>
    );

    const file = new File(["date,title,amount\n2026-10-01,Salary,65000"], "statement.csv", {
      type: "text/csv",
    });

    const fileInput = document.querySelector('input[type="file"]');
    expect(fileInput).toBeInTheDocument();

    fireEvent.change(fileInput, { target: { files: [file] } });

    // File selected, now click "Inspect & Preview"
    const previewBtn = screen.getByRole("button", { name: /inspect & preview/i });
    fireEvent.click(previewBtn);

    await waitFor(() => {
      expect(api.previewCsvUpload).toHaveBeenCalledWith(file);
      expect(screen.getByText("TOTAL ROWS PARSED")).toBeInTheDocument();
      expect(screen.getByText("TechCorp Salary")).toBeInTheDocument();
      expect(screen.getByText("Apartment Rent")).toBeInTheDocument();
      expect(screen.getAllByText(/rejected rows/i).length).toBeGreaterThan(0);
      expect(screen.getByRole("button", { name: /import 2 transactions/i })).toBeInTheDocument();
    });
  });

  it("displays detectedFormat, Auto badges with source tooltips, and sends category edits on commit", async () => {
    const mockBankPreview = {
      filename: "11_hdfc_style_statement.csv",
      detectedFormat: "debit-credit-columns",
      columnMapping: {
        date: "Date",
        title: "Narration",
        debit: "Withdrawal Amt.",
        credit: "Deposit Amt.",
      },
      summary: {
        totalRows: 2,
        validCount: 2,
        invalidCount: 0,
        duplicateCount: 0,
      },
      validTransactions: [
        {
          date: "2026-10-03",
          title: "Swiggy",
          merchant: "Swiggy",
          category: "Food",
          categorySource: "rule",
          categoryConfidence: 0.95,
          type: "expense",
          amount: 542,
        },
        {
          date: "2026-10-25",
          title: "Electric Plumber Home Repair",
          merchant: "Electric Plumber",
          category: "Uncategorized",
          categorySource: "default",
          categoryConfidence: 0,
          type: "expense",
          amount: 1200,
        },
      ],
      invalidRows: [],
    };

    api.previewCsvUpload.mockResolvedValueOnce(mockBankPreview);
    api.commitCsvUpload.mockResolvedValueOnce({
      success: true,
      insertedCount: 2,
      message: "Import processed: 2 inserted, 0 skipped.",
    });

    render(
      <MemoryRouter>
        <Upload />
      </MemoryRouter>
    );

    const file = new File(["Date,Narration,Withdrawal Amt.,Deposit Amt.\n03/10/26,UPI-SWIGGY,542,"], "11_hdfc_style_statement.csv", {
      type: "text/csv",
    });
    const fileInput = document.querySelector('input[type="file"]');
    fireEvent.change(fileInput, { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: /inspect & preview/i }));

    await waitFor(() => {
      expect(screen.getByText(/Detected: separate debit\/credit columns/i)).toBeInTheDocument();
      expect(screen.getByText("Auto")).toBeInTheDocument();
      expect(screen.getByTitle(/keyword rule/i)).toBeInTheDocument();
    });

    // User edits category of second row before committing
    const plumberSelect = screen.getByLabelText(/Category for Electric Plumber Home Repair/i);
    fireEvent.change(plumberSelect, { target: { value: "Housing" } });

    fireEvent.click(screen.getByRole("button", { name: /import 2 transactions/i }));

    await waitFor(() => {
      expect(api.commitCsvUpload).toHaveBeenCalledTimes(1);
      const sentTransactions = api.commitCsvUpload.mock.calls[0][0];
      expect(sentTransactions[1].category).toBe("Housing");
      expect(sentTransactions[1].categoryEdited).toBe(true);
    });
  });

  it("loads and clears demo data from the Upload page", async () => {
    render(
      <MemoryRouter>
        <Upload />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /load demo data/i }));
    await waitFor(() => {
      expect(api.loadDemoData).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/loaded 84 demo transactions/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /clear demo data/i }));
    await waitFor(() => {
      expect(api.clearDemoData).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/removed 84 demo transactions/i)).toBeInTheDocument();
    });
  });
});
