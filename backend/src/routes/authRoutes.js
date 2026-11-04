const express = require("express");
const {
  register,
  login,
  refresh,
  getMe,
  logout,
} = require("../controllers/authController");
const { protect } = require("../middleware/auth.middleware");
const { authLimiter } = require("../middleware/rateLimit.middleware");
const validate = require("../middleware/validate.middleware");
const {
  registerSchema,
  loginSchema,
} = require("../validators/auth.validator");

const router = express.Router();

// Public routes with brute-force rate limiting (10 attempts per 15 min) and Zod schema validation
router.post("/register", authLimiter, validate(registerSchema), register);
router.post("/login", authLimiter, validate(loginSchema), login);
router.post("/refresh", refresh);
router.post("/logout", logout);

// Protected routes
router.get("/me", protect, getMe);

module.exports = router;
