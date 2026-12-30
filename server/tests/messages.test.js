// Private chat: attachments, replies, reactions, edits, deletes, per-person
// settings, search and blocking. Run with: npm test
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const request = require('supertest');

let mongo;
let app;
let ana;
let ben;
let eve;
let room;

const register = async (username) => {
  const res = await request(app).post('/api/auth/register')
    .send({ username, email: `${username}@example.com`, password: 'correct-horse-42' });
  assert.equal(res.status, 201, res.body.message);
  const headers = { Authorization: `Bearer ${res.body.data.accessToken}` };
  const call = (method) => (url, body) => {
    const req = request(app)[method](`/api/messages${url}`).set(headers);
    return body === undefined ? req : req.send(body);
  };
  return { id: res.body.data._id, headers, get: call('get'), post: call('post'), put: call('put'), patch: call('patch'), del: call('delete') };
};

const say = async (from, to, content, extra = {}) => {
  const res = await from.post('', { recipientId: to.id, content, ...extra });
  assert.equal(res.status, 201, res.body.message);
  return res.body.data;
};
const thread = async (who) => (await who.get(`/${room}`)).body.data.messages;
const chatOf = async (who) => (await who.get('/conversations')).body.data.find((c) => c._id === room);

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

before(async () => {
  mongo = await MongoMemoryServer.create();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    MONGODB_URI: mongo.getUri(),
    JWT_SECRET: 'test-secret-that-is-definitely-long-enough-123',
    CLIENT_URL: 'http://localhost:5173',
    AUTH_RATE_LIMIT_MAX: '1000',
  });
  await mongoose.connect(process.env.MONGODB_URI);
  app = require('../app').createApp();
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  [ana, ben, eve] = await Promise.all(['ana', 'ben', 'eve'].map(register));
  room = (await say(ana, ben, 'First message')).conversation;
});

after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

