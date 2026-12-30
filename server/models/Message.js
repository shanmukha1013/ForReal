const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  conversation: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    required: true,
    index: true
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  // Text, or the caption of an attachment (which may be empty).
  content: {
    type: String,
    default: '',
    trim: true,
    maxlength: 2000,
    required: [function needsText() { return this.type === 'text' && !this.isDeleted; }, 'Message cannot be empty.']
  },
  type: {
    type: String,
    enum: ['text', 'image', 'gif', 'voice', 'document'],
    default: 'text'
  },
  mediaUrl: {
    type: String
  },
  media: {
    file: { type: mongoose.Schema.Types.ObjectId, ref: 'MessageMedia' },
    name: { type: String, maxlength: 200 },
    mime: String,
    size: Number,
    width: Number,
    height: Number,
    duration: Number, // seconds, voice notes only
    waveform: { type: [Number], default: undefined } // 0-100, voice notes only
  },
  replyTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  reactions: [{
    _id: false,
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    emoji: String
  }],
  // Set by the client so a retried send never creates the message twice.
  clientId: { type: String, maxlength: 64 },
  deliveredAt: Date,
  readAt: Date,
  editedAt: Date,
  isRead: {
    type: Boolean,
    default: false
  },
  isEdited: {
    type: Boolean,
    default: false
  },
  isForwarded: {
    type: Boolean,
    default: false
  },
  // Deleted for everyone: the row stays as "This message was deleted".
  isDeleted: {
    type: Boolean,
    default: false
  },
  deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  starredBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
}, { timestamps: true });

// Index to quickly fetch recent messages in a conversation
messageSchema.index({ conversation: 1, createdAt: -1 });
messageSchema.index({ conversation: 1, _id: -1 });
messageSchema.index({ starredBy: 1, _id: -1 });
messageSchema.index({ 'media.file': 1 }, { sparse: true });
messageSchema.index(
  { sender: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } }
);

const Message = mongoose.model('Message', messageSchema);

module.exports = Message;
