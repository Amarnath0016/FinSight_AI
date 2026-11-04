function Skeleton({
  variant = "text",
  width,
  height,
  count = 1,
  className = "",
  style = {},
}) {
  const getVariantStyles = () => {
    switch (variant) {
      case "circular":
        return {
          borderRadius: "50%",
          width: width || "40px",
          height: height || width || "40px",
        };
      case "rectangular":
        return {
          borderRadius: "8px",
          width: width || "100%",
          height: height || "120px",
        };
      case "card":
        return {
          borderRadius: "14px",
          width: width || "100%",
          height: height || "200px",
          padding: "20px",
        };
      case "text":
      default:
        return {
          borderRadius: "4px",
          width: width || "100%",
          height: height || "16px",
          margin: "4px 0",
        };
    }
  };

  const baseStyle = {
    background: "linear-gradient(90deg, rgba(31, 46, 70, 0.4) 25%, rgba(45, 65, 96, 0.7) 50%, rgba(31, 46, 70, 0.4) 75%)",
    backgroundSize: "200% 100%",
    animation: "shimmer 1.5s infinite",
    display: "inline-block",
    ...getVariantStyles(),
    ...style,
  };

  if (count > 1) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "8px", width: "100%" }}>
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className={`skeleton-pulse ${className}`} style={baseStyle} />
        ))}
      </div>
    );
  }

  return <div className={`skeleton-pulse ${className}`} style={baseStyle} />;
}

export default Skeleton;
