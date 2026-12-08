const mongoose = require("mongoose");

const userCategoryRuleSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    merchantKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 150,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
  },
  {
    timestamps: true,
  }
);

userCategoryRuleSchema.index({ userId: 1, merchantKey: 1 }, { unique: true });

module.exports = mongoose.model("UserCategoryRule", userCategoryRuleSchema);
