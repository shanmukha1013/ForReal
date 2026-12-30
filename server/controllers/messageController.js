const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const MessageMedia = require('../models/MessageMedia');
const User = require('../models/User');
const { successResponse } = require('../utils/apiResponse');
const { emitToUser, isUserOnline } = require('../sockets');
const { messageTypeOf, baseMime } = require('../middleware/chatUploadMiddleware');
const { httpError, isObjectId, asTrimmed, asString, clampInt, escapeRegex } = require('../utils/validators');
const chat = require('../services/messagingService');

const { sameId, includesId } = chat;

const MAX_LENGTH = 2000;
const EDIT_WINDOW_MS = 15 * 60 * 1000;
const DELETE_WINDOW_MS = 48 * 60 * 60 * 1000;
const EMOJI = /^(?=.*(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3))[\p{Extended_Pictographic}\p{Emoji_Component}\u200D\uFE0F\u20E3]+$/u;

const PERSON_FIELDS = 'username profile.avatar profile.displayName lastSeen blockedUsers status';

const requireId = (value, label) => {
  if (!isObjectId(value)) throw httpError(400, `Invalid ${label}`);
  return value;
};

const findRecipient = async (recipientId, sender) => {
  requireId(recipientId, 'recipient');
  if (sameId(recipientId, sender._id)) throw httpError(400, 'You cannot message yourself.');
  const recipient = await User.findOne({ _id: recipientId, status: 'Active' }).select(PERSON_FIELDS).lean();
  if (!recipient) throw httpError(404, 'That user is not available.');
  return recipient;
};

const findOrCreateConversation = async (senderId, recipientId) => {
  const existing = await Conversation.findOne({ participants: { $all: [senderId, recipientId] } }).lean();
  if (existing) return existing;
  const created = await Conversation.create({
    participants: [senderId, recipientId],
    unreadCounts: { [senderId]: 0, [recipientId]: 0 },
  });
  return created.toObject({ flattenMaps: true });
};

const requireMembership = async (conversationId, userId) => {
  requireId(conversationId, 'conversation');
  const conversation = await Conversation.findOne({ _id: conversationId, participants: userId }).lean();
  if (!conversation) throw httpError(403, 'Not authorized to view these messages');
  return conversation;
};

const requireMessage = async (messageId, userId) => {
  requireId(messageId, 'message');
  const message = await chat.findAccessibleMessage(messageId, userId);
  if (!message) throw httpError(404, 'That message is no longer here.');
  return message;
};

// Everybody in the chat gets the change, each with their own view of it.
const broadcastUpdate = (message, participants) => {
  participants.forEach((id) => {
    emitToUser(id.toString(), 'message_updated', chat.serializeMessage(message, id));
  });
};

const tellAboutRead = (conversation, readerId, readAt) => {
  conversation.participants.forEach((id) => {
    emitToUser(id.toString(), 'messages_read', { conversationId: conversation._id, readerId, readAt });
  });
};

// @desc    Get all conversations for the signed-in user
// @route   GET /api/messages/conversations
// @access  Private
const getConversations = async (req, res, next) => {
  try {
    const conversations = await chat.findConversations(req.user);
    return successResponse(
      res,
      200,
      'Conversations fetched',
      conversations.map((c) => chat.serializeConversation(c, req.user, isUserOnline))
    );
  } catch (error) {
    return next(error);
  }
};

// @desc    Get or create a conversation with a user
// @route   POST /api/messages/conversations
// @access  Private
const getOrCreateConversation = async (req, res, next) => {
  try {
    const recipient = await findRecipient(asString(req.body.userId), req.user);
    const conversation = await findOrCreateConversation(req.user._id, recipient._id);
    if (chat.settingsOf(conversation, req.user._id).hiddenAt) {
      await Conversation.updateOne({ _id: conversation._id }, { $unset: { [`settings.${req.user._id}.hiddenAt`]: 1 } });
    }
    const [found] = await chat.findConversations(req.user, { _id: conversation._id });
    return successResponse(res, 200, 'Conversation fetched', chat.serializeConversation(found, req.user, isUserOnline));
  } catch (error) {
    return next(error);
  }
};

