const { env } = require("./config/env");
const app = require("./app");
const connectDB = require("./config/db");
const { seedDemoData } = require("./scripts/seed");

const PORT = env.PORT || 5001;

async function startServer() {
  await connectDB();

  try {
    await seedDemoData({ onlyIfMissing: true });
  } catch (err) {
    console.warn("Demo seed check skipped:", err.message);
  }

  app.listen(PORT, () => {
    console.log(`FinSight AI backend running at http://localhost:${PORT}`);
  });
}

startServer();
