const mongoose = require('mongoose');
const { LIMITS } = require('../config/complaintOptions');

const complaintCommentSchema = new mongoose.Schema({
  complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', required: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  content: { type: String, default: '', trim: true, maxlength: LIMITS.comment },
  // Always a top-level comment: a reply to a reply joins the same thread.
  parentComment: { type: mongoose.Schema.Types.ObjectId, ref: 'ComplaintComment', default: null },
  repliesCount: { type: Number, default: 0 },
  isEdited: { type: Boolean, default: false },
  // 'deleted' by its writer while it still had replies, 'removed' by a moderator.
  state: { type: String, enum: ['visible', 'deleted', 'removed'], default: 'visible' },
  removedReason: { type: String, default: '' },
}, { timestamps: true });

complaintCommentSchema.index({ complaint: 1, parentComment: 1, _id: -1 });
complaintCommentSchema.index({ parentComment: 1, _id: 1 });

module.exports = mongoose.model('ComplaintComment', complaintCommentSchema);
