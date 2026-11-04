const mongoose = require("mongoose");

const financialProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    period: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
      default: "all-time",
    },
    features: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },
    calculatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for fast retrieval of user's period-specific profiles
financialProfileSchema.index({ userId: 1, period: 1 });
financialProfileSchema.index({ userId: 1, calculatedAt: -1 });

module.exports = mongoose.model("FinancialProfile", financialProfileSchema);
