const rateLimit = require("express-rate-limit");
const { env } = require("../config/env");

/**
 * General API Rate Limiter
 * Restricts overall request velocity to prevent denial-of-service.
 */
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: env.NODE_ENV === "test" ? 1000 : 200, // Generous limit in tests
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests from this IP address. Please try again after 15 minutes.",
  },
});

/**
 * Strict Authentication Rate Limiter (Brute Force Defense)
 * Applied to /api/auth/login and /api/auth/register.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: env.NODE_ENV === "test" ? 1000 : 10, // Generous limit in automated tests, strict 10 in production
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Please try again after 15 minutes.",
  },
});

module.exports = {
  generalLimiter,
  authLimiter,
};
