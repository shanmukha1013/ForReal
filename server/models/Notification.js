const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  // Left out when naming the sender would expose the author of an anonymous
  // complaint or the person behind a report.
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required() { return !this.type?.startsWith('complaint'); }
  },
  type: {
    type: String,
    enum: [
      'like', 
      'reaction',
      'comment', 
      'reply', 
      'follow', 
      'mention', 
      'debateInvite', 
      'debateEnding', 
      'debateFinished', 
      'aiAnalysisComplete', 
      'voted',
      'complaintComment',
      'complaintReply',
      'complaintUpdate',
      'complaintStatus',
      'complaintModeration',
      'complaintReview'
    ],
    required: true
  },
  entity: {
    type: mongoose.Schema.Types.ObjectId,
    required: true // Refers to the Talk, Debate, Comment, etc.
  },
  entityModel: {
    type: String,
    enum: ['Talk', 'Debate', 'Comment', 'DebateComment', 'User', 'Complaint'],
    required: true
  },
  isRead: {
    type: Boolean,
    default: false
  },
  message: {
    type: String // Optional custom message for system notifications
  }
}, { timestamps: true });

// Index for getting user's unread notifications quickly
notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema);

module.exports = Notification;
