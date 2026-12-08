const mongoose = require("mongoose");

const goalSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Goal name is required"],
      trim: true,
      maxlength: [120, "Goal name cannot exceed 120 characters"],
    },
    targetAmount: {
      type: Number,
      required: [true, "Target amount is required"],
      min: [1, "Target amount must be greater than zero"],
      max: [1_000_000_000_000, "Target amount exceeds maximum allowed limit"],
    },
    targetDate: {
      type: String,
      required: [true, "Target date is required"],
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    savedSoFar: {
      type: Number,
      default: 0,
      min: [0, "Saved amount cannot be negative"],
      max: [1_000_000_000_000, "Saved amount exceeds maximum allowed limit"],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

goalSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("Goal", goalSchema);
