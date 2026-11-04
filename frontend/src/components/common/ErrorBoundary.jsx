import React from "react";
import Button from "../ui/Button";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    window.location.href = "/";
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            background: "var(--bg-base, #0b1120)",
            color: "var(--text-primary, #e8edf6)",
            fontFamily: "Inter, sans-serif",
          }}
        >
          <div
            style={{
              maxWidth: "520px",
              width: "100%",
              background: "var(--bg-card, #101a2a)",
              border: "1px solid var(--border-card, #253246)",
              borderRadius: "16px",
              padding: "36px 32px",
              textAlign: "center",
              boxShadow: "0 20px 40px rgba(0, 0, 0, 0.4)",
            }}
          >
            <div
              style={{
                fontSize: "3rem",
                marginBottom: "16px",
                display: "inline-block",
                padding: "16px",
                borderRadius: "50%",
                background: "rgba(239, 68, 68, 0.12)",
                color: "#ef4444",
              }}
            >
              ⚠️
            </div>

            <h2 style={{ margin: "0 0 10px 0", fontSize: "1.5rem", fontWeight: "700" }}>
              Something went wrong
            </h2>

            <p style={{ margin: "0 0 24px 0", fontSize: "0.95rem", color: "var(--text-secondary, #95a3b8)", lineHeight: "1.5" }}>
              An unexpected render error occurred in the application. Your financial records remain securely isolated and unaffected.
            </p>

            {this.state.error && (
              <div
                style={{
                  background: "var(--bg-surface, #0e1727)",
                  border: "1px solid var(--border-subtle, #1f2e46)",
                  borderRadius: "8px",
                  padding: "12px",
                  marginBottom: "24px",
                  textAlign: "left",
                  fontSize: "0.8rem",
                  fontFamily: "monospace",
                  color: "#fca5a5",
                  maxHeight: "120px",
                  overflowY: "auto",
                  wordBreak: "break-all",
                }}
              >
                {this.state.error.toString()}
              </div>
            )}

            <div style={{ display: "flex", gap: "12px", justifyContent: "center" }}>
              <Button variant="primary" onClick={this.handleReload}>
                ↻ Reload Application
              </Button>
              <Button variant="secondary" onClick={this.handleReset}>
                Go to Dashboard
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
