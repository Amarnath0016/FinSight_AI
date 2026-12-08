import { lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import ErrorBoundary from "./components/common/ErrorBoundary";
import PageSkeleton from "./components/common/PageSkeleton";

// React.lazy route splitting
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Transactions = lazy(() => import("./pages/Transactions"));
const SpendingBreakdown = lazy(() => import("./pages/SpendingBreakdown"));
const WhatIf = lazy(() => import("./pages/WhatIf"));
const Copilot = lazy(() => import("./pages/Copilot"));
const ClusterInsights = lazy(() => import("./pages/ClusterInsights"));
const RiskAnomalies = lazy(() => import("./pages/RiskAnomalies"));
const Forecast = lazy(() => import("./pages/Forecast"));
const Upload = lazy(() => import("./pages/Upload"));
const Goals = lazy(() => import("./pages/Goals"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));

function App() {
  return (
    <ErrorBoundary>
      <Router>
        <ThemeProvider>
          <AuthProvider>
            <Suspense fallback={<PageSkeleton />}>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <Dashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/transactions"
                  element={
                    <ProtectedRoute>
                      <Transactions />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/spending"
                  element={
                    <ProtectedRoute>
                      <SpendingBreakdown />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/what-if"
                  element={
                    <ProtectedRoute>
                      <WhatIf />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/copilot"
                  element={
                    <ProtectedRoute>
                      <Copilot />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/clusters"
                  element={
                    <ProtectedRoute>
                      <ClusterInsights />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/risk"
                  element={
                    <ProtectedRoute>
                      <RiskAnomalies />
                    </ProtectedRoute>
                  }
                />
                <Route path="/risk-anomalies" element={<Navigate to="/risk" replace />} />
                <Route
                  path="/forecast"
                  element={
                    <ProtectedRoute>
                      <Forecast />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/upload"
                  element={
                    <ProtectedRoute>
                      <Upload />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/goals"
                  element={
                    <ProtectedRoute>
                      <Goals />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </AuthProvider>
        </ThemeProvider>
      </Router>
    </ErrorBoundary>
  );
}

export default App;
