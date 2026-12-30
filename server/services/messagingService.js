const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const MessageMedia = require('../models/MessageMedia');
const User = require('../models/User');

// Data access and serialisation for private chats. Nothing here knows about
// HTTP or sockets, so both layers can use it.

const { ObjectId } = mongoose.Types;
const toId = (value) => (value instanceof ObjectId ? value : new ObjectId(String(value)));
const sameId = (a, b) => Boolean(a && b) && a.toString() === b.toString();
const includesId = (list, id) => (list || []).some((item) => sameId(item, id));

const REPLY_FIELDS = 'content type sender isDeleted media.name media.duration';

const settingsOf = (conversation, userId) => {
  const { settings } = conversation;
  if (!settings) return {};
  return (settings instanceof Map ? settings.get(userId.toString()) : settings[userId.toString()]) || {};
};

const publicUser = (user) => user && {
  _id: user._id,
  username: user.username,
  profile: { avatar: user.profile?.avatar || '', displayName: user.profile?.displayName || '' },
};

const publicMedia = (media) => (media?.file ? {
  id: media.file,
  name: media.name || '',
  mime: media.mime,
  size: media.size,
  width: media.width,
  height: media.height,
  duration: media.duration,
  waveform: media.waveform,
} : null);

// One message as one particular person may see it. Stars and "deleted for me"
// are private, so the raw lists never leave the server.
const serializeMessage = (message, viewerId, sender) => {
  const base = {
    _id: message._id,
    conversation: message.conversation,
    sender: publicUser(sender) || { _id: message.sender },
    clientId: message.clientId,
    isRead: Boolean(message.isRead),
    readAt: message.readAt || null,
    deliveredAt: message.deliveredAt || null,
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
  };
  if (message.isDeleted) {
    return { ...base, type: 'text', content: '', isDeleted: true, isEdited: false, media: null, replyTo: null, reactions: [], isStarred: false };
  }
  const reply = message.replyTo;
  return {
    ...base,
    type: message.type || 'text',
    content: message.content || '',
    isDeleted: false,
    isEdited: Boolean(message.isEdited),
    isForwarded: Boolean(message.isForwarded),
    isStarred: includesId(message.starredBy, viewerId),
    media: publicMedia(message.media),
    replyTo: reply?._id ? {
      _id: reply._id,
      sender: reply.sender,
      type: reply.type || 'text',
      content: reply.isDeleted ? '' : (reply.content || '').slice(0, 300),
      isDeleted: Boolean(reply.isDeleted),
      media: reply.isDeleted || !reply.media ? null : { name: reply.media.name, duration: reply.media.duration },
    } : null,
    reactions: (message.reactions || []).map(({ user, emoji }) => ({ user, emoji })),
  };
};

// Messages this person can still see in this conversation.
const visibleTo = (conversation, userId) => {
  const query = { conversation: conversation._id, deletedFor: { $ne: toId(userId) } };
  const { clearedAt } = settingsOf(conversation, userId);
  if (clearedAt) query.createdAt = { $gt: clearedAt };
  return query;
};

const isBlockedEither = (viewer, other) =>
  includesId(viewer.blockedUsers, other._id) || includesId(other.blockedUsers, viewer._id);

const serializeConversation = (conversation, viewer, isOnline) => {
  const viewerId = viewer._id;
  const settings = settingsOf(conversation, viewerId);
  const unreadCounts = conversation.unreadCounts instanceof Map
    ? Object.fromEntries(conversation.unreadCounts)
    : conversation.unreadCounts || {};
  const last = conversation.lastMessage;
  const other = conversation.participants.find((p) => !sameId(p._id, viewerId));

  return {
    _id: conversation._id,
    participants: conversation.participants.map((person) => {
      const hidePresence = !sameId(person._id, viewerId) && isBlockedEither(viewer, person);
      return {
        ...publicUser(person),
        isOnline: !hidePresence && isOnline(person._id.toString()),
        lastSeen: hidePresence ? null : person.lastSeen,
      };
    }),
    lastMessage: last?._id ? {
      _id: last._id,
      sender: last.sender,
      type: last.isDeleted ? 'text' : last.type || 'text',
      content: last.isDeleted ? '' : last.content || '',
      isDeleted: Boolean(last.isDeleted),
      isRead: Boolean(last.isRead),
      deliveredAt: last.deliveredAt || null,
      media: last.isDeleted || !last.media ? null : { name: last.media.name, duration: last.media.duration },
      createdAt: last.createdAt,
    } : null,
    lastActivity: conversation.lastActivity,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    unreadCounts,
    unread: unreadCounts[viewerId.toString()] || 0,
    isPinned: Boolean(settings.pinnedAt),
    isMuted: Boolean(settings.mutedAt),
    isArchived: Boolean(settings.archivedAt),
    isBlocked: Boolean(other && includesId(viewer.blockedUsers, other._id)),
  };
};

