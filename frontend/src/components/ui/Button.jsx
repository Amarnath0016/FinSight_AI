function Button({
  children,
  variant = "primary",
  size = "md",
  isLoading = false,
  disabled = false,
  icon = null,
  className = "",
  type = "button",
  onClick,
  style = {},
  ...rest
}) {
  const baseStyles = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    fontWeight: "600",
    borderRadius: "10px",
    border: "1px solid transparent",
    cursor: disabled || isLoading ? "not-allowed" : "pointer",
    opacity: disabled || isLoading ? 0.6 : 1,
    transition: "all 0.18s ease-in-out",
    textDecoration: "none",
    userSelect: "none",
  };

  const sizes = {
    sm: { padding: "6px 12px", fontSize: "0.8rem" },
    md: { padding: "10px 18px", fontSize: "0.9rem" },
    lg: { padding: "14px 24px", fontSize: "1rem" },
  };

  const variants = {
    primary: {
      background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
      color: "#071b17",
      boxShadow: "0 2px 10px rgba(16, 185, 129, 0.25)",
      border: "1px solid rgba(16, 185, 129, 0.3)",
    },
    secondary: {
      background: "var(--bg-card, #101a2a)",
      color: "var(--text-primary, #e8edf6)",
      border: "1px solid var(--border-color, #202c3d)",
    },
    danger: {
      background: "rgba(239, 68, 68, 0.15)",
      color: "#ef4444",
      border: "1px solid rgba(239, 68, 68, 0.35)",
    },
    ghost: {
      background: "transparent",
      color: "var(--text-secondary, #95a3b8)",
      border: "1px solid transparent",
    },
    outline: {
      background: "transparent",
      color: "var(--text-primary, #e8edf6)",
      border: "1px solid var(--border-card, #253246)",
    },
  };

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      onClick={onClick}
      className={`finsight-btn ${className}`}
      style={{
        ...baseStyles,
        ...(sizes[size] || sizes.md),
        ...(variants[variant] || variants.primary),
        ...style,
      }}
      {...rest}
    >
      {isLoading ? (
        <>
          <span
            style={{
              width: "14px",
              height: "14px",
              border: "2px solid currentColor",
              borderRightColor: "transparent",
              borderRadius: "50%",
              display: "inline-block",
              animation: "spin 0.75s linear infinite",
            }}
          />
          <span>Loading...</span>
        </>
      ) : (
        <>
          {icon && <span className="btn-icon">{icon}</span>}
          {children}
        </>
      )}
    </button>
  );
}

export default Button;