// @desc    Pin, mute, archive or mark a conversation as unread (for me only)
// @route   PATCH /api/messages/conversations/:conversationId
// @access  Private
const updateConversation = async (req, res, next) => {
  try {
    const conversation = await requireMembership(req.params.conversationId, req.user._id);
    const key = `settings.${req.user._id}`;
    const update = { $set: {}, $unset: {} };
    for (const [field, column] of [['isPinned', 'pinnedAt'], ['isMuted', 'mutedAt'], ['isArchived', 'archivedAt']]) {
      if (req.body[field] === true) update.$set[`${key}.${column}`] = new Date();
      if (req.body[field] === false) update.$unset[`${key}.${column}`] = 1;
    }
    if (req.body.isUnread === true) update.$max = { [`unreadCounts.${req.user._id}`]: 1 };
    if (!Object.keys(update.$set).length) delete update.$set;
    if (!Object.keys(update.$unset).length) delete update.$unset;
    if (!Object.keys(update).length) throw httpError(400, 'Nothing to change.');

    await Conversation.updateOne({ _id: conversation._id }, update, { timestamps: false });
    const [found] = await chat.findConversations(req.user, { _id: conversation._id });
    const payload = found ? chat.serializeConversation(found, req.user, isUserOnline) : null;
    if (payload) emitToUser(req.user._id.toString(), 'conversation_updated', payload);
    return successResponse(res, 200, 'Chat updated', payload);
  } catch (error) {
    return next(error);
  }
};

// @desc    Clear a chat, or delete it from my list. The other person keeps theirs.
// @route   DELETE /api/messages/conversations/:conversationId?keep=true
// @access  Private
const clearConversation = async (req, res, next) => {
  try {
    const conversation = await requireMembership(req.params.conversationId, req.user._id);
    const keep = asString(req.query.keep) === 'true';
    const key = `settings.${req.user._id}`;
    const now = new Date();
    await Conversation.updateOne(
      { _id: conversation._id },
      {
        $set: {
          [`${key}.clearedAt`]: now,
          [`unreadCounts.${req.user._id}`]: 0,
          ...(keep ? {} : { [`${key}.hiddenAt`]: now }),
        },
        ...(keep ? {} : { $unset: { [`${key}.pinnedAt`]: 1, [`${key}.archivedAt`]: 1 } }),
      },
      { timestamps: false }
    );
    emitToUser(req.user._id.toString(), 'conversation_cleared', { conversationId: conversation._id, isDeleted: !keep });
    return successResponse(res, 200, keep ? 'Chat cleared' : 'Chat deleted', { conversationId: conversation._id });
  } catch (error) {
    return next(error);
  }
};

// @desc    Get messages for a conversation (newest page first, returned oldest→newest)
// @route   GET /api/messages/:conversationId?cursor=&limit=&markRead=false
// @access  Private
const getMessages = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    requireId(conversationId, 'conversation');
    const userId = req.user._id;
    const limit = clampInt(req.query.limit, { fallback: 50, max: 100 });
    const cursor = asString(req.query.cursor);
    if (cursor && !isObjectId(cursor)) throw httpError(400, 'Invalid cursor');

    // Membership and messages are looked up together to save a round trip;
    // nothing is returned until membership has been confirmed.
    const [conversation, found] = await Promise.all([
      Conversation.findOne({ _id: conversationId, participants: userId })
        .populate('participants', 'username profile.avatar profile.displayName')
        .lean(),
      Message.find({
        conversation: conversationId,
        deletedFor: { $ne: userId },
        ...(cursor ? { _id: { $lt: cursor } } : {}),
      })
        .sort({ _id: -1 })
        .limit(limit)
        .populate('replyTo', chat.REPLY_FIELDS)
        .lean(),
    ]);
    if (!conversation) throw httpError(403, 'Not authorized to view these messages');

    const { clearedAt } = chat.settingsOf(conversation, userId);
    const visible = clearedAt ? found.filter((m) => m.createdAt > clearedAt) : found;
    const people = new Map(conversation.participants.map((p) => [p._id.toString(), p]));

    // Opening a thread marks it read, unless the caller does that itself.
    if (asString(req.query.markRead) !== 'false') {
      const readAt = await chat.markRead(conversation._id, userId);
      if (readAt) {
        tellAboutRead({ _id: conversation._id, participants: conversation.participants.map((p) => p._id) }, userId, readAt);
      }
    }

    const reachedCleared = visible.length < found.length;
    return successResponse(res, 200, 'Messages fetched', {
      messages: visible.map((m) => chat.serializeMessage(m, userId, people.get(m.sender.toString()))).reverse(),
      nextCursor: found.length === limit && !reachedCleared ? found[found.length - 1]._id : null,
    });
  } catch (error) {
    return next(error);
  }
};

