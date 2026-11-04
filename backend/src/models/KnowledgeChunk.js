const mongoose = require("mongoose");

const knowledgeChunkSchema = new mongoose.Schema(
  {
    topic: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    content: {
      type: String,
      required: true,
    },
    summary: {
      type: String,
      required: true,
    },
    keywords: {
      type: [String],
      default: [],
      index: true,
    },
    sourceLabel: {
      type: String,
      required: true,
      trim: true,
    },
    action: {
      type: String,
      default: "",
    },
    embedding: {
      type: [Number],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("KnowledgeChunk", knowledgeChunkSchema);
