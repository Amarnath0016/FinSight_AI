import { useEffect } from "react";

function Modal({
  isOpen = false,
  onClose,
  title,
  description,
  children,
  footer = null,
  size = "md",
}) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape" && onClose) {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    const origOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = origOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidths = {
    sm: "420px",
    md: "580px",
    lg: "780px",
    xl: "980px",
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        backgroundColor: "rgba(3, 7, 18, 0.75)",
        backdropFilter: "blur(4px)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) {
          onClose();
        }
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: maxWidths[size] || maxWidths.md,
          background: "var(--bg-card, #101a2a)",
          border: "1px solid var(--border-card, #253246)",
          borderRadius: "16px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.55)",
          display: "flex",
          flexDirection: "column",
          maxHeight: "90vh",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "18px 24px",
            borderBottom: "1px solid var(--border-subtle, #1f2e46)",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div>
            {title && (
              <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: "700", color: "var(--text-primary, #e8edf6)" }}>
                {title}
              </h3>
            )}
            {description && (
              <p style={{ margin: "4px 0 0 0", fontSize: "0.85rem", color: "var(--text-secondary, #95a3b8)" }}>
                {description}
              </p>
            )}
          </div>
          {onClose && (
            <button
              onClick={onClose}
              aria-label="Close dialog"
              style={{
                background: "transparent",
                border: "none",
                color: "var(--text-muted, #8190a5)",
                fontSize: "1.25rem",
                cursor: "pointer",
                padding: "4px 8px",
                borderRadius: "6px",
                lineHeight: 1,
              }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Body */}
        <div
          style={{
            padding: "20px 24px",
            overflowY: "auto",
            color: "var(--text-primary, #e8edf6)",
            fontSize: "0.95rem",
          }}
        >
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div
            style={{
              padding: "16px 24px",
              borderTop: "1px solid var(--border-subtle, #1f2e46)",
              display: "flex",
              justifyContent: "flex-end",
              gap: "12px",
              background: "var(--bg-surface, #0e1727)",
            }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export default Modal;