// @desc    Mark a conversation as read
// @route   POST /api/messages/:conversationId/read
// @access  Private
const readConversation = async (req, res, next) => {
  try {
    const conversation = await requireMembership(req.params.conversationId, req.user._id);
    const readAt = await chat.markRead(conversation._id, req.user._id);
    if (readAt) tellAboutRead(conversation, req.user._id, readAt);
    return successResponse(res, 200, 'Chat read', { conversationId: conversation._id, readAt });
  } catch (error) {
    return next(error);
  }
};

const parseWaveform = (value) => {
  try {
    const list = JSON.parse(asString(value) || '[]');
    if (!Array.isArray(list)) return undefined;
    return list.slice(0, 64).map((n) => Math.max(0, Math.min(100, Math.round(Number(n)) || 0)));
  } catch {
    return undefined;
  }
};

const positive = (value, max) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.min(number, max) : undefined;
};

const storeAttachment = async (file, body, ownerId) => {
  const mime = baseMime(file.mimetype);
  const saved = await MessageMedia.create({ owner: ownerId, mime, size: file.size, data: file.buffer });
  // Browsers send the file name as latin1 inside multipart headers.
  const name = Buffer.from(file.originalname || '', 'latin1').toString('utf8').replace(/[\\/\p{Cc}]/gu, '_').slice(0, 200);
  return {
    file: saved._id,
    name,
    mime,
    size: file.size,
    width: positive(body.width, 20000),
    height: positive(body.height, 20000),
    duration: positive(body.duration, 3600),
    waveform: messageTypeOf(mime) === 'voice' ? parseWaveform(body.waveform) : undefined,
  };
};

// @desc    Send a message: text, a photo, a voice note, a document, a reply or a forward
// @route   POST /api/messages
// @body    recipientId, content, replyTo, forwardOf, clientId; multipart adds `file`
// @access  Private
const sendMessage = async (req, res, next) => {
  try {
    const sender = req.user;
    const body = req.body || {};
    let content = asTrimmed(body.content);
    const replyToId = asString(body.replyTo);
    const forwardId = asString(body.forwardOf);
    const clientId = asString(body.clientId).slice(0, 64) || undefined;
    if (replyToId) requireId(replyToId, 'reply');
    if (!req.file && !forwardId && !content) throw httpError(400, 'Message cannot be empty.');
    if (content.length > MAX_LENGTH) throw httpError(400, `Messages are limited to ${MAX_LENGTH} characters.`);

    const recipientId = asString(body.recipientId);
    requireId(recipientId, 'recipient');
    const [recipient, duplicate, original] = await Promise.all([
      findRecipient(recipientId, sender),
      clientId ? Message.findOne({ sender: sender._id, clientId }).populate('replyTo', chat.REPLY_FIELDS).lean() : null,
      forwardId ? requireMessage(forwardId, sender._id) : null,
    ]);

    // A retry after a lost response: the first attempt did arrive.
    if (duplicate) return successResponse(res, 200, 'Message already sent', chat.serializeMessage(duplicate, sender._id, sender));

    if (includesId(sender.blockedUsers, recipient._id)) throw httpError(403, 'You blocked this person. Unblock them to send a message.');
    if (includesId(recipient.blockedUsers, sender._id)) throw httpError(403, 'You can’t send messages to this person.');
    if (original?.isDeleted) throw httpError(400, 'That message was deleted.');

    let type = 'text';
    let media;
    if (original) {
      ({ type } = original);
      ({ content } = original);
      ({ media } = original);
    }

    const [conversation, attachment] = await Promise.all([
      findOrCreateConversation(sender._id, recipient._id),
      req.file ? storeAttachment(req.file, body, sender._id) : null,
    ]);
    if (attachment) {
      media = attachment;
      type = messageTypeOf(req.file.mimetype);
    }

    const quoted = replyToId
      ? await Message.findOne({ _id: replyToId, conversation: conversation._id }).select(chat.REPLY_FIELDS).lean()
      : null;

    const now = new Date();
    const message = new Message({
      conversation: conversation._id,
      sender: sender._id,
      content,
      type,
      media,
      clientId,
      replyTo: quoted?._id,
      isForwarded: Boolean(original),
      // Two ticks at once when the other person is connected right now.
      deliveredAt: isUserOnline(recipient._id.toString()) ? now : undefined,
    });

    await Promise.all([
      message.save(),
      Conversation.updateOne(
        { _id: conversation._id },
        {
          $set: { lastMessage: message._id, lastActivity: now },
          $inc: { [`unreadCounts.${recipient._id}`]: 1 },
        }
      ),
    ]);

    // Deliver to both participants' private rooms: the recipient sees it even
    // when the conversation is not open, and the sender's other tabs stay in sync.
    const saved = { ...message.toObject(), replyTo: quoted };
    emitToUser(recipient._id.toString(), 'new_message', chat.serializeMessage(saved, recipient._id, sender));
    const payload = chat.serializeMessage(saved, sender._id, sender);
    emitToUser(sender._id.toString(), 'new_message', payload);

    return successResponse(res, 201, 'Message sent', payload);
  } catch (error) {
    // Two identical sends raced each other: report the one that won.
    if (error.code === 11000 && error.keyPattern?.clientId) {
      const winner = await Message.findOne({ sender: req.user._id, clientId: asString(req.body.clientId).slice(0, 64) }).lean();
      if (winner) return successResponse(res, 200, 'Message already sent', chat.serializeMessage(winner, req.user._id, req.user));
    }
    return next(error);
  }
};

