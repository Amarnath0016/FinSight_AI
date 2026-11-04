import { useId } from "react";

function Input({
  label,
  error,
  helperText,
  icon = null,
  prefix = null,
  suffix = null,
  id,
  name,
  type = "text",
  value,
  onChange,
  placeholder,
  disabled = false,
  required = false,
  className = "",
  containerStyle = {},
  style = {},
  ...rest
}) {
  const generatedId = useId();
  const inputId = id || name || generatedId;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px", ...containerStyle }}>
      {label && (
        <label
          htmlFor={inputId}
          style={{
            fontSize: "0.85rem",
            fontWeight: "500",
            color: "var(--text-secondary, #95a3b8)",
            display: "flex",
            alignItems: "center",
            gap: "4px",
          }}
        >
          {label}
          {required && <span style={{ color: "#ef4444" }}>*</span>}
        </label>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          background: "var(--input-bg, #0c1524)",
          border: `1px solid ${error ? "#ef4444" : "var(--input-border, #1f2e46)"}`,
          borderRadius: "8px",
          padding: "0 12px",
          transition: "border-color 0.2s ease",
          opacity: disabled ? 0.6 : 1,
        }}
      >
        {icon && (
          <span style={{ marginRight: "8px", color: "var(--text-muted, #8190a5)", display: "flex" }}>
            {icon}
          </span>
        )}
        {prefix && (
          <span style={{ marginRight: "6px", color: "var(--text-muted, #8190a5)", fontSize: "0.9rem" }}>
            {prefix}
          </span>
        )}

        <input
          id={inputId}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          className={className}
          style={{
            flex: 1,
            background: "transparent",
            border: "none",
            color: "var(--text-primary, #e8edf6)",
            padding: "10px 0",
            fontSize: "0.92rem",
            outline: "none",
            width: "100%",
            ...style,
          }}
          {...rest}
        />

        {suffix && (
          <span style={{ marginLeft: "6px", color: "var(--text-muted, #8190a5)", fontSize: "0.85rem" }}>
            {suffix}
          </span>
        )}
      </div>

      {error ? (
        <span style={{ fontSize: "0.8rem", color: "#ef4444", marginTop: "2px" }} role="alert">
          {error}
        </span>
      ) : helperText ? (
        <span style={{ fontSize: "0.8rem", color: "var(--text-muted, #8190a5)", marginTop: "2px" }}>
          {helperText}
        </span>
      ) : null}
    </div>
  );
}

export default Input;
