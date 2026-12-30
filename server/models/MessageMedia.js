const mongoose = require('mongoose');

// Photos, voice notes and documents sent in private chats. They live in the
// database rather than in /uploads because (1) the hosting disk is wiped on
// every deploy and (2) files under /uploads are public to anyone with the
// link, while these are only served to the people in the conversation.
const messageMediaSchema = new mongoose.Schema({
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  mime: { type: String, required: true },
  size: { type: Number, required: true },
  data: { type: Buffer, required: true }
}, { timestamps: true });

module.exports = mongoose.model('MessageMedia', messageMediaSchema);
