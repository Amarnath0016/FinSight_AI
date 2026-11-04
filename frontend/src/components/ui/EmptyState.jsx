import { Link } from "react-router-dom";
import Button from "./Button";

function EmptyState({
  icon = "📭",
  title = "No data available",
  description = "No records match the current criteria or no activity has been logged yet.",
  actionLabel = null,
  onAction = null,
  actionHref = null,
  children = null,
  className = "",
  style = {},
}) {
  return (
    <div
      className={`empty-state-card ${className}`}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "48px 24px",
        borderRadius: "14px",
        background: "var(--bg-card, #101a2a)",
        border: "1px dashed var(--border-card, #253246)",
        margin: "16px 0",
        ...style,
      }}
    >
      <div
        style={{
          fontSize: "2.75rem",
          marginBottom: "16px",
          display: "grid",
          placeItems: "center",
          width: "72px",
          height: "72px",
          borderRadius: "50%",
          background: "rgba(255, 255, 255, 0.04)",
        }}
      >
        {icon}
      </div>

      <h3 style={{ margin: "0 0 8px 0", fontSize: "1.2rem", fontWeight: "700", color: "var(--text-primary, #e8edf6)" }}>
        {title}
      </h3>

      <p
        style={{
          margin: "0 0 24px 0",
          fontSize: "0.92rem",
          color: "var(--text-secondary, #95a3b8)",
          maxWidth: "460px",
          lineHeight: "1.5",
        }}
      >
        {description}
      </p>

      {actionLabel && (
        <div>
          {actionHref ? (
            <Link to={actionHref} style={{ textDecoration: "none" }}>
              <Button variant="primary">{actionLabel}</Button>
            </Link>
          ) : (
            <Button variant="primary" onClick={onAction}>
              {actionLabel}
            </Button>
          )}
        </div>
      )}

      {children && <div style={{ marginTop: "16px" }}>{children}</div>}
    </div>
  );
}

export default EmptyState;
