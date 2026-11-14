const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    contestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Contest',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true },
);
schema.index({ contestId: 1, userId: 1 }, { unique: true });
module.exports = mongoose.model('ContestRegistration', schema);
