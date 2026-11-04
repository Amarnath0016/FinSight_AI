const mongoose = require("mongoose");

const modelResultSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    output: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    modelVersion: {
      type: String,
      required: true,
      trim: true,
      default: "1.0",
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

// Compound index for user's model inference history by type
modelResultSchema.index({ userId: 1, type: 1, createdAt: -1 });

module.exports = mongoose.model("ModelResult", modelResultSchema);
