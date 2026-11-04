const ApiError = require("../utils/ApiError");

/**
 * Express middleware to validate request payloads against a Zod schema.
 * Replaces unvalidated request data with safe, trimmed, and typed values.
 *
 * @param {import("zod").ZodSchema | { body?: import("zod").ZodSchema, query?: import("zod").ZodSchema, params?: import("zod").ZodSchema }} schema
 */
function validate(schema) {
  return async (req, res, next) => {
    try {
      if (schema && typeof schema.safeParseAsync === "function") {
        // Direct body schema
        const result = await schema.safeParseAsync(req.body);
        if (!result.success) {
          const issues = result.error.issues || [];
          const formatted = issues.map((e) => e.message).join("; ");
          return next(ApiError.badRequest(formatted, issues));
        }
        req.body = result.data;
        return next();
      }

      // Multi-part schema { body, query, params }
      if (schema.body) {
        const bodyResult = await schema.body.safeParseAsync(req.body);
        if (!bodyResult.success) {
          const issues = bodyResult.error.issues || [];
          const formatted = issues.map((e) => e.message).join("; ");
          return next(ApiError.badRequest(formatted, issues));
        }
        req.body = bodyResult.data;
      }

      if (schema.query) {
        const queryResult = await schema.query.safeParseAsync(req.query);
        if (!queryResult.success) {
          const issues = queryResult.error.issues || [];
          const formatted = issues.map((e) => e.message).join("; ");
          return next(ApiError.badRequest(formatted, issues));
        }
        req.query = queryResult.data;
      }

      if (schema.params) {
        const paramsResult = await schema.params.safeParseAsync(req.params);
        if (!paramsResult.success) {
          const issues = paramsResult.error.issues || [];
          const formatted = issues.map((e) => e.message).join("; ");
          return next(ApiError.badRequest(formatted, issues));
        }
        req.params = paramsResult.data;
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = validate;
