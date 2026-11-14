const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    type: {
      type: String,
      enum: ['follow', 'contest', 'results', 'subscription'],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, default: '' },
    href: { type: String, required: true },
  },
  { timestamps: true },
);
schema.index({ userId: 1, createdAt: -1 });
module.exports = mongoose.model('Notification', schema);
