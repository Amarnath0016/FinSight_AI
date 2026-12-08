const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
      max: 1_000_000_000_000,
    },
    type: {
      type: String,
      required: true,
      enum: ["income", "expense", "debt"],
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    merchant: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "",
    },
    rawDescription: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    categorySource: {
      type: String,
      enum: ["csv", "user_rule", "rule", "ml", "default"],
      default: "csv",
    },
    categoryConfidence: {
      type: Number,
      min: 0,
      max: 1,
      default: null,
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    isAnomaly: {
      type: Boolean,
      default: false,
      index: true,
    },
    anomalyScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    anomalyReason: {
      type: String,
      trim: true,
      default: "",
    },
    anomalyFeedback: {
      type: String,
      trim: true,
      default: "",
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for user-specific chronological, category, and type queries
transactionSchema.index({ userId: 1, date: -1, createdAt: -1 });
transactionSchema.index({ userId: 1, category: 1, date: -1 });
transactionSchema.index({ userId: 1, type: 1, date: -1 });
transactionSchema.index({ userId: 1, isAnomaly: 1, date: -1 });

module.exports = mongoose.model("Transaction", transactionSchema);
