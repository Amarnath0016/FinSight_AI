const jwt = require("jsonwebtoken");
const User = require("../models/User");
const ApiError = require("../utils/ApiError");
const asyncHandler = require("../utils/asyncHandler");
const { env } = require("../config/env");
const {
  emailSchema,
  passwordSchema,
  registerSchema,
  loginSchema,
} = require("../validators/auth.validator");

const REFRESH_COOKIE_NAME = "finsight_refresh_token";

function getRefreshCookieOptions() {
  const isProd = env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
    path: "/api/auth",
  };
}

// Zod-backed helper functions for test compatibility and backward compatibility
function validateEmail(email) {
  const result = emailSchema.safeParse(email);
  return result.success;
}

function validateRegisterInput(body = {}) {
  const result = registerSchema.safeParse(body);
  return result.success;
}

function validateLoginInput(body = {}) {
  const result = loginSchema.safeParse(body);
  return result.success;
}

/**
 * Generates an Access Token with 1-hour expiry
 */
function generateToken(user) {
  return jwt.sign(
    {
      id: user._id ? user._id.toString() : user.id,
      email: user.email,
      name: user.name,
      role: user.role || "user",
    },
    env.JWT_SECRET,
    { expiresIn: "1h" }
  );
}

/**
 * Generates a Refresh Token with 7-day expiry
 */
function generateRefreshToken(user) {
  return jwt.sign(
    {
      id: user._id ? user._id.toString() : user.id,
      tokenType: "refresh",
    },
    env.JWT_REFRESH_SECRET || env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

// POST /api/auth/register
const register = asyncHandler(async (req, res) => {
  const parseResult = registerSchema.safeParse(req.body);
  if (!parseResult.success) {
    const issues = parseResult.error.issues || [];
    const errorMsg = issues.map((e) => e.message).join("; ");
    throw ApiError.badRequest(errorMsg || "Invalid registration details provided.");
  }

  const { name, email, password } = parseResult.data;
  const normalizedEmail = email.toLowerCase();

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    throw new ApiError(409, "An account with this email address already exists.");
  }

  const user = await User.create({
    name,
    email,
    password,
  });

  const accessToken = generateToken(user);
  const refreshToken = generateRefreshToken(user);

  // Set httpOnly SameSite refresh token cookie
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());

  return res.status(201).json({
    success: true,
    message: "Account registered successfully.",
    token: accessToken,
    refreshToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const parseResult = loginSchema.safeParse(req.body);
  if (!parseResult.success) {
    const issues = parseResult.error.issues || [];
    const errorMsg = issues.map((e) => e.message).join("; ");
    throw ApiError.badRequest(errorMsg || "Please provide valid email and password.");
  }

  const { email, password } = parseResult.data;
  const normalizedEmail = email.toLowerCase();

  const user = await User.findOne({ email: normalizedEmail }).select("+password");
  if (!user) {
    throw new ApiError(401, "Invalid email or password.");
  }

  const isMatch = await user.matchPassword(password);
  if (!isMatch) {
    throw new ApiError(401, "Invalid email or password.");
  }

  const accessToken = generateToken(user);
  const refreshToken = generateRefreshToken(user);

  // Set httpOnly SameSite refresh token cookie
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());

  return res.status(200).json({
    success: true,
    message: "Logged in successfully.",
    token: accessToken,
    refreshToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

// POST /api/auth/refresh
const refresh = asyncHandler(async (req, res) => {
  const tokenFromCookie = req.cookies?.[REFRESH_COOKIE_NAME];
  const tokenFromBody = req.body?.refreshToken;
  const token = tokenFromCookie || tokenFromBody;

  if (!token) {
    throw new ApiError(401, "Refresh token missing. Please log in again.");
  }

  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET || env.JWT_SECRET);

    if (decoded.tokenType !== "refresh") {
      throw new ApiError(401, "Invalid token type for refresh endpoint.");
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      throw new ApiError(401, "User not found or session terminated.");
    }

    const newAccessToken = generateToken(user);
    const newRefreshToken = generateRefreshToken(user);

    // Roll refresh token cookie
    res.cookie(REFRESH_COOKIE_NAME, newRefreshToken, getRefreshCookieOptions());

    return res.status(200).json({
      success: true,
      message: "Token refreshed successfully.",
      token: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch (error) {
    res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
    if (error.name === "TokenExpiredError") {
      throw new ApiError(401, "Refresh token has expired. Please log in again.");
    }
    throw new ApiError(401, "Invalid refresh token. Authorization denied.");
  }
});

// GET /api/auth/me
const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select("-password");

  if (!user) {
    throw ApiError.notFound("User not found.");
  }

  return res.status(200).json({
    success: true,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

// POST /api/auth/logout
const logout = asyncHandler(async (req, res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, getRefreshCookieOptions());
  return res.status(200).json({
    success: true,
    message: "Logged out successfully.",
  });
});

module.exports = {
  validateEmail,
  validateRegisterInput,
  validateLoginInput,
  generateToken,
  generateRefreshToken,
  register,
  login,
  refresh,
  getMe,
  logout,
  REFRESH_COOKIE_NAME,
  getRefreshCookieOptions,
};