describe('chat messages', () => {
  test('a retried send is stored once', async () => {
    const first = await ana.post('', { recipientId: ben.id, content: 'Only once', clientId: 'abc-1' });
    const retry = await ana.post('', { recipientId: ben.id, content: 'Only once', clientId: 'abc-1' });
    assert.equal(first.status, 201);
    assert.equal(retry.status, 200);
    assert.equal(retry.body.data._id, first.body.data._id);
    const raced = await Promise.all([1, 2, 3].map(() => ana.post('', { recipientId: ben.id, content: 'Race', clientId: 'abc-2' })));
    assert.equal(new Set(raced.map((r) => r.body.data._id)).size, 1);
    assert.equal((await thread(ben)).filter((m) => m.content === 'Race').length, 1);
  });

  test('reading marks messages read, and looking without reading does not', async () => {
    const sent = await say(ana, ben, 'Seen yet?');
    assert.equal(sent.isRead, false);
    await ben.get(`/${room}?markRead=false`);
    assert.ok((await chatOf(ben)).unread > 0);
    const read = await ben.post(`/${room}/read`, {});
    assert.ok(read.body.data.readAt);
    assert.equal((await chatOf(ben)).unread, 0);
    const mine = (await thread(ana)).find((m) => m._id === sent._id);
    assert.equal(mine.isRead, true);
    assert.ok(mine.readAt && mine.deliveredAt);
    assert.equal((await eve.post(`/${room}/read`, {})).status, 403);
  });

  test('replies quote a message from the same chat only', async () => {
    const original = await say(ana, ben, 'Quote me');
    const reply = await say(ben, ana, 'Quoted', { replyTo: original._id });
    assert.equal(reply.replyTo.content, 'Quote me');
    const elsewhere = await say(eve, ana, 'Different chat');
    const wrong = await say(ben, ana, 'Not quoted', { replyTo: elsewhere._id });
    assert.equal(wrong.replyTo, null);
  });

  test('one reaction per person, replaceable and removable, emoji only', async () => {
    const m = await say(ana, ben, 'React to me');
    for (const bad of ['hello', '<b>', '12', 'a👍']) {
      assert.equal((await ben.put(`/item/${m._id}/reaction`, { emoji: bad })).status, 400, bad);
    }
    await ben.put(`/item/${m._id}/reaction`, { emoji: '👍' });
    await ana.put(`/item/${m._id}/reaction`, { emoji: '😂' });
    const changed = await ben.put(`/item/${m._id}/reaction`, { emoji: '❤️' });
    assert.deepEqual(changed.body.data.reactions.map((r) => r.emoji).sort(), ['❤️', '😂'].sort());
    const family = await ben.put(`/item/${m._id}/reaction`, { emoji: '👨‍👩‍👧‍👦' });
    assert.equal(family.status, 200);
    const removed = await ben.put(`/item/${m._id}/reaction`, { emoji: null });
    assert.deepEqual(removed.body.data.reactions, [{ user: ana.id, emoji: '😂' }]);
    assert.equal((await eve.put(`/item/${m._id}/reaction`, { emoji: '👍' })).status, 404, 'outsiders cannot react');
  });

  test('editing is for the sender and for 15 minutes', async () => {
    const m = await say(ana, ben, 'Tpyo');
    assert.equal((await ben.patch(`/item/${m._id}`, { content: 'hijack' })).status, 403);
    const edited = await ana.patch(`/item/${m._id}`, { content: 'Typo' });
    assert.equal(edited.body.data.content, 'Typo');
    assert.equal(edited.body.data.isEdited, true);
    await mongoose.connection.collection('messages').updateOne({ _id: new mongoose.Types.ObjectId(m._id) }, { $set: { createdAt: new Date(Date.now() - 16 * 60 * 1000) } });
    assert.equal((await ana.patch(`/item/${m._id}`, { content: 'Too late' })).status, 400);
  });

  test('delete for me hides it from me only; delete for everyone leaves a marker', async () => {
    const m = await say(ana, ben, 'Gone for Ben');
    await ben.del(`/item/${m._id}?for=me`);
    assert.ok(!(await thread(ben)).some((x) => x._id === m._id));
    assert.ok((await thread(ana)).some((x) => x._id === m._id));
    assert.notEqual((await chatOf(ben)).lastMessage._id, m._id, 'the list shows the newest message I can still see');

    const secret = await say(ana, ben, 'Secret text');
    const answer = await say(ben, ana, 'About that', { replyTo: secret._id });
    assert.equal((await ben.del(`/item/${secret._id}?for=everyone`)).status, 403);
    assert.equal((await ana.del(`/item/${secret._id}?for=everyone`)).status, 200);
    const seen = await ben.get(`/${room}`);
    assert.ok(!JSON.stringify(seen.body).includes('Secret text'), 'the text is gone, also from quotes');
    assert.equal(seen.body.data.messages.find((x) => x._id === secret._id).isDeleted, true);
    assert.equal(seen.body.data.messages.find((x) => x._id === answer._id).replyTo.isDeleted, true);
  });

  test('stars are private and listed', async () => {
    const m = await say(ana, ben, 'Star me');
    const starred = await ben.put(`/item/${m._id}/star`, { isStarred: true });
    assert.equal(starred.body.data.isStarred, true);
    assert.equal(starred.body.data.starredBy, undefined);
    assert.equal((await thread(ana)).find((x) => x._id === m._id).isStarred, false);
    assert.deepEqual((await ben.get('/starred')).body.data.messages.map((x) => x._id), [m._id]);
    assert.equal((await ana.get('/starred')).body.data.messages.length, 0);
  });

  test('search is literal and stays inside my own chats', async () => {
    await say(ana, ben, 'The budget is 100% (final)');
    const hit = await ben.get('/search').query({ q: '100% (' });
    assert.equal(hit.body.data.messages.length, 1);
    assert.equal((await eve.get('/search').query({ q: 'budget' })).body.data.messages.length, 0);
    assert.equal((await eve.get('/search').query({ q: 'budget', conversationId: room })).body.data.messages.length, 0);
  });
});

describe('chat attachments', () => {
  test('photos and documents are private, and forwarded copies share the file', async () => {
    const sent = await request(app).post('/api/messages').set(ana.headers)
      .field('recipientId', ben.id).field('content', 'Look').field('width', '1').field('height', '1')
      .attach('file', PNG, { filename: 'añadido.png', contentType: 'image/png' });
    assert.equal(sent.status, 201, sent.body.message);
    const { media, type } = sent.body.data;
    assert.equal(type, 'image');
    assert.equal(media.name, 'añadido.png');

    const file = await ben.get(`/media/${media.id}`);
    assert.equal(file.status, 200);
    assert.equal(file.headers['content-type'], 'image/png');
    assert.deepEqual(file.body, PNG);
    assert.equal((await eve.get(`/media/${media.id}`)).status, 404, 'outsiders cannot open the file');
    assert.equal((await request(app).get(`/api/messages/media/${media.id}`)).status, 401);

    const forwarded = await ben.post('', { recipientId: eve.id, forwardOf: sent.body.data._id });
    assert.equal(forwarded.status, 201);
    assert.equal(forwarded.body.data.isForwarded, true);
    assert.equal((await eve.get(`/media/${media.id}`)).status, 200);

    await ana.del(`/item/${sent.body.data._id}?for=everyone`);
    assert.equal((await eve.get(`/media/${media.id}`)).status, 200, 'the forwarded copy still works');
    await ben.del(`/item/${forwarded.body.data._id}?for=everyone`);
    assert.equal(await mongoose.model('MessageMedia').countDocuments(), 0, 'nothing is left behind');
  });

  test('voice notes keep their length and shape', async () => {
    const sent = await request(app).post('/api/messages').set(ana.headers)
      .field('recipientId', ben.id).field('duration', '3.2').field('waveform', '[10,250,-4,"x"]')
      .attach('file', Buffer.from('fake-opus'), { filename: 'voice.webm', contentType: 'audio/webm;codecs=opus' });
    assert.equal(sent.status, 201, sent.body.message);
    assert.equal(sent.body.data.type, 'voice');
    assert.equal(sent.body.data.media.duration, 3.2);
    assert.deepEqual(sent.body.data.media.waveform, [10, 100, 0, 0]);
  });

  test('files a browser could run are refused', async () => {
    for (const [filename, contentType] of [['x.html', 'text/html'], ['x.svg', 'image/svg+xml'], ['x.js', 'text/javascript']]) {
      const res = await request(app).post('/api/messages').set(ana.headers).field('recipientId', ben.id)
        .attach('file', Buffer.from('<script>1</script>'), { filename, contentType });
      assert.equal(res.status, 400, filename);
    }
    const big = await request(app).post('/api/messages').set(ana.headers).field('recipientId', ben.id)
      .attach('file', Buffer.alloc(8 * 1024 * 1024 + 1), { filename: 'big.pdf', contentType: 'application/pdf' });
    assert.equal(big.status, 413);
  });
});

