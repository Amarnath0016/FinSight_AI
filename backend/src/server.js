const { env } = require("./config/env");
const app = require("./app");
const connectDB = require("./config/db");

const PORT = env.PORT || 5001;

async function startServer() {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`FinSight AI backend running at http://localhost:${PORT}`);
  });
}

startServer();