// The chat list in a single round trip to the database: participants and the
// newest message this person can still see are joined on the server.
const findConversations = async (viewer, match = {}) => {
  const viewerId = toId(viewer._id);
  const key = viewerId.toString();
  const conversations = await Conversation.aggregate([
    { $match: { participants: viewerId, ...match } },
    { $sort: { lastActivity: -1 } },
    { $limit: 200 },
    {
      $lookup: {
        from: User.collection.name,
        localField: 'participants',
        foreignField: '_id',
        pipeline: [{ $project: { username: 1, 'profile.avatar': 1, 'profile.displayName': 1, lastSeen: 1, blockedUsers: 1 } }],
        as: 'participants',
      },
    },
    {
      $lookup: {
        from: Message.collection.name,
        let: { conversation: '$_id', clearedAt: { $ifNull: [`$settings.${key}.clearedAt`, new Date(0)] } },
        pipeline: [
          {
            $match: {
              $expr: { $and: [{ $eq: ['$conversation', '$$conversation'] }, { $gt: ['$createdAt', '$$clearedAt'] }] },
              deletedFor: { $ne: viewerId },
            },
          },
          { $sort: { createdAt: -1 } },
          { $limit: 1 },
          { $project: { sender: 1, type: 1, content: 1, isDeleted: 1, isRead: 1, deliveredAt: 1, createdAt: 1, 'media.name': 1, 'media.duration': 1 } },
        ],
        as: 'lastMessage',
      },
    },
    { $set: { lastMessage: { $first: '$lastMessage' } } },
  ]);

  // A deleted chat stays out of the list until something new arrives.
  return conversations.filter((c) => {
    const { hiddenAt } = settingsOf(c, viewerId);
    return !hiddenAt || c.lastActivity > hiddenAt;
  });
};

// A message together with its conversation, if this person is part of it.
const findAccessibleMessage = async (messageId, userId) => {
  const [message] = await Message.aggregate([
    { $match: { _id: toId(messageId), deletedFor: { $ne: toId(userId) } } },
    {
      $lookup: {
        from: Conversation.collection.name,
        localField: 'conversation',
        foreignField: '_id',
        pipeline: [{ $project: { participants: 1, settings: 1 } }],
        as: 'room',
      },
    },
    { $set: { room: { $first: '$room' } } },
    { $match: { 'room.participants': toId(userId) } },
  ]);
  return message || null;
};

// Marks everything the other person sent as read. Returns the time, or null
// when there was nothing new, so callers know whether to tell anybody.
const markRead = async (conversationId, userId) => {
  const now = new Date();
  const [result] = await Promise.all([
    Message.updateMany(
      { conversation: conversationId, sender: { $ne: userId }, isRead: false },
      [{ $set: { isRead: true, readAt: now, deliveredAt: { $ifNull: ['$deliveredAt', now] } } }],
      { updatePipeline: true }
    ),
    Conversation.updateOne(
      { _id: conversationId },
      { $set: { [`unreadCounts.${userId}`]: 0 } },
      { timestamps: false }
    ),
  ]);
  return result.modifiedCount > 0 ? now : null;
};

// Called when somebody comes online: what was waiting for them is delivered.
const markDelivered = async (userId) => {
  const waiting = await Conversation.find({ participants: userId, [`unreadCounts.${userId}`]: { $gt: 0 } })
    .select('participants')
    .lean();
  if (!waiting.length) return [];

  const deliveredAt = new Date();
  const result = await Message.updateMany(
    { conversation: { $in: waiting.map((c) => c._id) }, sender: { $ne: userId }, isRead: false, deliveredAt: null },
    { $set: { deliveredAt } }
  );
  if (!result.modifiedCount) return [];
  return waiting.map((c) => ({
    conversationId: c._id.toString(),
    deliveredAt,
    recipients: c.participants.map(String).filter((id) => id !== String(userId)),
  }));
};

// Who may know that this person is online: people they share a chat with,
// unless one of the two has blocked the other.
const findPresenceAudience = async (userId) => {
  const [user, partners] = await Promise.all([
    User.findById(userId).select('blockedUsers').lean(),
    Conversation.distinct('participants', { participants: toId(userId) }),
  ]);
  if (!user) return [];
  const candidates = partners.filter((id) => !sameId(id, userId) && !includesId(user.blockedUsers, id));
  if (!candidates.length) return [];
  const allowed = await User.find({ _id: { $in: candidates }, blockedUsers: { $ne: toId(userId) } }).select('_id').lean();
  return allowed.map((u) => u._id.toString());
};

const setPresence = (userId, isOnline) =>
  User.updateOne({ _id: userId }, { $set: { isOnline, lastSeen: new Date() } }, { timestamps: false });

// Attachments are shared by forwarded copies, so the file only goes when the
// last message that shows it has gone.
const releaseMedia = async (fileId) => {
  if (!fileId) return;
  const stillUsed = await Message.exists({ 'media.file': fileId, isDeleted: false });
  if (!stillUsed) await MessageMedia.deleteOne({ _id: fileId });
};

module.exports = {
  REPLY_FIELDS,
  toId,
  sameId,
  includesId,
  settingsOf,
  publicUser,
  publicMedia,
  serializeMessage,
  serializeConversation,
  visibleTo,
  findConversations,
  findAccessibleMessage,
  markRead,
  markDelivered,
  findPresenceAudience,
  setPresence,
  releaseMedia,
};