// @desc    Edit my own message, for 15 minutes after sending it
// @route   PATCH /api/messages/item/:messageId
// @access  Private
const editMessage = async (req, res, next) => {
  try {
    const message = await requireMessage(req.params.messageId, req.user._id);
    const content = asTrimmed(req.body.content);
    if (!sameId(message.sender, req.user._id)) throw httpError(403, 'You can only edit your own messages.');
    if (message.isDeleted) throw httpError(400, 'That message was deleted.');
    if (!content && message.type === 'text') throw httpError(400, 'Message cannot be empty.');
    if (content.length > MAX_LENGTH) throw httpError(400, `Messages are limited to ${MAX_LENGTH} characters.`);
    if (Date.now() - message.createdAt.getTime() > EDIT_WINDOW_MS) throw httpError(400, 'Messages can be edited for 15 minutes.');

    const updated = await Message.findOneAndUpdate(
      { _id: message._id, isDeleted: false },
      { $set: { content, isEdited: true, editedAt: new Date() } },
      { returnDocument: 'after' }
    ).populate('replyTo', chat.REPLY_FIELDS).lean();
    if (!updated) throw httpError(404, 'That message is no longer here.');
    broadcastUpdate(updated, message.room.participants);
    return successResponse(res, 200, 'Message edited', chat.serializeMessage(updated, req.user._id));
  } catch (error) {
    return next(error);
  }
};

// @desc    Delete a message for me, or for everyone
// @route   DELETE /api/messages/item/:messageId?for=me|everyone
// @access  Private
const deleteMessage = async (req, res, next) => {
  try {
    const message = await requireMessage(req.params.messageId, req.user._id);

    if (asString(req.query.for) !== 'everyone') {
      await Message.updateOne({ _id: message._id }, { $addToSet: { deletedFor: req.user._id }, $pull: { starredBy: req.user._id } }, { timestamps: false });
      emitToUser(req.user._id.toString(), 'message_removed', { conversationId: message.conversation, messageId: message._id });
      return successResponse(res, 200, 'Message deleted for you', { messageId: message._id });
    }

    if (!sameId(message.sender, req.user._id)) throw httpError(403, 'You can only delete your own messages for everyone.');
    if (Date.now() - message.createdAt.getTime() > DELETE_WINDOW_MS) throw httpError(400, 'Messages can be deleted for everyone for two days.');

    const updated = await Message.findOneAndUpdate(
      { _id: message._id },
      { $set: { isDeleted: true, content: '', reactions: [], starredBy: [] }, $unset: { media: 1, replyTo: 1 } },
      { returnDocument: 'after' }
    ).lean();
    if (!updated) throw httpError(404, 'That message is no longer here.');
    await chat.releaseMedia(message.media?.file);
    broadcastUpdate(updated, message.room.participants);
    return successResponse(res, 200, 'Message deleted for everyone', chat.serializeMessage(updated, req.user._id));
  } catch (error) {
    return next(error);
  }
};

