const express = require("express");
const helmet = require("helmet");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
const { corsMiddleware } = require("./config/cors");
const { generalLimiter } = require("./middleware/rateLimit.middleware");
const { env } = require("./config/env");

const healthRoutes = require("./routes/healthRoutes");
const healthScoreRoutes = require("./routes/healthScoreRoutes");
const authRoutes = require("./routes/authRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const analyticsRoutes = require("./routes/analyticsRoutes");
const copilotRoutes = require("./routes/copilotRoutes");
const simulationRoutes = require("./routes/simulationRoutes");
const scenarioRoutes = require("./routes/scenarioRoutes");
const budgetRoutes = require("./routes/budgetRoutes");
const mlRoutes = require("./routes/mlRoutes");
const goalRoutes = require("./routes/goalRoutes");
const demoRoutes = require("./routes/demoRoutes");
const reportRoutes = require("./routes/reportRoutes");
const notFound = require("./middleware/notFound.middleware");
const errorHandler = require("./middleware/error.middleware");
const fs = require("fs");
const path = require("path");
const swaggerUi = require("swagger-ui-express");
const YAML = require("yaml");

const app = express();

// Security Headers via Helmet
app.use(helmet());

// HTTP Request Logging via Morgan (skipped during automated test execution)
if (env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}

// CORS Middleware with origin allow-list
app.use(corsMiddleware);

// Cookie Parser for httpOnly refresh tokens
app.use(cookieParser());

// Body Parsers with payload size limits
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true, limit: "5mb" }));

// Root welcome probe
app.get("/", (req, res) => {
  res.status(200).json({
    name: "FinSight AI API",
    status: "online",
    message: "Welcome to FinSight AI API",
    version: "1.0.0",
  });
});

// Swagger UI OpenAPI Documentation
try {
  const candidates = [
    path.join(__dirname, "../../docs/openapi.yaml"),
    path.join(__dirname, "../docs/openapi.yaml"),
    path.join(__dirname, "./docs/openapi.yaml"),
    "/app/docs/openapi.yaml",
  ];
  const openapiPath = candidates.find((p) => fs.existsSync(p));
  if (openapiPath) {
    const openapiYaml = fs.readFileSync(openapiPath, "utf8");
    const openapiDoc = YAML.parse(openapiYaml);
    app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openapiDoc));
  }
} catch (err) {
  console.warn("Swagger UI initialization notice:", err.message);
}

// Apply General Rate Limiter to all /api endpoints
app.use("/api", generalLimiter);

// API Routes
app.use("/api/health", healthRoutes);
app.use("/api/health-score", healthScoreRoutes);
app.use("/api/auth", authRoutes); // Auth routes have strict brute-force limiting on login & register
app.use("/api/transactions", transactionRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/copilot", copilotRoutes);
app.use("/api/simulate", simulationRoutes);
app.use("/api/scenarios", scenarioRoutes);
app.use("/api/budgets", budgetRoutes);
app.use("/api/ml", mlRoutes);
app.use("/api/goals", goalRoutes);
app.use("/api/demo", demoRoutes);
app.use("/api/reports", reportRoutes);

// 404 handler for unmatched routes
app.use(notFound);

// Centralized error handler
app.use(errorHandler);

module.exports = app;
