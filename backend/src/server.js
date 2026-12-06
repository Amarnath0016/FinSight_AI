const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { env } = require("./config/env");
const app = require("./app");
const connectDB = require("./config/db");
const { seedDemoData } = require("./scripts/seed");

const PORT = env.PORT || 5001;

async function isMlServiceHealthy(baseUrl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1000);
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function ensureLocalMlService() {
  if (env.NODE_ENV === "production") return null;

  let mlUrl;
  try {
    mlUrl = new URL(env.ML_SERVICE_URL);
  } catch {
    return null;
  }

  if (mlUrl.hostname !== "127.0.0.1" && mlUrl.hostname !== "localhost") {
    return null;
  }

  const baseUrl = mlUrl.origin;
  if (await isMlServiceHealthy(baseUrl)) {
    console.log(`Python ML microservice detected at ${baseUrl}`);
    return null;
  }

  const mlDir = path.resolve(__dirname, "../../ml-service");
  const mainPy = path.join(mlDir, "app", "main.py");
  if (!fs.existsSync(mainPy)) {
    return null;
  }

  const venvPython = path.join(mlDir, ".venv", "bin", "python3");
  const pythonBin = fs.existsSync(venvPython) ? venvPython : "python3";
  const mlPort = mlUrl.port || "8000";

  const child = spawn(
    pythonBin,
    ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", mlPort],
    {
      cwd: mlDir,
      env: {
        ...process.env,
        PORT: mlPort,
        ENVIRONMENT: env.NODE_ENV || "development",
        ML_API_KEY: env.ML_API_KEY || "finsight-dev-test-key",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );

  child.on("error", (err) => {
    console.warn("Could not auto-start Python ML microservice:", err.message);
  });

  const stopChild = () => {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  };
  process.once("exit", stopChild);
  process.once("SIGINT", () => {
    stopChild();
    process.exit(0);
  });
  process.once("SIGTERM", () => {
    stopChild();
    process.exit(0);
  });

  // Wait up to 6s for uvicorn to bind and load models
  for (let i = 0; i < 24; i++) {
    if (child.exitCode !== null) break;
    if (await isMlServiceHealthy(baseUrl)) {
      console.log(`Python ML microservice auto-started at ${baseUrl}`);
      return child;
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  console.warn(`Python ML microservice did not respond within timeout at ${baseUrl}; fallback heuristics remain active.`);
  return child;
}

async function startServer() {
  await connectDB();

  try {
    await seedDemoData({ onlyIfMissing: true });
  } catch (err) {
    console.warn("Demo seed check skipped:", err.message);
  }

  await ensureLocalMlService();

  app.listen(PORT, () => {
    console.log(`FinSight AI backend running at http://localhost:${PORT}`);
  });
}

startServer();
