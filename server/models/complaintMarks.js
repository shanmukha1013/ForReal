const mongoose = require('mongoose');

// Support, bookmarks and follows are the same record with a different meaning:
// one per person and complaint, which the unique index guarantees even when
// two requests arrive at once.
const markModel = (name) => {
  const schema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', required: true },
  }, { timestamps: true });
  schema.index({ user: 1, complaint: 1 }, { unique: true });
  schema.index({ complaint: 1 });
  return mongoose.model(name, schema);
};

module.exports = {
  ComplaintSupport: markModel('ComplaintSupport'),
  ComplaintBookmark: markModel('ComplaintBookmark'),
  ComplaintFollow: markModel('ComplaintFollow'),
};
