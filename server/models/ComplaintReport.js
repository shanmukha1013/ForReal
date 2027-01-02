const mongoose = require('mongoose');
const { REPORT_REASONS } = require('../config/complaintOptions');

// A reader's report about a complaint, or about one of its comments.
const complaintReportSchema = new mongoose.Schema({
  complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', required: true },
  comment: { type: mongoose.Schema.Types.ObjectId, ref: 'ComplaintComment', default: null },
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // never sent to a client
  reason: { type: String, enum: REPORT_REASONS, required: true },
  details: { type: String, default: '', trim: true, maxlength: 500 },
  state: { type: String, enum: ['open', 'dismissed', 'actioned'], default: 'open' },
  handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  handledAt: { type: Date },
}, { timestamps: true });

complaintReportSchema.index({ reporter: 1, complaint: 1, comment: 1 }, { unique: true });
complaintReportSchema.index({ state: 1, _id: 1 });
complaintReportSchema.index({ complaint: 1 });

module.exports = mongoose.model('ComplaintReport', complaintReportSchema);
