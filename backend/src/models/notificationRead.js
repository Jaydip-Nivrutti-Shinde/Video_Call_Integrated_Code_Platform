const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    notificationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Notification',
      required: true,
    },
  },
  { timestamps: true },
);
schema.index({ userId: 1, notificationId: 1 }, { unique: true });
module.exports = mongoose.model('NotificationRead', schema);
