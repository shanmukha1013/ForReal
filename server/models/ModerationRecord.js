const mongoose = require('mongoose');

// What moderators did, and why. Internal: kept for accountability, including
// every time an admin looks up who is behind an anonymous complaint.
const moderationRecordSchema = new mongoose.Schema({
  moderator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  action: {
    type: String,
    enum: ['removeComplaint', 'restoreComplaint', 'removeComment', 'approveMedia', 'rejectMedia', 'dismissReports', 'viewIdentity'],
    required: true,
  },
  complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', required: true },
  target: { type: mongoose.Schema.Types.ObjectId, default: null }, // the comment or file, if it was one
  reason: { type: String, default: '', maxlength: 1000 },
}, { timestamps: { createdAt: true, updatedAt: false } });

moderationRecordSchema.index({ complaint: 1, _id: -1 });
moderationRecordSchema.index({ moderator: 1, _id: -1 });

module.exports = mongoose.model('ModerationRecord', moderationRecordSchema);