describe('chat settings', () => {
  test('pin, mute, archive and mark unread are mine alone', async () => {
    const res = await ben.patch(`/conversations/${room}`, { isPinned: true, isMuted: true, isArchived: true, isUnread: true });
    assert.equal(res.status, 200);
    const mine = await chatOf(ben);
    assert.deepEqual([mine.isPinned, mine.isMuted, mine.isArchived], [true, true, true]);
    assert.ok(mine.unread >= 1);
    const theirs = await chatOf(ana);
    assert.deepEqual([theirs.isPinned, theirs.isMuted, theirs.isArchived], [false, false, false]);
    assert.equal(theirs.settings, undefined, 'raw settings are not exposed');
    await ben.patch(`/conversations/${room}`, { isArchived: false, isMuted: false, isPinned: false });
    assert.equal((await chatOf(ben)).isArchived, false);
    assert.equal((await eve.patch(`/conversations/${room}`, { isPinned: true })).status, 403);
  });

  test('a deleted chat disappears for me, returns empty with the next message, and is kept by the other', async () => {
    const before = (await thread(ana)).length;
    await ben.del(`/conversations/${room}`);
    assert.equal(await chatOf(ben), undefined);
    assert.equal((await thread(ana)).length, before);
    await say(ana, ben, 'Hello again');
    assert.equal((await chatOf(ben)).unread, 1);
    assert.deepEqual((await thread(ben)).map((m) => m.content), ['Hello again']);

    await ben.del(`/conversations/${room}?keep=true`);
    assert.equal((await chatOf(ben)).lastMessage, null, 'a cleared chat stays in the list');
    assert.equal((await thread(ben)).length, 0);
  });

  test('blocking stops messages both ways until it is lifted', async () => {
    await ben.put(`/blocked/${ana.id}`, { isBlocked: true });
    assert.equal((await ana.post('', { recipientId: ben.id, content: 'Hi' })).status, 403);
    assert.equal((await ben.post('', { recipientId: ana.id, content: 'Hi' })).status, 403);
    assert.equal((await chatOf(ben)).isBlocked, true);
    const seenByAna = await chatOf(ana);
    assert.equal(seenByAna.isBlocked, false);
    assert.equal(seenByAna.participants.find((p) => p._id === ben.id).lastSeen, null);
    assert.ok(!JSON.stringify(seenByAna).includes('blockedUsers'));
    await ben.put(`/blocked/${ana.id}`, { isBlocked: false });
    assert.equal((await ana.post('', { recipientId: ben.id, content: 'Hi' })).status, 201);
  });

  test('contacts list people I know first and never expose emails', async () => {
    await request(app).post(`/api/users/${ben.id}/follow`).set(ana.headers);
    const res = await ana.get('/contacts');
    assert.deepEqual(res.body.data.known.map((u) => u.username), ['ben']);
    assert.ok(res.body.data.others.some((u) => u.username === 'eve'));
    assert.ok(!JSON.stringify(res.body).includes('@example.com'));
  });

  test('restoring a session returns the user in the same response', async () => {
    const login = await request(app).post('/api/auth/login').send({ username: 'eve', password: 'correct-horse-42' });
    const cookie = login.headers['set-cookie'].map((c) => c.split(';')[0]).find((c) => c.startsWith('jwt_refresh=ey'));
    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
    assert.equal(res.body.data.user.username, 'eve');
    assert.equal(res.body.data.user.password, undefined);
    assert.equal(res.body.data.user.blockedUsers, undefined);
    assert.equal(res.body.data.user.refreshToken, undefined);
  });
});
