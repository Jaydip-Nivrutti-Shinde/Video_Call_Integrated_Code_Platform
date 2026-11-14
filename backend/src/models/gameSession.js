const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    gameId: { type: String, required: true },
    state: { type: mongoose.Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: ['active', 'won', 'lost', 'abandoned'],
      default: 'active',
    },
    score: { type: Number, default: 0 },
    version: { type: Number, default: 0 },
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index(
  { userId: 1, gameId: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } },
);
schema.index({ userId: 1, createdAt: -1 });
module.exports = mongoose.model('GameSession', schema);
