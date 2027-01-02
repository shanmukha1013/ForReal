const mongoose = require('mongoose');
const { LIMITS } = require('../config/complaintOptions');

// News about a complaint. `kind` keeps the author's own word apart from what a
// moderator has checked and from what an office has answered.
const complaintUpdateSchema = new mongoose.Schema({
  complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', required: true },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['Author', 'Moderator', 'Admin'], required: true },
  kind: { type: String, enum: ['author', 'verified', 'official'], required: true },
  text: { type: String, required: true, trim: true, maxlength: LIMITS.note.max },
  // Who answered and where it can be read; required for official responses.
  source: { name: { type: String, default: '', trim: true, maxlength: 120 }, url: { type: String, default: null } },
}, { timestamps: true });

complaintUpdateSchema.index({ complaint: 1, _id: 1 });

module.exports = mongoose.model('ComplaintUpdate', complaintUpdateSchema);
