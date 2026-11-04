import Skeleton from "../ui/Skeleton";

function PageSkeleton() {
  return (
    <div
      style={{
        padding: "32px",
        minHeight: "100vh",
        background: "var(--bg-base, #0b1120)",
        display: "flex",
        flexDirection: "column",
        gap: "24px",
      }}
    >
      {/* Header Skeleton */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ width: "300px" }}>
          <Skeleton variant="text" width="120px" height="14px" />
          <Skeleton variant="text" width="260px" height="28px" style={{ margin: "8px 0" }} />
          <Skeleton variant="text" width="340px" height="16px" />
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <Skeleton variant="rectangular" width="110px" height="38px" style={{ borderRadius: "8px" }} />
          <Skeleton variant="rectangular" width="130px" height="38px" style={{ borderRadius: "8px" }} />
        </div>
      </div>

      {/* KPI Cards Row Skeleton */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: "16px",
        }}
      >
        <Skeleton variant="card" height="120px" />
        <Skeleton variant="card" height="120px" />
        <Skeleton variant="card" height="120px" />
        <Skeleton variant="card" height="120px" />
        <Skeleton variant="card" height="120px" />
      </div>

      {/* Main Charts Row Skeleton */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(400px, 1fr))",
          gap: "20px",
        }}
      >
        <Skeleton variant="card" height="340px" />
        <Skeleton variant="card" height="340px" />
      </div>
    </div>
  );
}

export default PageSkeleton;
