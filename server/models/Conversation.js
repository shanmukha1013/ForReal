const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema({
  participants: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }],
  lastMessage: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message'
  },
  lastActivity: {
    type: Date,
    default: Date.now
  },
  unreadCounts: {
    type: Map,
    of: Number,
    default: {} // Keyed by userId, value is count
  },
  // Keyed by userId: how each person keeps this chat. Nobody sees the other
  // person's settings.
  settings: {
    type: Map,
    of: new mongoose.Schema({
      pinnedAt: Date,
      mutedAt: Date,
      archivedAt: Date,
      clearedAt: Date, // messages up to here are gone for this person
      hiddenAt: Date // chat deleted: hidden until something new arrives
    }, { _id: false }),
    default: {}
  }
}, { timestamps: true });

// Index for finding conversations a user is in, sorted by latest activity
conversationSchema.index({ participants: 1, lastActivity: -1 });

const Conversation = mongoose.model('Conversation', conversationSchema);

module.exports = Conversation;
