const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');
const config = require('../config/config');
const { corsOriginCallback } = require('../utils/origins');
const Conversation = require('../models/Conversation');
const { markDelivered, findPresenceAudience, setPresence } = require('../services/messagingService');

let io;

const isId = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
const userRoom = (userId) => `user_${userId}`;

// Who is connected right now, by number of open tabs. Kept in memory because
// it must never outlive the process: a crash cannot leave somebody "online".
const connections = new Map();
const isUserOnline = (userId) => connections.has(String(userId));
const OFFLINE_GRACE_MS = 4000; // a page reload is not "going offline"

const announcePresence = async (userId, isOnline) => {
  const [audience] = await Promise.all([findPresenceAudience(userId), setPresence(userId, isOnline)]);
  const payload = { userId, isOnline, lastSeen: new Date() };
  audience.forEach((id) => io.to(userRoom(id)).emit('presence', payload));
};

const deliverWaiting = async (userId) => {
  const delivered = await markDelivered(userId);
  delivered.forEach(({ conversationId, deliveredAt, recipients }) => {
    recipients.forEach((id) => io.to(userRoom(id)).emit('messages_delivered', { conversationId, userId, deliveredAt }));
  });
};

const quietly = (label, promise) => promise.catch((error) => logger.warn(`${label} failed: ${error.message}`));

const trackConnection = (socket) => {
  const { userId } = socket;
  const open = connections.get(userId);
  if (open?.leaving) clearTimeout(open.leaving);
  connections.set(userId, { tabs: (open?.tabs || 0) + 1, leaving: null });
  if (!open) quietly('presence', announcePresence(userId, true));
  quietly('delivery', deliverWaiting(userId));

  socket.on('disconnect', () => {
    const entry = connections.get(userId);
    if (!entry) return;
    entry.tabs -= 1;
    if (entry.tabs > 0) return;
    entry.leaving = setTimeout(() => {
      if (connections.get(userId) !== entry || entry.tabs > 0) return;
      connections.delete(userId);
      quietly('presence', announcePresence(userId, false));
    }, OFFLINE_GRACE_MS);
    entry.leaving.unref();
  });
};

const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: corsOriginCallback,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    maxHttpBufferSize: 1e5, // 100 KB: sockets only carry small control events
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication error: Token missing'));

    try {
      const decoded = jwt.verify(token, config.jwt.secret);
      socket.userId = decoded.userId;
      return next();
    } catch {
      return next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    // Each socket joins only its own private room, derived from the verified
    // token. Clients can no longer subscribe to another user's events.
    socket.join(userRoom(socket.userId));
    trackConnection(socket);

    // conversationId → the other people in it, filled in after the membership
    // check below, so typing also reaches them while the chat is closed.
    const peers = new Map();

    socket.on('join_debate', (debateId) => {
      if (isId(debateId)) socket.join(`debate_${debateId}`);
    });

    socket.on('leave_debate', (debateId) => {
      if (isId(debateId)) socket.leave(`debate_${debateId}`);
    });

    socket.on('debate_typing', ({ debateId, username } = {}) => {
      if (isId(debateId) && socket.rooms.has(`debate_${debateId}`)) {
        socket.to(`debate_${debateId}`).emit('debate_typing', { username: String(username || '').slice(0, 30) });
      }
    });

    socket.on('debate_stop_typing', ({ debateId, username } = {}) => {
      if (isId(debateId) && socket.rooms.has(`debate_${debateId}`)) {
        socket.to(`debate_${debateId}`).emit('debate_stop_typing', { username: String(username || '').slice(0, 30) });
      }
    });

    socket.on('join_conversation', async (conversationId) => {
      if (!isId(conversationId)) return;
      try {
        const conversation = await Conversation.findOne({ _id: conversationId, participants: socket.userId })
          .select('participants')
          .lean();
        if (!conversation) return;
        peers.set(conversationId, conversation.participants.map(String).filter((id) => id !== socket.userId));
        socket.join(`conv_${conversationId}`);
      } catch (error) {
        logger.warn(`join_conversation failed: ${error.message}`);
      }
    });

    socket.on('leave_conversation', (conversationId) => {
      if (!isId(conversationId)) return;
      peers.delete(conversationId);
      socket.leave(`conv_${conversationId}`);
    });

    // One broadcast over the open chat and the other person's private room;
    // Socket.IO delivers it once to a tab that is in both.
    const relayTyping = (event) => ({ conversationId, isRecording } = {}) => {
      if (!isId(conversationId) || !socket.rooms.has(`conv_${conversationId}`)) return;
      const rooms = [`conv_${conversationId}`, ...(peers.get(conversationId) || []).map(userRoom)];
      socket.to(rooms).emit(event, { conversationId, userId: socket.userId, isRecording: isRecording === true });
    };
    socket.on('typing', relayTyping('typing'));
    socket.on('stop_typing', relayTyping('stop_typing'));
  });

  return io;
};

// Emitters are no-ops before initialisation (e.g. in API tests) so that
// controllers never fail because real-time delivery is unavailable.
const emitToUser = (userId, event, payload) => {
  if (io && userId) io.to(userRoom(userId)).emit(event, payload);
};

const emitToRoom = (room, event, payload) => {
  if (io) io.to(room).emit(event, payload);
};

module.exports = {
  initSocket,
  emitToUser,
  emitToRoom,
  isUserOnline,
};
