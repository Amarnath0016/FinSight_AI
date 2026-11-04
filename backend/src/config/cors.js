const cors = require("cors");
const { env } = require("./env");

/**
 * Parses and builds an allow-list of origins from CLIENT_URL
 */
function getAllowedOrigins() {
  const clientUrl = env.CLIENT_URL || "http://localhost:5173";
  return clientUrl
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);
}

const allowedOrigins = getAllowedOrigins();

const corsOptions = {
  origin: (origin, callback) => {
    // Allow server-to-server, mobile, or curl requests without origin in non-production
    if (!origin) {
      return callback(null, true);
    }

    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    // In development mode, allow standard localhost dev ports
    if (env.NODE_ENV !== "production") {
      const isLocalhost = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
      if (isLocalhost) {
        return callback(null, true);
      }
    }

    return callback(new Error(`CORS error: Origin '${origin}' is not authorized by FinSight security policy.`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
};

const corsMiddleware = cors(corsOptions);

module.exports = {
  corsOptions,
  corsMiddleware,
  getAllowedOrigins,
};
