const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: { type: String, enum: ['grant', 'revoke'], required: true },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true },
);
schema.index({ userId: 1, createdAt: -1 });
module.exports = mongoose.model('SubscriptionEvent', schema);
