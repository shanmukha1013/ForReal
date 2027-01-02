const mongoose = require('mongoose');

// Evidence. Kept in the database like chat files, because the hosting disk is
// wiped on every deploy and because /uploads names files after their owner,
// which would give away an anonymous author.
const complaintMediaSchema = new mongoose.Schema({
  complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', required: true },
  // The update or status change it was added with; null for the complaint itself.
  entry: { type: mongoose.Schema.Types.ObjectId, default: null },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // never sent to a client
  kind: { type: String, enum: ['photo', 'document'], required: true },
  name: { type: String, required: true },
  mime: { type: String, required: true },
  size: { type: Number, required: true },
  width: { type: Number },
  height: { type: Number },
  // Documents, and photos marked as sensitive, wait for a moderator. Until
  // then only the author and moderators can open them.
  isSensitive: { type: Boolean, default: false },
  state: { type: String, enum: ['public', 'pending', 'rejected'], default: 'public' },
  data: { type: Buffer, required: true },
}, { timestamps: true });

complaintMediaSchema.index({ complaint: 1, _id: 1 });
complaintMediaSchema.index({ state: 1, _id: 1 });

module.exports = mongoose.model('ComplaintMedia', complaintMediaSchema);
