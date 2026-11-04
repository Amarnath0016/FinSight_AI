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
});
