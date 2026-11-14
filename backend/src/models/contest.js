const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    problems: [{ type: mongoose.Schema.Types.ObjectId, ref: 'problem' }],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    resultsPublished: { type: Boolean, default: false },
    results: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { timestamps: true },
);
schema.index({ startsAt: -1 });
module.exports = mongoose.model('Contest', schema);