// @desc    React to a message with one emoji, or take the reaction back (emoji: null)
// @route   PUT /api/messages/item/:messageId/reaction
// @access  Private
const reactToMessage = async (req, res, next) => {
  try {
    const emoji = asTrimmed(req.body.emoji);
    if (emoji && (emoji.length > 40 || !EMOJI.test(emoji))) throw httpError(400, 'Reactions are a single emoji.');
    const message = await requireMessage(req.params.messageId, req.user._id);
    if (message.isDeleted) throw httpError(400, 'That message was deleted.');

    // One reaction per person, replaced in a single atomic step.
    const others = { $filter: { input: { $ifNull: ['$reactions', []] }, cond: { $ne: ['$$this.user', req.user._id] } } };
    const updated = await Message.findOneAndUpdate(
      { _id: message._id, isDeleted: false },
      [{ $set: { reactions: emoji ? { $concatArrays: [others, [{ user: req.user._id, emoji: { $literal: emoji } }]] } : others } }],
      { returnDocument: 'after', updatePipeline: true }
    ).populate('replyTo', chat.REPLY_FIELDS).lean();
    if (!updated) throw httpError(404, 'That message is no longer here.');
    broadcastUpdate(updated, message.room.participants);
    return successResponse(res, 200, emoji ? 'Reaction added' : 'Reaction removed', chat.serializeMessage(updated, req.user._id));
  } catch (error) {
    return next(error);
  }
};

// @desc    Star or unstar a message (for me only)
// @route   PUT /api/messages/item/:messageId/star
// @access  Private
const starMessage = async (req, res, next) => {
  try {
    const message = await requireMessage(req.params.messageId, req.user._id);
    if (message.isDeleted) throw httpError(400, 'That message was deleted.');
    const starred = req.body.isStarred !== false;
    const updated = await Message.findOneAndUpdate(
      { _id: message._id },
      starred ? { $addToSet: { starredBy: req.user._id } } : { $pull: { starredBy: req.user._id } },
      { returnDocument: 'after', timestamps: false }
    ).populate('replyTo', chat.REPLY_FIELDS).lean();
    const payload = chat.serializeMessage(updated, req.user._id);
    emitToUser(req.user._id.toString(), 'message_updated', payload);
    return successResponse(res, 200, starred ? 'Message starred' : 'Star removed', payload);
  } catch (error) {
    return next(error);
  }
};

const listAcrossChats = async (user, query, limit) => {
  const conversations = await Conversation.find({ participants: user._id }).select('participants settings').lean();
  const rooms = new Map(conversations.map((c) => [c._id.toString(), c]));
  const messages = await Message.find({
    ...query,
    conversation: query.conversation || { $in: conversations.map((c) => c._id) },
    isDeleted: false,
    deletedFor: { $ne: user._id },
  })
    .sort({ _id: -1 })
    .limit(limit)
    .populate('sender', 'username profile.avatar profile.displayName')
    .populate('replyTo', chat.REPLY_FIELDS)
    .lean();
  return messages
    .filter((m) => {
      const room = rooms.get(m.conversation.toString());
      if (!room) return false;
      const { clearedAt } = chat.settingsOf(room, user._id);
      return !clearedAt || m.createdAt > clearedAt;
    })
    .map((m) => chat.serializeMessage({ ...m, sender: m.sender?._id }, user._id, m.sender));
};

