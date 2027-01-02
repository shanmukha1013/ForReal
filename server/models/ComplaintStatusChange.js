const mongoose = require('mongoose');
const { STATUSES, CLOSE_REASONS, LIMITS } = require('../config/complaintOptions');

// The audit history. Written before the status itself moves, and never edited.
const complaintStatusChangeSchema = new mongoose.Schema({
  complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', required: true },
  from: { type: String, enum: STATUSES, required: true },
  to: { type: String, enum: STATUSES, required: true },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['Author', 'Moderator', 'Admin'], required: true },
  note: { type: String, required: true, trim: true, maxlength: LIMITS.note.max },
  closeReason: { type: String, enum: [...CLOSE_REASONS, null], default: null },
  evidenceUrl: { type: String, default: null },
}, { timestamps: { createdAt: true, updatedAt: false } });

complaintStatusChangeSchema.index({ complaint: 1, _id: 1 });
complaintStatusChangeSchema.index({ _id: -1, complaint: 1 });

module.exports = mongoose.model('ComplaintStatusChange', complaintStatusChangeSchema);
