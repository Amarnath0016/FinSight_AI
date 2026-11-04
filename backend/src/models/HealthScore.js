const mongoose = require("mongoose");

const healthScoreSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    totalScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    components: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    formulaVersion: {
      type: String,
      required: true,
      trim: true,
      default: "1.0",
    },
    explanation: {
      type: String,
      trim: true,
      default: "",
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

// Compound index for user's chronological score progression
healthScoreSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("HealthScore", healthScoreSchema);
