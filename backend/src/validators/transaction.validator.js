const { z } = require("zod");

// Validates ISO YYYY-MM-DD date and prevents impossible calendar dates (like Feb 31)
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const transactionSchema = z.object({
  title: z
    .string({ required_error: "Transaction title is required" })
    .trim()
    .min(1, "Transaction title cannot be empty")
    .max(150, "Transaction title cannot exceed 150 characters"),
  amount: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? NaN : Number(val)),
    z
      .number({ required_error: "Amount is required" })
      .positive("Amount must be a positive number greater than 0")
      .max(1_000_000_000_000, "Amount exceeds maximum allowable threshold")
      .refine((val) => Number.isFinite(val), "Amount must be a finite number")
  ),
  type: z.enum(["income", "expense", "debt"], {
    errorMap: () => ({ message: "Type must be either 'income', 'expense', or 'debt'" }),
  }),
  category: z
    .string({ required_error: "Category is required" })
    .trim()
    .min(1, "Category cannot be empty")
    .max(100, "Category cannot exceed 100 characters"),
  merchant: z
    .string()
    .trim()
    .max(150, "Merchant cannot exceed 150 characters")
    .optional()
    .default(""),
  rawDescription: z
    .string()
    .trim()
    .max(500, "Raw description cannot exceed 500 characters")
    .optional(),
  categorySource: z
    .enum(["csv", "user_rule", "rule", "ml", "default"])
    .optional(),
  categoryConfidence: z
    .number()
    .min(0)
    .max(1)
    .nullable()
    .optional(),
  date: z
    .string({ required_error: "Date is required" })
    .regex(dateRegex, "Date must be in format YYYY-MM-DD")
    .refine((d) => {
      const parsed = Date.parse(d);
      if (isNaN(parsed)) return false;
      const iso = new Date(d).toISOString().slice(0, 10);
      return iso === d;
    }, "Date must be a valid calendar date"),
});

const updateTransactionSchema = transactionSchema.extend({
  applyToSimilar: z.boolean().optional(),
});

module.exports = {
  transactionSchema,
  updateTransactionSchema,
};