// @desc    Messages I starred, newest first
// @route   GET /api/messages/starred
// @access  Private
const getStarred = async (req, res, next) => {
  try {
    const messages = await listAcrossChats(req.user, { starredBy: req.user._id }, 100);
    return successResponse(res, 200, 'Starred messages fetched', { messages });
  } catch (error) {
    return next(error);
  }
};

// @desc    Search the text of my messages, everywhere or in one conversation
// @route   GET /api/messages/search?q=&conversationId=
// @access  Private
const searchMessages = async (req, res, next) => {
  try {
    const q = asString(req.query.q).trim().slice(0, 80);
    if (!q) return successResponse(res, 200, 'Empty search', { messages: [] });
    const conversationId = asString(req.query.conversationId);
    if (conversationId) requireId(conversationId, 'conversation');
    const messages = await listAcrossChats(
      req.user,
      { content: new RegExp(escapeRegex(q), 'i'), ...(conversationId ? { conversation: conversationId } : {}) },
      clampInt(req.query.limit, { fallback: 40, max: 100 })
    );
    return successResponse(res, 200, 'Messages found', { messages });
  } catch (error) {
    return next(error);
  }
};

// @desc    Download an attachment. Only people in a chat that shows it may.
// @route   GET /api/messages/media/:mediaId
// @access  Private
const getMedia = async (req, res, next) => {
  try {
    requireId(req.params.mediaId, 'file');
    const holders = await Message.find({ 'media.file': req.params.mediaId, isDeleted: false }).select('conversation media.name').lean();
    const allowed = holders.length
      && await Conversation.exists({ _id: { $in: holders.map((m) => m.conversation) }, participants: req.user._id });
    if (!allowed) throw httpError(404, 'That file is no longer here.');
    const file = await MessageMedia.findById(req.params.mediaId).lean();
    if (!file) throw httpError(404, 'That file is no longer here.');

    const buffer = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data.buffer);
    res.set({
      'Content-Type': file.mime,
      'Content-Disposition': `${messageTypeOf(file.mime) === 'document' ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(holders[0].media?.name || 'file')}`,
      'Cache-Control': 'private, max-age=2592000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.send(buffer);
  } catch (error) {
    return next(error);
  }
};

// @desc    People to start a chat with: who I follow, who follows me, then others
// @route   GET /api/messages/contacts
// @access  Private
const getContacts = async (req, res, next) => {
  try {
    const me = req.user._id;
    const known = [...new Map([...(req.user.following || []), ...(req.user.followers || [])].map((id) => [id.toString(), id])).values()];
    const people = await User.find({ _id: { $ne: me }, status: 'Active' })
      .select('username profile.avatar profile.displayName profile.bio')
      .where('_id').in(known)
      .limit(200)
      .lean();
    const others = people.length >= 30 ? [] : await User.find({ _id: { $nin: [me, ...known] }, status: 'Active' })
      .select('username profile.avatar profile.displayName profile.bio')
      .sort({ lastSeen: -1 })
      .limit(30 - people.length)
      .lean();
    const shape = (u) => ({ ...chat.publicUser(u), bio: u.profile?.bio || '' });
    return successResponse(res, 200, 'Contacts fetched', { known: people.map(shape), others: others.map(shape) });
  } catch (error) {
    return next(error);
  }
};

// @desc    Block or unblock somebody in chat
// @route   PUT /api/messages/blocked/:userId
// @access  Private
const setBlocked = async (req, res, next) => {
  try {
    const userId = requireId(req.params.userId, 'user');
    if (sameId(userId, req.user._id)) throw httpError(400, 'You cannot block yourself.');
    const blocked = req.body.isBlocked !== false;
    if (!(await User.exists({ _id: userId }))) throw httpError(404, 'User not found');
    await User.updateOne(
      { _id: req.user._id },
      blocked ? { $addToSet: { blockedUsers: userId } } : { $pull: { blockedUsers: userId } }
    );
    return successResponse(res, 200, blocked ? 'Person blocked' : 'Person unblocked', { userId, isBlocked: blocked });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getConversations,
  getOrCreateConversation,
  updateConversation,
  clearConversation,
  getMessages,
  readConversation,
  sendMessage,
  editMessage,
  deleteMessage,
  reactToMessage,
  starMessage,
  getStarred,
  searchMessages,
  getMedia,
  getContacts,
  setBlocked,
};
