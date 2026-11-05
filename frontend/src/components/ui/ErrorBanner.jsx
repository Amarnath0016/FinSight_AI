import Button from "./Button";

function ErrorBanner({
  message = null,
  error = null,
  onRetry = null,
  onDismiss = null,
  className = "",
  style = {},
}) {
  const resolveMessage = () => {
    if (typeof message === "string" && message.trim()) return message.trim();
    if (message && typeof message.message === "string" && message.message.trim()) {
      return message.message.trim();
    }
    if (error) {
      if (typeof error === "string" && error.trim()) return error.trim();
      if (typeof error.message === "string" && error.message.trim()) return error.message.trim();
      if (typeof error === "object") {
        try {
          const str = String(error);
          if (str && str !== "[object Object]") return str;
        } catch {
          // ignore
        }
      }
      return "An unexpected error occurred.";
    }
    return null;
  };

  const displayMsg = resolveMessage();

  if (!displayMsg) return null;

  return (
    <div
      role="alert"
      className={`error-banner ${className}`}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "16px",
        padding: "14px 18px",
        borderRadius: "10px",
        background: "rgba(239, 68, 68, 0.12)",
        border: "1px solid rgba(239, 68, 68, 0.35)",
        color: "#fca5a5",
        margin: "12px 0",
        fontSize: "0.92rem",
        ...style,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <span style={{ fontSize: "1.25rem", color: "#ef4444" }}>⚠️</span>
        <span style={{ lineHeight: "1.4" }}>{displayMsg}</span>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
        {onRetry && (
          <Button variant="danger" size="sm" onClick={onRetry}>
            ↻ Retry
          </Button>
        )}
        {onDismiss && (
          <button
            onClick={onDismiss}
            aria-label="Dismiss error"
            style={{
              background: "transparent",
              border: "none",
              color: "#fca5a5",
              cursor: "pointer",
              fontSize: "1.1rem",
              padding: "4px",
              lineHeight: 1,
            }}
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
}

export default ErrorBanner;
