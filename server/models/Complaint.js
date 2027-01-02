const mongoose = require('mongoose');
const { CATEGORIES, STATUSES, LIMITS } = require('../config/complaintOptions');

const place = { type: String, default: '', trim: true, maxlength: LIMITS.place };

const complaintSchema = new mongoose.Schema({
  // Always stored, so that moderation keeps working, but never sent to a
  // client when isAnonymous is set. Responses are built field by field in
  // services/complaintService.js; do not send this document as it is.
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  isAnonymous: { type: Boolean, default: false },

  title: { type: String, required: true, trim: true, maxlength: LIMITS.title.max },
  description: { type: String, required: true, trim: true, maxlength: LIMITS.description.max },
  category: { type: String, enum: Object.keys(CATEGORIES), required: true },
  // As precise as it gets on purpose: no street address, no coordinates.
  location: { area: place, city: place, state: place },

  status: { type: String, enum: STATUSES, default: 'OPEN' },
  resolvedAt: { type: Date, default: null },
  // Moves with status changes and updates, not with every comment.
  lastUpdateAt: { type: Date, default: Date.now },

  supportCount: { type: Number, default: 0 },
  commentsCount: { type: Number, default: 0 },
  isEdited: { type: Boolean, default: false },

  // A moderator's removal hides the text but keeps the record and the reason.
  removedAt: { type: Date, default: null },
  removedReason: { type: String, default: '' },

  // Chosen by the browser for each form, so a retry cannot publish twice.
  clientId: { type: String },
}, { timestamps: true });

complaintSchema.index({ createdAt: -1, _id: -1 });
complaintSchema.index({ supportCount: -1, _id: -1 });
complaintSchema.index({ commentsCount: -1, _id: -1 });
complaintSchema.index({ lastUpdateAt: -1, _id: -1 });
complaintSchema.index({ status: 1, resolvedAt: -1, _id: -1 });
complaintSchema.index({ category: 1, createdAt: -1 });
complaintSchema.index({ author: 1, createdAt: -1 });
complaintSchema.index({ 'location.state': 1, 'location.city': 1 });
complaintSchema.index({ title: 'text', description: 'text' }, { weights: { title: 4, description: 1 } });
complaintSchema.index(
  { author: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } }
);

module.exports = mongoose.model('Complaint', complaintSchema);
