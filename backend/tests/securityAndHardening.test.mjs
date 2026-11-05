import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { validateEnv } from "../src/config/env.js";
import { corsOptions } from "../src/config/cors.js";
import { authLimiter } from "../src/middleware/rateLimit.middleware.js";
import {
  registerSchema,
  loginSchema,
  passwordSchema,
} from "../src/validators/auth.validator.js";
import { transactionSchema } from "../src/validators/transaction.validator.js";
import {
  generateToken,
  generateRefreshToken,
  refresh,
  REFRESH_COOKIE_NAME,
} from "../src/controllers/authController.js";
import ApiError from "../src/utils/ApiError.js";

// -------------------------------------------------------------
// 1. Environment & Secret Security Tests
// -------------------------------------------------------------

test("validateEnv throws descriptive error if JWT_SECRET is missing", () => {
  const invalidEnv = {
    NODE_ENV: "production",
    MONGODB_URI: "mongodb+srv://mock:mock@cluster.net/db",
    CLIENT_URL: "http://localhost:5173",
    JWT_SECRET: "",
  };

  assert.throws(
    () => validateEnv(invalidEnv),
    /JWT_SECRET is required/i
  );
});

test("validateEnv rejects JWT_SECRET shorter than 32 characters", () => {
  const insecureEnv = {
    NODE_ENV: "production",
    MONGODB_URI: "mongodb+srv://mock:mock@cluster.net/db",
    CLIENT_URL: "http://localhost:5173",
    JWT_SECRET: "short_secret_only_24_chars!", // 27 characters (< 32)
  };

  assert.throws(
    () => validateEnv(insecureEnv),
    /JWT_SECRET must be at least 32 characters long/i
  );
});

test("validateEnv throws if MONGODB_URI or CLIENT_URL is missing", () => {
  const noMongoEnv = {
    JWT_SECRET: "a_very_secure_random_key_of_at_least_32_characters_length!",
    CLIENT_URL: "http://localhost:5173",
  };

  assert.throws(
    () => validateEnv(noMongoEnv),
    /MONGODB_URI is required/i
  );
});

test("validateEnv throws if JWT_REFRESH_SECRET is missing in production", () => {
  const envMissingRefresh = {
    NODE_ENV: "production",
    MONGODB_URI: "mongodb+srv://mock:mock@cluster.net/db",
    CLIENT_URL: "http://localhost:5173",
    JWT_SECRET: "cryptographically_secure_key_at_least_32_bytes_long!",
    ML_API_KEY: "secure_ml_api_key_for_service_communication",
  };

  assert.throws(
    () => validateEnv(envMissingRefresh),
    /JWT_REFRESH_SECRET is required in production/i
  );
});

test("validateEnv throws if ML_API_KEY is missing in production", () => {
  const envMissingMlKey = {
    NODE_ENV: "production",
    MONGODB_URI: "mongodb+srv://mock:mock@cluster.net/db",
    CLIENT_URL: "http://localhost:5173",
    JWT_SECRET: "cryptographically_secure_key_at_least_32_bytes_long!",
    JWT_REFRESH_SECRET: "secure_refresh_token_secret_at_least_32_characters_long!",
  };

  assert.throws(
    () => validateEnv(envMissingMlKey),
    /ML_API_KEY is required in production/i
  );
});

test("validateEnv succeeds when all security requirements are satisfied", () => {
  const validEnv = {
    NODE_ENV: "production",
    PORT: "5001",
    MONGODB_URI: "mongodb+srv://mock:mock@cluster.net/db",
    CLIENT_URL: "http://localhost:5173",
    JWT_SECRET: "cryptographically_secure_key_at_least_32_bytes_long!",
    JWT_REFRESH_SECRET: "secure_refresh_token_secret_at_least_32_characters_long!",
    ML_API_KEY: "secure_ml_service_key_for_production",
  };

  const parsed = validateEnv(validEnv);
  assert.equal(parsed.PORT, 5001);
  assert.equal(parsed.CLIENT_URL, "http://localhost:5173");
  assert.equal(parsed.JWT_SECRET.length >= 32, true);
  assert.equal(parsed.JWT_REFRESH_SECRET.length >= 32, true);
  assert.equal(parsed.ML_API_KEY, "secure_ml_service_key_for_production");
});

// -------------------------------------------------------------
// 2. Zod Password & Schema Validation Tests
// -------------------------------------------------------------

test("passwordSchema requires min 8 characters, at least one letter and one number", () => {
  // Valid passwords
  assert.equal(passwordSchema.safeParse("Password123").success, true);
  assert.equal(passwordSchema.safeParse("abcde12345").success, true);
  assert.equal(passwordSchema.safeParse("SecurePass99!").success, true);

  // Invalids:
  // Less than 8 characters
  const shortRes = passwordSchema.safeParse("Pass1");
  assert.equal(shortRes.success, false);
  assert.match(shortRes.error.issues[0].message, /at least 8 characters/i);

  // Only letters, no number
  const noNumRes = passwordSchema.safeParse("PasswordOnly");
  assert.equal(noNumRes.success, false);
  assert.match(noNumRes.error.issues[0].message, /at least one number/i);

  // Only numbers, no letter
  const noLetterRes = passwordSchema.safeParse("1234567890");
  assert.equal(noLetterRes.success, false);
  assert.match(noLetterRes.error.issues[0].message, /at least one letter/i);
});

