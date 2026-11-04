const { z } = require("zod");

const emailSchema = z
  .string({ required_error: "Email is required" })
  .trim()
  .min(1, "Email cannot be empty")
  .email("Please provide a valid email address");

const passwordSchema = z
  .string({ required_error: "Password is required" })
  .min(8, "Password must be at least 8 characters long")
  .regex(/[a-zA-Z]/, "Password must contain at least one letter")
  .regex(/[0-9]/, "Password must contain at least one number");

const registerSchema = z.object({
  name: z
    .string({ required_error: "Name is required" })
    .trim()
    .min(2, "Name must be at least 2 characters long")
    .max(60, "Name cannot exceed 60 characters"),
  email: emailSchema,
  password: passwordSchema,
});

const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ required_error: "Password is required" })
    .min(1, "Password cannot be empty"),
});

module.exports = {
  emailSchema,
  passwordSchema,
  registerSchema,
  loginSchema,
};
