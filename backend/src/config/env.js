const path = require("path");
const dotenv = require("dotenv");

// Load environment variables from .env file
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

/**
 * Validates required environment variables and enforces security constraints.
 * Throws an explicit error if critical secrets are missing or insecure.
 *
 * @param {Object} envSource - Environment variables source object (defaults to process.env)
 * @returns {Object} Validated and typed configuration object
 */
function validateEnv(envSource = process.env) {
  const errors = [];

  const MONGODB_URI = envSource.MONGODB_URI ? String(envSource.MONGODB_URI).trim() : "";
  const JWT_SECRET = envSource.JWT_SECRET ? String(envSource.JWT_SECRET).trim() : "";
  const CLIENT_URL = envSource.CLIENT_URL ? String(envSource.CLIENT_URL).trim() : "";

  // 1. Validate MONGODB_URI
  if (!MONGODB_URI) {
    errors.push("MONGODB_URI is required for database persistence.");
  }

  // 2. Validate JWT_SECRET (Strict security constraint: minimum 32 characters)
  if (!JWT_SECRET) {
    errors.push("JWT_SECRET is required for cryptographically signing authentication tokens.");
  } else if (JWT_SECRET.length < 32) {
    errors.push(`JWT_SECRET must be at least 32 characters long for production security (currently ${JWT_SECRET.length} characters).`);
  }

  // 3. Validate CLIENT_URL
  if (!CLIENT_URL) {
    errors.push("CLIENT_URL is required to restrict CORS access to authorized origins.");
  }

  const isProduction = (envSource.NODE_ENV || "development") === "production";

  // 4. Validate JWT_REFRESH_SECRET (Required in production with min 32 chars)
  const JWT_REFRESH_SECRET = envSource.JWT_REFRESH_SECRET ? String(envSource.JWT_REFRESH_SECRET).trim() : "";
  if (isProduction && !JWT_REFRESH_SECRET) {
    errors.push("JWT_REFRESH_SECRET is required in production environment (minimum 32 characters).");
  } else if (JWT_REFRESH_SECRET && JWT_REFRESH_SECRET.length < 32) {
    errors.push(`JWT_REFRESH_SECRET must be at least 32 characters long for production security (currently ${JWT_REFRESH_SECRET.length} characters).`);
  }

  // 5. Validate ML_API_KEY (Required in production)
  const ML_API_KEY = envSource.ML_API_KEY
    ? String(envSource.ML_API_KEY).trim()
    : envSource.ML_SERVICE_API_KEY
    ? String(envSource.ML_SERVICE_API_KEY).trim()
    : "";
  if (isProduction && !ML_API_KEY) {
    errors.push("ML_API_KEY is required in production environment for secure ML microservice communication.");
  }

  if (errors.length > 0) {
    throw new Error(`[FinSight Security] Environment configuration failed:\n- ${errors.join("\n- ")}`);
  }

  return {
    NODE_ENV: envSource.NODE_ENV || "development",
    PORT: Number(envSource.PORT) || 5001,
    MONGODB_URI,
    JWT_SECRET,
    JWT_REFRESH_SECRET: JWT_REFRESH_SECRET || `${JWT_SECRET}_refresh_token_fallback_salt_32c`,
    CLIENT_URL,
    ML_SERVICE_URL: envSource.ML_SERVICE_URL || "http://127.0.0.1:8000",
    ML_API_KEY,
    LLM_API_KEY: envSource.LLM_API_KEY || "",
  };
}

// Perform validation on module load (unless explicitly in a test suite mocking process.env)
let validatedEnv;
try {
  validatedEnv = validateEnv(process.env);
} catch (err) {
  // If running in test mode where test file hasn't setup mock env yet, provide fallback or allow tests to catch
  if (process.env.NODE_ENV === "test") {
    // In test runner, provide a valid fallback if process.env was unpopulated, but allow validateEnv to be tested directly
    validatedEnv = {
      NODE_ENV: "test",
      PORT: 5001,
      MONGODB_URI: "mongodb://127.0.0.1:27017/finsight_test",
      JWT_SECRET: "test_secret_key_at_least_32_characters_long_for_security!",
      JWT_REFRESH_SECRET: "test_refresh_secret_key_at_least_32_chars_long!",
      CLIENT_URL: "http://localhost:5173",
      ML_SERVICE_URL: "http://127.0.0.1:8000",
      LLM_API_KEY: "",
    };
  } else {
    console.error(err.message);
    process.exit(1);
  }
}

module.exports = {
  env: validatedEnv,
  validateEnv,
};