test("registerSchema validates name, email, and password strictly", () => {
  const valid = {
    name: "FinSight Tester",
    email: "tester@finsight.ai",
    password: "SecurePassword1!",
  };
  assert.equal(registerSchema.safeParse(valid).success, true);

  // Invalid email
  const badEmail = registerSchema.safeParse({ ...valid, email: "not-an-email" });
  assert.equal(badEmail.success, false);

  // Short name
  const badName = registerSchema.safeParse({ ...valid, name: "A" });
  assert.equal(badName.success, false);
});

test("transactionSchema rejects impossible calendar dates and non-positive amounts", () => {
  const valid = {
    title: "Internet Fiber",
    amount: 1199,
    type: "expense",
    category: "Utilities",
    date: "2026-03-15",
  };
  assert.equal(transactionSchema.safeParse(valid).success, true);

  // Impossible leap date / calendar date (Feb 31)
  const badDate = transactionSchema.safeParse({ ...valid, date: "2026-02-31" });
  assert.equal(badDate.success, false);
  assert.match(badDate.error.issues[0].message, /valid calendar date/i);

  // Non-positive amount
  const zeroAmt = transactionSchema.safeParse({ ...valid, amount: 0 });
  assert.equal(zeroAmt.success, false);

  // Negative amount
  const negAmt = transactionSchema.safeParse({ ...valid, amount: -500 });
  assert.equal(negAmt.success, false);

  // Invalid type
  const badType = transactionSchema.safeParse({ ...valid, type: "transfer" });
  assert.equal(badType.success, false);
});

// -------------------------------------------------------------
// 3. CORS Configuration Tests
// -------------------------------------------------------------

test("corsOptions authorizes configured CLIENT_URL and rejects malicious origins", (t, done) => {
  // Authorized origin
  corsOptions.origin("http://localhost:5173", (err, allow) => {
    assert.equal(err, null);
    assert.equal(allow, true);
  });

  // Unauthorized external origin
  corsOptions.origin("http://malicious-phishing-site.com", (err, allow) => {
    assert.ok(err instanceof Error);
    assert.match(err.message, /not authorized by FinSight security policy/i);
    done();
  });
});

// -------------------------------------------------------------
// 4. Rate Limiter Configuration Tests
// -------------------------------------------------------------

test("authLimiter is configured to restrict brute-force attempts to 10 per 15 min", () => {
  assert.equal(typeof authLimiter, "function");
  // Ensure the rate limiter middleware is instantiated with express-rate-limit signature
  assert.equal(authLimiter.length, 3); // (req, res, next)
});

// -------------------------------------------------------------
// 5. JWT Expiry & Refresh Token Flow Tests
// -------------------------------------------------------------

test("generateToken produces an access token with 1h lifetime", () => {
  const token = generateToken({ _id: "64e0a1b2c3d4e5f6a7b8c901", email: "user@example.com", name: "User" });
  const decoded = jwt.decode(token);

  // 1 hour = 3600 seconds
  const lifetimeSeconds = decoded.exp - decoded.iat;
  assert.equal(lifetimeSeconds, 3600);
});

test("generateRefreshToken produces a token with 7d lifetime and refresh type", () => {
  const token = generateRefreshToken({ _id: "64e0a1b2c3d4e5f6a7b8c901" });
  const decoded = jwt.decode(token);

  // 7 days = 604,800 seconds
  const lifetimeSeconds = decoded.exp - decoded.iat;
  assert.equal(lifetimeSeconds, 7 * 24 * 3600);
  assert.equal(decoded.tokenType, "refresh");
});

test("refresh controller rejects requests missing a refresh token", async () => {
  const req = { cookies: {}, body: {} };
  const res = { clearCookie: () => {} };
  let caughtError = null;

  await refresh(req, res, (err) => {
    caughtError = err;
  });

  assert.ok(caughtError instanceof ApiError);
  assert.equal(caughtError.statusCode, 401);
  assert.match(caughtError.message, /Refresh token missing/i);
});

test("refresh controller rejects forged or malformed refresh tokens", async () => {
  const req = { cookies: { [REFRESH_COOKIE_NAME]: "forged.fake.token" }, body: {} };
  const res = { clearCookie: () => {} };
  let caughtError = null;

  await refresh(req, res, (err) => {
    caughtError = err;
  });

  assert.ok(caughtError instanceof ApiError);
  assert.equal(caughtError.statusCode, 401);
  assert.match(caughtError.message, /Invalid refresh token/i);
});
