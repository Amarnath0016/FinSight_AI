import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Login from "../Login";

const mockLogin = vi.fn();
const mockNavigate = vi.fn();

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../../hooks/useAuth", () => ({
  useAuth: () => ({
    login: mockLogin,
    user: null,
  }),
}));

describe("Login Page Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders login form with inputs and submit button", () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    expect(screen.getByRole("heading", { name: /welcome back/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/you@domain.com/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/••••••••/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^log in$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /fill demo credentials/i })).toBeInTheDocument();
  });

  it("autofills demo credentials on button click", () => {
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const emailInput = screen.getByPlaceholderText(/you@domain.com/i);
    const passInput = screen.getByPlaceholderText(/••••••••/i);
    const autofillBtn = screen.getByRole("button", { name: /fill demo credentials/i });

    fireEvent.click(autofillBtn);

    expect(emailInput).toHaveValue("demo@finsight.ai");
    expect(passInput).toHaveValue("Password123!");
  });

  it("submits form and navigates on successful login", async () => {
    mockLogin.mockResolvedValueOnce({ email: "demo@finsight.ai", name: "Demo User" });

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const emailInput = screen.getByPlaceholderText(/you@domain.com/i);
    const passInput = screen.getByPlaceholderText(/••••••••/i);
    const submitBtn = screen.getByRole("button", { name: /^log in$/i });

    fireEvent.change(emailInput, { target: { value: "test@domain.com" } });
    fireEvent.change(passInput, { target: { value: "secret123" } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith("test@domain.com", "secret123");
      expect(mockNavigate).toHaveBeenCalledWith("/", { replace: true });
    });
  });

  it("displays error banner when login fails", async () => {
    mockLogin.mockRejectedValueOnce(new Error("Invalid email or password"));

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const emailInput = screen.getByPlaceholderText(/you@domain.com/i);
    const passInput = screen.getByPlaceholderText(/••••••••/i);
    const submitBtn = screen.getByRole("button", { name: /^log in$/i });

    fireEvent.change(emailInput, { target: { value: "wrong@domain.com" } });
    fireEvent.change(passInput, { target: { value: "wrongpass" } });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Invalid email or password");
    });
  });
});
