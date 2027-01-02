// Complaint Box API tests against an in-memory MongoDB.
// Run with: npm test
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const request = require('supertest');

let mongo;
let app;
const people = {};

const auth = (who) => ({ Authorization: `Bearer ${people[who].token}` });
const as = (who, method, path) => {
  const req = request(app)[method](`/api/complaints${path}`);
  return who ? req.set(auth(who)) : req;
};
const model = (name) => mongoose.model(name);

// Notifications are sent after the response, so they are waited for.
const until = async (check, label) => {
  for (let i = 0; i < 60; i += 1) {
    const result = await check();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return assert.fail(`Timed out: ${label}`);
};
const notices = (who, type) => model('Notification').find({ recipient: people[who].id, type }).sort({ _id: -1 }).lean();

const draft = (over = {}) => ({
  title: 'Streetlights broken on Tank Bund Road',
  category: 'infrastructure',
  description: 'None of the streetlights between the temple and the bus stop have worked since October. People cross in the dark.',
  area: 'Tank Bund',
  city: 'Hyderabad',
  state: 'Telangana',
  ...over,
});
const raise = async (who, over) => {
  const res = await as(who, 'post', '').send(draft(over));
  assert.equal(res.status, 201, res.body.message);
  return res.body.data;
};

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = mongo.getUri();
  process.env.JWT_SECRET = 'test-secret-that-is-definitely-long-enough-123';
  process.env.CLIENT_URL = 'http://localhost:5173';
  process.env.AUTH_RATE_LIMIT_MAX = '1000';
  process.env.RATE_LIMIT_MAX = '100000';

  await mongoose.connect(process.env.MONGODB_URI);
  app = require('../app').createApp();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));

  for (const username of ['asha', 'bilal', 'chen', 'dora', 'emeka', 'farah', 'gita', 'hugo', 'mod_mina', 'mod_omar', 'admin_ada']) {
    const res = await request(app).post('/api/auth/register').send({ username, email: `${username}@example.com`, password: 'correct-horse-42' });
    assert.equal(res.status, 201, res.body.message);
    people[username] = { token: res.body.data.accessToken, id: res.body.data._id };
  }
  await model('User').updateMany({ username: /^mod_/ }, { role: 'Moderator' });
  await model('User').updateOne({ username: 'admin_ada' }, { role: 'Admin' });
});

after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

/* ---- Files made by hand, with something to hide in them ---- */

const SECRET = 'GPS 17.4239N 78.4738E Owner Asha';
const segment = (marker, body) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
};
const jpeg = () => Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
  segment(0xe1, Buffer.from(`Exif\0\0${SECRET}`, 'latin1')),
  segment(0xfe, Buffer.from(SECRET)),
  segment(0xc0, Buffer.from([8, 0, 40, 0, 60, 1, 1, 0x11, 0])), // 60 x 40
  segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])),
  Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56]),
  Buffer.from([0xff, 0xd9]),
  Buffer.from(SECRET), // a clip that some phones append
]);
const chunk = (type, body) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body, Buffer.alloc(4)]);
};
const png = () => Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', Buffer.from([0, 0, 0, 30, 0, 0, 0, 20, 8, 2, 0, 0, 0])),
  chunk('tEXt', Buffer.from(SECRET)),
  chunk('eXIf', Buffer.from(SECRET)),
  chunk('IDAT', Buffer.from([1, 2, 3])),
  chunk('IEND', Buffer.alloc(0)),
]);
const riff = (type, body) => {
  const head = Buffer.alloc(8);
  head.write(type, 0, 'latin1');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body, Buffer.alloc(body.length % 2)]);
};
const webp = () => {
  const body = Buffer.concat([
    riff('VP8X', Buffer.from([0x0c, 0, 0, 0, 49, 0, 0, 24, 0, 0])), // 50 x 25
    riff('VP8 ', Buffer.from([1, 2, 3, 0x9d, 1, 0x2a, 50, 0, 25, 0])),
    riff('EXIF', Buffer.from(SECRET)),
    riff('XMP ', Buffer.from(SECRET)),
  ]);
  const head = Buffer.from('RIFF\0\0\0\0WEBP', 'latin1');
  head.writeUInt32LE(body.length + 4, 4);
  return Buffer.concat([head, body]);
};
const pdf = () => Buffer.from('%PDF-1.4 a letter from the municipal office %%EOF');

const raiseWith = async (who, over, files) => {
  const req = as(who, 'post', '');
  Object.entries(draft(over)).forEach(([key, value]) => req.field(key, value));
  files.forEach(([data, filename, contentType]) => req.attach('evidence', data, { filename, contentType }));
  return req;
};
const openFile = (who, url) => {
  const req = request(app).get(url).buffer(true).parse((res, done) => {
    const parts = [];
    res.on('data', (part) => parts.push(part));
    res.on('end', () => done(null, Buffer.concat(parts)));
  });
  return who ? req.set(auth(who)) : req;
};

describe('raising a complaint', () => {
  test('needs an account', async () => {
    const res = await as(null, 'post', '').send(draft());
    assert.equal(res.status, 401);
  });

  test('explains what is missing', async () => {
    const cases = [
      [{ title: 'Short' }, /title needs at least/],
      [{ category: 'aliens' }, /category/i],
      [{ category: 'constructor' }, /category/i],
      [{ description: 'Too short.' }, /description needs at least/],
      [{ description: 'x'.repeat(4001) }, /up to 4000/],
      [{ title: { $gt: '' } }, /title needs at least/],
    ];
    for (const [over, message] of cases) {
      const res = await as('asha', 'post', '').send(draft(over));
      assert.equal(res.status, 400);
      assert.match(res.body.message, message);
    }
    assert.equal(await model('Complaint').countDocuments(), 0);
  });

  test('refuses private details but lets public numbers through', async () => {
    const text = draft().description;
    const cases = [
      [{ description: `${text} Call him on 98765 43210.` }, /phone number/],
      [{ description: `${text} Call +44 20 7946 0958 now.` }, /phone number/],
      [{ description: `${text} Write to ravi.k@example.com.` }, /email address/],
      [{ description: `${text} His Aadhaar is 2345 6789 0123.` }, /ID number/],
      [{ description: `${text} He lives in house no. 12.` }, /home address/],
      [{ area: 'Flat 302, Sai Residency' }, /home address/],
    ];
    for (const [over, message] of cases) {
      const res = await as('asha', 'post', '').send(draft(over));
      assert.equal(res.status, 400, JSON.stringify(over));
      assert.match(res.body.message, message);
    }
    const fine = `${text} We called 100, 1800-599-0099 and 040-27852400. Our reference is 2026010212345, filed on 12-11-2026 about 4 houses.`;
    const complaint = await raise('asha', { description: fine });
    assert.equal(complaint.description, fine);
    await as('asha', 'delete', `/${complaint._id}`);
  });

  test('publishes with a profile, counts it and gives it an address', async () => {
    const complaint = await raise('asha');
    assert.equal(complaint.author.username, 'asha');
    assert.equal(complaint.status, 'OPEN');
    assert.equal(complaint.isMine, true);

    const list = await as(null, 'get', '');
    assert.equal(list.status, 200, 'reading is public');
    assert.equal(list.body.data.complaints[0]._id, complaint._id);
    assert.equal(list.body.data.complaints[0].isMine, false);
    assert.equal(list.body.data.total, 1);

    const overview = await as(null, 'get', '/overview');
    assert.deepEqual(overview.body.data.stats, { total: 1, open: 1, underReview: 0, actionReported: 0, resolved: 0, closed: 0 });
    assert.deepEqual(overview.body.data.trending, [{ category: 'infrastructure', raised: 1, supports: 0 }]);
    assert.deepEqual(overview.body.data.places, [{ city: 'Hyderabad', state: 'Telangana', count: 1 }]);

    const page = await as(null, 'get', `/${complaint._id}`);
    assert.equal(page.status, 200);
    assert.equal(page.body.data.complaint.title, complaint.title);
    assert.deepEqual(page.body.data.permissions.transitions, []);
  });

  test('the same form is published once, even when sent twice at the same time', async () => {
    const form = draft({ title: 'Water supply cut without any notice', clientId: 'form-1' });
    const both = await Promise.all([as('bilal', 'post', '').send(form), as('bilal', 'post', '').send(form)]);
    const ids = new Set(both.map((res) => res.body.data?._id));
    assert.equal(ids.size, 1, both.map((res) => `${res.status} ${res.body.message}`).join(' | '));
    const again = await as('bilal', 'post', '').send(form);
    assert.equal(again.status, 200);
    assert.ok(ids.has(again.body.data._id));
    assert.equal(await model('Complaint').countDocuments({ title: form.title }), 1);

    const copy = await as('bilal', 'post', '').send({ ...form, clientId: 'form-2', title: form.title.toUpperCase() });
    assert.equal(copy.status, 409);
  });

  test('one account can raise five an hour', async () => {
    for (let i = 0; i < 5; i += 1) await raise('hugo', { title: `Overflowing bins behind market number ${i}`, category: 'environment', city: 'Pune', area: 'Camp', state: 'Maharashtra' });
    const sixth = await as('hugo', 'post', '').send(draft({ title: 'One more about the overflowing bins' }));
    assert.equal(sixth.status, 429);
    assert.match(sixth.body.message, /several complaints/);
  });
});

describe('anonymous complaints', () => {
  test('nothing a reader can reach gives the author away', async () => {
    const author = people.chen;
    const res = await raiseWith('chen', { title: 'Officer asked for money at the traffic stop', category: 'police', isAnonymous: 'true' }, [
      [jpeg(), 'Chen Wei phone photo.jpg', 'image/jpeg'],
      [pdf(), 'Chen Wei receipt.pdf', 'application/pdf'],
    ]);
    assert.equal(res.status, 201, res.body.message);
    const complaint = res.body.data;
    const path = `/${complaint._id}`;
    assert.equal(complaint.author, null);
    assert.equal(complaint.isAnonymous, true);
    assert.equal(complaint.isMine, true, 'the author recognises their own');

    // The author takes part in every way an author can.
    const question = await as('dora', 'post', `${path}/comments`).send({ content: 'Did you get a receipt for it?' });
    await as('chen', 'post', `${path}/comments`).send({ content: 'No, he refused to write one.', parentComment: question.body.data._id });
    await as('chen', 'post', `${path}/comments`).send({ content: 'It happened near the flyover.' });
    await as('chen', 'put', `${path}/support`).send({ on: true });
    await as('dora', 'put', `${path}/follow`).send({ on: true });
    assert.equal((await as('chen', 'post', `${path}/updates`).send({ text: 'I have written to the commissioner.' })).status, 201);
    assert.equal((await as('chen', 'post', `${path}/status`).send({ status: 'ACTION_REPORTED', note: 'The station called me back today.' })).status, 200);

    const traces = [author.id, 'chen', 'Chen Wei'];
    const paths = ['', '?sort=updated', '?q=officer', '/overview', path, `${path}/comments`, `${path}/comments?parent=${question.body.data._id}`];
    for (const reader of [null, 'dora', 'mod_mina', 'admin_ada']) {
      for (const at of paths) {
        const seen = await as(reader, 'get', at);
        assert.equal(seen.status, 200);
        traces.forEach((trace) => assert.ok(!JSON.stringify([seen.body, seen.headers]).includes(trace), `${reader || 'guest'} sees “${trace}” in ${at}`));
      }
    }
    const check = await as('dora', 'post', '/check').send(draft({ title: 'Officer asked for money at a traffic stop', category: 'police' }));
    assert.equal(check.body.data.similar[0]._id, complaint._id);
    traces.forEach((trace) => assert.ok(!JSON.stringify(check.body).includes(trace)));
    const queue = await as('mod_mina', 'get', '/moderation/queue');
    assert.equal(queue.body.data.files[0].name, 'Document 1.pdf');
    traces.forEach((trace) => assert.ok(!JSON.stringify(queue.body).includes(trace)));

    const thread = (await as('dora', 'get', `${path}/comments?parent=${question.body.data._id}`)).body.data.comments;
    assert.equal(thread[0].author, null);
    assert.equal(thread[0].isByAuthor, true);

    // Notifications name the complaint, not the person.
    await until(async () => (await notices('dora', 'complaintStatus')).length, 'a follower hears about the status');
    const received = await request(app).get('/api/notifications').set(auth('dora'));
    assert.ok(received.body.data.notifications.some((n) => n.type === 'complaintReply' && n.message.startsWith('The author replied')));
    assert.ok(received.body.data.notifications.some((n) => n.type === 'complaintUpdate'));
    traces.forEach((trace) => assert.ok(!JSON.stringify(received.body).includes(trace), `“${trace}” in a notification`));
  });

  test('blocking somebody does not reveal what they raised anonymously', async () => {
    const hidden = await raise('emeka', { title: 'Clinic turns away patients without papers', category: 'healthcare', isAnonymous: true });
    const named = await raise('emeka', { title: 'School roof leaks over two classrooms', category: 'education' });
    const note = await as('emeka', 'post', `/${hidden._id}/comments`).send({ content: 'This is still going on.' });
    await as('emeka', 'post', `/${named._id}/comments`).send({ content: 'It rained in again today.' });

    const block = await request(app).put(`/api/messages/blocked/${people.emeka.id}`).set(auth('farah')).send({ isBlocked: true });
    assert.equal(block.status, 200, block.body.message);
    const ids = (await as('farah', 'get', '?limit=30')).body.data.complaints.map((c) => c._id);
    assert.ok(!ids.includes(named._id), 'the named one is hidden');
    assert.ok(ids.includes(hidden._id), 'the anonymous one stays');
    const comments = (await as('farah', 'get', `/${hidden._id}/comments`)).body.data.comments;
    assert.equal(comments[0]._id, note.body.data._id, 'so does the author’s comment on it');
    assert.equal((await as('farah', 'get', `/${named._id}/comments`)).body.data.comments.length, 0);
  });

  test('only an admin can look up the name, and has to say why', async () => {
    const complaint = await model('Complaint').findOne({ author: people.chen.id }).lean();
    const path = `/moderation/complaints/${complaint._id}/identity`;
    assert.equal((await as('dora', 'post', path).send({ reason: 'I would like to know' })).status, 403);
    assert.equal((await as('mod_mina', 'post', path).send({ reason: 'I would like to know' })).status, 403);
    assert.equal((await as('admin_ada', 'post', path).send({})).status, 400);
    assert.equal(await model('ModerationRecord').countDocuments({ action: 'viewIdentity' }), 0);

    const res = await as('admin_ada', 'post', path).send({ reason: 'Court order 14 of 2027' });
    assert.equal(res.body.data.author.username, 'chen');
    const record = await model('ModerationRecord').findOne({ action: 'viewIdentity' }).lean();
    assert.equal(String(record.moderator), people.admin_ada.id);
    assert.equal(record.reason, 'Court order 14 of 2027');
  });
});

describe('evidence', () => {
  test('photos are cleaned of everything but the picture', async () => {
    const res = await raiseWith('dora', { title: 'Open drain beside the primary school', category: 'environment' }, [
      [jpeg(), 'one.jpg', 'image/jpeg'], [png(), 'two.png', 'image/png'], [webp(), 'three.webp', 'image/webp'],
    ]);
    assert.equal(res.status, 201, res.body.message);
    const files = res.body.data.attachments;
    assert.deepEqual(files.map((f) => [f.name, f.width, f.height, f.state]), [['Photo 1', 60, 40, 'public'], ['Photo 2', 30, 20, 'public'], ['Photo 3', 50, 25, 'public']]);
    for (const [i, type] of ['image/jpeg', 'image/png', 'image/webp'].entries()) {
      const opened = await openFile(null, files[i].url);
      assert.equal(opened.status, 200);
      assert.equal(opened.headers['content-type'], type);
      assert.equal(opened.headers['x-content-type-options'], 'nosniff');
      assert.ok(!opened.body.includes(SECRET) && !opened.body.includes('Exif') && !opened.body.includes('EXIF'), `${type} still carries metadata`);
      assert.ok(opened.body.length > 20);
    }

    assert.equal((await as('emeka', 'delete', `/media/${files[0]._id}`)).status, 404, 'others cannot take it back');
    assert.equal((await as('dora', 'delete', `/media/${files[0]._id}`)).status, 200);
    assert.equal((await openFile(null, files[0].url)).status, 404);
  });

  test('a file is judged by its contents, not by its name', async () => {
    const before = await model('ComplaintMedia').countDocuments();
    const fake = await raiseWith('dora', { title: 'A complaint with a strange picture' }, [[jpeg(), 'ok.jpg', 'image/jpeg'], [Buffer.from('<script>alert(1)</script>'), 'x.png', 'image/png']]);
    assert.equal(fake.status, 400);
    const broken = await raiseWith('dora', { title: 'A complaint with a strange picture' }, [[jpeg().subarray(0, 70), 'x.jpg', 'image/jpeg']]);
    assert.equal(broken.status, 400);
    const other = await raiseWith('dora', { title: 'A complaint with a strange picture' }, [[Buffer.from('MZ'), 'x.exe', 'application/octet-stream']]);
    assert.equal(other.status, 400);
    const many = await raiseWith('dora', { title: 'A complaint with a strange picture' }, Array.from({ length: 5 }, (_, i) => [png(), `${i}.png`, 'image/png']));
    assert.equal(many.status, 400);
    assert.match(many.body.message, /up to 4/);
    const large = await raiseWith('dora', { title: 'A complaint with a strange picture' }, [[Buffer.alloc(5 * 1024 * 1024 + 1), 'x.png', 'image/png']]);
    assert.equal(large.status, 413);
    assert.equal(await model('ComplaintMedia').countDocuments(), before, 'nothing was stored');
    assert.equal(await model('Complaint').countDocuments({ title: /strange picture/ }), 0);
  });

  test('documents and sensitive photos wait for a moderator', async () => {
    const res = await raiseWith('gita', { title: 'Injured by a falling signboard', category: 'infrastructure', isSensitive: 'true' }, [
      [png(), 'arm.png', 'image/png'], [pdf(), 'రసీదు hospital.pdf', 'application/pdf'],
    ]);
    const path = `/${res.body.data._id}`;
    const [photo, paper] = res.body.data.attachments;
    assert.deepEqual([photo.state, paper.state, paper.name], ['pending', 'pending', 'రసీదు hospital.pdf']);

    const seen = (await as('dora', 'get', path)).body.data.complaint;
    assert.deepEqual([seen.attachments, seen.heldCount], [[], 2]);
    assert.equal((await openFile('dora', photo.url)).status, 404);
    assert.equal((await openFile('gita', photo.url)).status, 200);
    const checked = await openFile('mod_mina', paper.url);
    assert.equal(checked.status, 200);
    assert.match(checked.headers['content-disposition'], /^attachment/);
    assert.match(checked.headers['cache-control'], /no-store/);

    assert.equal((await as('dora', 'post', `/moderation/media/${photo._id}`).send({ action: 'approve' })).status, 403);
    assert.equal((await as('mod_mina', 'post', `/moderation/media/${photo._id}`).send({ action: 'approve' })).status, 200);
    assert.equal((await as('mod_mina', 'post', `/moderation/media/${paper._id}`).send({ action: 'reject' })).status, 400, 'a refusal needs a reason');
    assert.equal((await as('mod_mina', 'post', `/moderation/media/${paper._id}`).send({ action: 'reject', reason: 'It shows a full medical record.' })).status, 200);
    assert.equal((await openFile(null, photo.url)).status, 200);
    assert.equal((await openFile(null, paper.url)).status, 404);
    await until(async () => (await notices('gita', 'complaintModeration')).some((n) => /medical record/.test(n.message)), 'the author is told why');
  });
});

describe('finding complaints', () => {
  const titles = async (query) => (await as(null, 'get', query)).body.data.complaints.map((c) => c.title);

  test('by category, status, place and words', async () => {
    assert.deepEqual(await titles('?category=police'), ['Officer asked for money at the traffic stop']);
    assert.deepEqual(await titles('?status=ACTION_REPORTED'), ['Officer asked for money at the traffic stop']);
    assert.equal((await titles('?place=Camp, pune')).length, 5);
    assert.deepEqual(await titles('?q=patients papers'), ['Clinic turns away patients without papers']);
    assert.deepEqual(await titles('?q=healthcare'), ['Clinic turns away patients without papers'], 'the category counts as a word');
    assert.equal((await titles('?q=pune bins')).length, 5, 'so does the place');
    assert.deepEqual(await titles('?q=(.*%2B['), [], 'patterns are read literally');
    assert.equal((await as(null, 'get', '?category=nope')).status, 400);
    assert.equal((await as(null, 'get', '?sort=random')).status, 400);
  });

  test('page by page without gaps or repeats', async () => {
    for (const sort of ['latest', 'supported', 'updated', 'discussed']) {
      const seen = [];
      let cursor = '';
      do {
        const { data } = (await as(null, 'get', `?limit=4&sort=${sort}&cursor=${cursor}`)).body;
        seen.push(...data.complaints.map((c) => c._id));
        cursor = data.nextCursor;
      } while (cursor);
      assert.equal(seen.length, await model('Complaint').countDocuments({ removedAt: null }), sort);
      assert.equal(new Set(seen).size, seen.length, sort);
    }
  });

  test('similar ones are suggested from the same place only', async () => {
    const here = await as('farah', 'post', '/check').send(draft({ title: 'Broken streetlight near Tank Bund', description: 'The streetlights have not worked for weeks and the road is dark at night.' }));
    assert.equal(here.body.data.similar[0].title, 'Streetlights broken on Tank Bund Road');
    assert.deepEqual(here.body.data.problems, []);
    const elsewhere = await as('farah', 'post', '/check').send(draft({ title: 'Broken streetlight near the old fort', city: 'Mysuru', state: 'Karnataka', area: '' }));
    assert.deepEqual(elsewhere.body.data.similar, []);
    const unrelated = await as('farah', 'post', '/check').send(draft({ title: 'Loud music every night until three', description: 'A hall plays music until three in the morning and nobody answers when we ring.' }));
    assert.deepEqual(unrelated.body.data.similar, []);
    const bad = await as('farah', 'post', '/check').send(draft({ title: 'Hi', area: 'Flat 3' }));
    assert.deepEqual(bad.body.data.problems.map((p) => p.field), ['title', 'area']);
  });
});

describe('support, bookmarks and follows', () => {
  test('one support per account, on or off', async () => {
    const { _id } = await raise('farah', { title: 'Footpath blocked by parked trucks' });
    const support = (who, on) => as(who, 'put', `/${_id}/support`).send({ on });
    assert.equal((await as(null, 'put', `/${_id}/support`).send({ on: true })).status, 401);
    assert.equal((await as('dora', 'put', `/${_id}/support`).send({})).status, 400);
    await Promise.all([support('dora', true), support('dora', true), support('dora', true)]);
    assert.deepEqual((await support('dora', true)).body.data, { isSupported: true, supportCount: 1 });
    assert.equal((await support('gita', true)).body.data.supportCount, 2);
    assert.equal((await as('dora', 'get', '?sort=supported')).body.data.complaints[0]._id, _id);
    assert.equal((await as(null, 'get', '/overview')).body.data.mostSupported[0]._id, _id);
    await support('dora', false);
    assert.deepEqual((await support('dora', false)).body.data, { isSupported: false, supportCount: 1 });
    assert.equal((await as('dora', 'get', `/${_id}`)).body.data.complaint.isSupported, false);
  });

  test('saved and followed complaints can be found again, by their owner', async () => {
    const [first] = (await as('gita', 'get', '?category=healthcare')).body.data.complaints;
    await as('gita', 'put', `/${first._id}/bookmark`).send({ on: true });
    await as('gita', 'put', `/${first._id}/follow`).send({ on: true });
    for (const show of ['saved', 'following']) {
      const { complaints } = (await as('gita', 'get', `?show=${show}`)).body.data;
      assert.deepEqual(complaints.map((c) => c._id), [first._id]);
      assert.deepEqual([complaints[0].isSaved, complaints[0].isFollowing], [true, true]);
      assert.equal((await as('farah', 'get', `?show=${show}`)).body.data.complaints.length, 0);
      assert.equal((await as(null, 'get', `?show=${show}`)).status, 401);
    }
    const mine = (await as('emeka', 'get', '?show=mine')).body.data.complaints;
    assert.equal(mine.length, 2, 'named and anonymous');
    await as('gita', 'put', `/${first._id}/bookmark`).send({ on: false });
    assert.equal((await as('gita', 'get', '?show=saved')).body.data.total, 0);
  });
});

describe('comments', () => {
  test('threads, editing, deleting and counts', async () => {
    const { _id } = await raise('gita', { title: 'Bus 218 skips our stop every morning', category: 'government' });
    const say = (who, content, parentComment) => as(who, 'post', `/${_id}/comments`).send({ content, parentComment });
    const first = (await say('dora', 'Same here, twice this week.')).body.data;
    const reply = (await say('bilal', 'Which stop is it?', first._id)).body.data;
    const nested = (await say('dora', 'The one by the library.', reply._id)).body.data;
    assert.equal(nested.parentComment, first._id, 'a reply to a reply joins the thread');
    assert.equal((await say('dora', '   ')).status, 400);
    assert.equal((await say('dora', 'Ring the driver on 9876543210')).status, 400);
    assert.equal((await as('dora', 'get', `/${_id}`)).body.data.complaint.commentsCount, 3);

    await until(async () => (await notices('gita', 'complaintComment')).length === 3, 'the author hears about comments');
    const toBilal = await until(async () => (await notices('bilal', 'complaintReply'))[0], 'bilal hears about the reply');
    assert.equal(String(toBilal.sender), people.dora.id);

    const path = `/${_id}/comments/${first._id}`;
    assert.equal((await as('bilal', 'patch', path).send({ content: 'Changed' })).status, 403);
    assert.equal((await as('bilal', 'delete', path)).status, 403);
    const edited = (await as('dora', 'patch', path).send({ content: 'Same here, three times this week.' })).body.data;
    assert.deepEqual([edited.content, edited.isEdited], ['Same here, three times this week.', true]);

    assert.equal((await as('dora', 'delete', path)).body.data.keepsPlace, true);
    let [top] = (await as(null, 'get', `/${_id}/comments`)).body.data.comments;
    assert.deepEqual([top.state, top.content, top.author, top.repliesCount], ['deleted', '', null, 2]);
    await as('bilal', 'delete', `/${_id}/comments/${reply._id}`);
    await as('dora', 'delete', `/${_id}/comments/${nested._id}`);
    [top] = (await as(null, 'get', `/${_id}/comments`)).body.data.comments;
    assert.equal(top, undefined, 'the empty place went with its last reply');
    assert.equal((await as(null, 'get', `/${_id}`)).body.data.complaint.commentsCount, 0);
  });

  test('load page by page, newest first', async () => {
    const { _id } = (await as(null, 'get', '?q=bus 218')).body.data.complaints[0];
    for (let i = 1; i <= 5; i += 1) await as('farah', 'post', `/${_id}/comments`).send({ content: `Comment ${i}` });
    const one = (await as(null, 'get', `/${_id}/comments?limit=3`)).body.data;
    const two = (await as(null, 'get', `/${_id}/comments?limit=3&cursor=${one.nextCursor}`)).body.data;
    assert.deepEqual([...one.comments, ...two.comments].map((c) => c.content), ['Comment 5', 'Comment 4', 'Comment 3', 'Comment 2', 'Comment 1']);
    assert.equal(two.nextCursor, null);
  });
});

describe('status and updates', () => {
  const move = (who, id, body) => as(who, 'post', `/${id}/status`).send(body);

  test('follows roles, keeps a history and tells the people concerned', async () => {
    const { _id } = await raise('bilal', { title: 'Garbage burned behind the hospital', category: 'environment' });
    await as('dora', 'put', `/${_id}/follow`).send({ on: true });

    assert.equal((await move('dora', _id, { status: 'RESOLVED', note: 'I say that it is fine now.' })).status, 403);
    assert.equal((await move('bilal', _id, { status: 'RESOLVED', note: 'I say that it is fine now.' })).status, 403);
    assert.equal((await move('mod_mina', _id, { status: 'UNDER_REVIEW', note: 'short' })).status, 400, 'an explanation is required');
    assert.equal((await as(null, 'get', `/${_id}`)).body.data.complaint.status, 'OPEN');
    assert.equal(await model('ComplaintStatusChange').countDocuments({ complaint: _id }), 0);

    assert.equal((await move('mod_mina', _id, { status: 'UNDER_REVIEW', note: 'We have asked the city for its records.' })).status, 200);
    assert.equal((await move('bilal', _id, { status: 'ACTION_REPORTED', note: 'The burning stopped on Monday.' })).status, 200);
    const done = await move('mod_omar', _id, { status: 'RESOLVED', note: 'The city confirmed the fine in writing.', evidenceUrl: 'https://example.org/notice' });
    assert.equal(done.body.data.complaint.status, 'RESOLVED');
    assert.ok(done.body.data.complaint.resolvedAt);

    const { timeline } = (await as(null, 'get', `/${_id}`)).body.data;
    assert.deepEqual(timeline.map((e) => [e.from, e.to, e.role, e.by.username]), [
      ['OPEN', 'UNDER_REVIEW', 'Moderator', 'mod_mina'],
      ['UNDER_REVIEW', 'ACTION_REPORTED', 'Author', 'bilal'],
      ['ACTION_REPORTED', 'RESOLVED', 'Moderator', 'mod_omar'],
    ]);
    assert.equal(timeline[2].evidenceUrl, 'https://example.org/notice');
    const overview = (await as(null, 'get', '/overview')).body.data;
    assert.equal(overview.recentlyResolved[0]._id, _id);
    assert.equal(overview.latestChanges[0].to, 'RESOLVED');
    assert.equal((await as(null, 'get', '?sort=resolved')).body.data.complaints[0]._id, _id);

    await until(async () => (await notices('dora', 'complaintStatus')).filter((n) => String(n.entity) === _id).length === 3, 'the follower hears about all three');
    const toBilal = (await notices('bilal', 'complaintStatus')).map((n) => n.message);
    assert.deepEqual(toBilal, ['Your complaint “Garbage burned behind the hospital” was resolved.', 'Your complaint “Garbage burned behind the hospital” is now under review.']);

    assert.equal((await move('bilal', _id, { status: 'CLOSED', note: 'I would like to withdraw it.' })).status, 403, 'a resolved one is settled');
    const reopened = await move('mod_mina', _id, { status: 'OPEN', note: 'The burning started again on Friday.' });
    assert.equal(reopened.body.data.complaint.resolvedAt, null);
  });

  test('two moderators cannot overwrite each other', async () => {
    const { _id } = (await as(null, 'get', '?q=garbage burned')).body.data.complaints[0];
    const both = await Promise.all([
      move('mod_mina', _id, { status: 'UNDER_REVIEW', note: 'Looking at this one now.' }),
      move('mod_omar', _id, { status: 'CLOSED', closeReason: 'duplicate', note: 'There is an older complaint.' }),
    ]);
    const changes = await model('ComplaintStatusChange').find({ complaint: _id }).sort({ _id: 1 }).lean();
    const { status } = (await as(null, 'get', `/${_id}`)).body.data.complaint;
    assert.equal(changes.at(-1).to, status, both.map((r) => r.status).join());
    changes.slice(1).forEach((change, i) => assert.equal(change.from, changes[i].to, 'the history has no gap'));
  });

  test('closing needs a reason; an author can only withdraw', async () => {
    const { _id } = await raise('bilal', { title: 'Post office closes an hour early', category: 'government' });
    assert.equal((await move('mod_mina', _id, { status: 'CLOSED', note: 'Nothing more to do here.' })).status, 400);
    assert.equal((await move('mod_mina', _id, { status: 'CLOSED', closeReason: 'withdrawn', note: 'Nothing more to do here.' })).status, 400);
    const closed = await move('bilal', _id, { status: 'CLOSED', closeReason: 'rejected', note: 'They changed the hours back.' });
    assert.equal(closed.body.data.timeline[0].closeReason, 'withdrawn');
    assert.equal((await as('dora', 'put', `/${_id}/support`).send({ on: true })).status, 409);
    assert.equal((await as('bilal', 'post', `/${_id}/updates`).send({ text: 'One more thing to add here.' })).status, 409);
  });

  test('moderators do not review their own complaints', async () => {
    const { _id } = await raise('mod_mina', { title: 'Library closed for repairs since May', category: 'education' });
    assert.equal((await move('mod_mina', _id, { status: 'RESOLVED', note: 'I have decided that it is fine.' })).status, 403);
    assert.equal((await as('mod_mina', 'post', `/moderation/complaints/${_id}`).send({ action: 'remove', reason: 'I changed my mind.' })).status, 403);
    assert.deepEqual((await as('mod_mina', 'get', `/${_id}`)).body.data.permissions.transitions, ['ACTION_REPORTED', 'CLOSED']);
    assert.equal((await move('mod_omar', _id, { status: 'UNDER_REVIEW', note: 'Asked the library for a date.' })).status, 200);
  });

  test('updates keep the author, verified facts and official answers apart', async () => {
    const { _id } = (await as(null, 'get', '?q=library closed')).body.data.complaints[0];
    const add = (who, body) => as(who, 'post', `/${_id}/updates`).send(body);
    assert.equal((await add('dora', { text: 'I am just passing by here.' })).status, 403);
    const own = await add('mod_mina', { text: 'The sign on the door is gone.', kind: 'official', sourceName: 'The city' });
    assert.equal(own.body.data.timeline.at(-1).kind, 'author', 'an author cannot speak for an office');
    assert.equal(own.body.data.timeline.at(-1).source, null);
    assert.equal((await add('mod_omar', { text: 'The library opens in March.', kind: 'official' })).status, 400, 'who said so?');
    assert.equal((await add('mod_omar', { text: 'The library opens in March.', kind: 'official', sourceName: 'City library', sourceUrl: 'javascript:alert(1)' })).status, 400);
    const official = await add('mod_omar', { text: 'The library opens in March.', kind: 'official', sourceName: 'City library', sourceUrl: 'https://example.org/news' });
    assert.deepEqual(official.body.data.timeline.at(-1).source, { name: 'City library', url: 'https://example.org/news' });
    await until(async () => (await notices('mod_mina', 'complaintUpdate')).some((n) => /official response/.test(n.message)), 'the author hears about it');
  });
});

describe('changing and deleting', () => {
  test('words can change until somebody else responds', async () => {
    const { _id } = await raise('mod_omar', { title: 'Zebra crossing has worn away', category: 'infrastructure' });
    const edit = (who, over) => as(who, 'patch', `/${_id}`).send(draft({ title: 'Zebra crossing at the school has worn away', ...over }));
    assert.equal((await edit('dora')).status, 403);
    await as('mod_omar', 'put', `/${_id}/support`).send({ on: true });
    assert.equal((await as('mod_omar', 'get', `/${_id}`)).body.data.permissions.canEdit, true);
    assert.equal((await edit('mod_omar', { description: 'Mail me at me@example.com, it has been like this for weeks on end.' })).status, 400);
    const edited = (await edit('mod_omar')).body.data;
    assert.deepEqual([edited.title, edited.isEdited], ['Zebra crossing at the school has worn away', true]);
    await as('dora', 'put', `/${_id}/support`).send({ on: true });
    assert.equal((await edit('mod_omar')).status, 409);
    assert.equal((await as('mod_omar', 'get', `/${_id}`)).body.data.permissions.canEdit, false);
  });

  test('deleting takes everything with it, and only the author can', async () => {
    const complaint = await model('Complaint').findOne({ author: people.chen.id }).lean();
    const path = `/${complaint._id}`;
    const of = { complaint: complaint._id };
    assert.ok(await model('ComplaintMedia').countDocuments(of));
    assert.equal((await as('dora', 'delete', path)).status, 403);
    assert.equal((await as('mod_mina', 'delete', path)).status, 403);
    assert.equal((await as('chen', 'delete', path)).status, 200);
    assert.equal((await as(null, 'get', path)).status, 404);
    for (const name of ['ComplaintMedia', 'ComplaintComment', 'ComplaintUpdate', 'ComplaintStatusChange', 'ComplaintSupport', 'ComplaintFollow', 'ComplaintReport']) {
      assert.equal(await model(name).countDocuments(of), 0, name);
    }
    assert.equal(await model('Notification').countDocuments({ entity: complaint._id }), 0);
  });
});

describe('reports and moderation', () => {
  test('a report reaches the moderators once and a removal is explained', async () => {
    const { _id } = (await as(null, 'get', '?q=bus 218')).body.data.complaints[0];
    const send = (who, body) => as(who, 'post', `/${_id}/reports`).send(body);
    assert.equal((await send('dora', { reason: 'because' })).status, 400);
    assert.equal((await send('gita', { reason: 'spam' })).status, 400, 'not one’s own');
    assert.equal((await send('dora', { reason: 'misleading', details: 'The bus does stop there.' })).status, 201);
    assert.equal((await send('dora', { reason: 'spam' })).status, 200, 'the second one changes nothing');
    assert.equal((await send('farah', { reason: 'misleading' })).status, 201);
    await until(async () => (await notices('mod_mina', 'complaintReview')).filter((n) => String(n.entity) === _id).length, 'moderators are told');
    assert.equal((await notices('mod_mina', 'complaintReview')).filter((n) => String(n.entity) === _id).length, 1);
    assert.equal((await notices('mod_mina', 'complaintReview'))[0].sender, undefined, 'without naming who reported');

    assert.equal((await as('dora', 'get', '/moderation/queue')).status, 403);
    assert.equal((await as(null, 'get', '/moderation/queue')).status, 401);
    const queue = (await as('mod_mina', 'get', '/moderation/queue')).body.data;
    const item = queue.reports.find((r) => r._id === _id);
    assert.deepEqual([item.count, item.reasons, item.details], [2, { misleading: 2 }, ['The bus does stop there.']]);
    assert.ok(!JSON.stringify(queue).includes(people.dora.id));

    const act = (who, body) => as(who, 'post', `/moderation/complaints/${_id}`).send(body);
    assert.equal((await act('dora', { action: 'remove', reason: 'I do not like this one.' })).status, 403);
    assert.equal((await act('mod_mina', { action: 'remove' })).status, 400, 'a removal needs a reason');
    assert.equal((await act('mod_mina', { action: 'remove', reason: 'The bus company’s log shows every stop.' })).status, 200);

    assert.equal((await as(null, 'get', '?q=bus 218')).body.data.total, 0);
    const page = (await as(null, 'get', `/${_id}`)).body.data.complaint;
    assert.deepEqual(Object.keys(page).sort(), ['_id', 'createdAt', 'isRemoved', 'removedReason']);
    assert.match(page.removedReason, /bus company/);
    assert.equal((await as('dora', 'post', `/${_id}/comments`).send({ content: 'Hello?' })).status, 404);
    await until(async () => (await notices('gita', 'complaintModeration')).some((n) => /removed by a moderator/.test(n.message)), 'the author is told');
    assert.equal((await as('gita', 'get', '?show=mine')).body.data.complaints.find((c) => c._id === _id).isRemoved, true);
    assert.equal((await as('gita', 'delete', `/${_id}`)).status, 409);
    assert.equal((await as('mod_mina', 'get', '/moderation/queue')).body.data.reports.some((r) => r._id === _id), false);

    assert.equal((await act('mod_omar', { action: 'restore', reason: 'The log was for another route.' })).status, 200);
    assert.equal((await as(null, 'get', '?q=bus 218')).body.data.total, 1);
  });

  test('comments can be reported, kept or removed', async () => {
    const { _id } = (await as(null, 'get', '?q=bus 218')).body.data.complaints[0];
    const [bad, fine] = (await as(null, 'get', `/${_id}/comments`)).body.data.comments;
    for (const comment of [bad, fine]) assert.equal((await as('dora', 'post', `/${_id}/reports`).send({ reason: 'harassment', comment: comment._id })).status, 201);
    const before = (await as(null, 'get', `/${_id}`)).body.data.complaint.commentsCount;
    const path = `/moderation/complaints/${_id}`;
    assert.equal((await as('mod_mina', 'post', `${path}/dismiss`).send({ comment: fine._id })).status, 200);
    assert.equal((await as('dora', 'post', `${path}/comments/${bad._id}`).send({ reason: 'I would like it gone.' })).status, 403);
    assert.equal((await as('mod_mina', 'post', `${path}/comments/${bad._id}`).send({ reason: 'This is aimed at a person.' })).status, 200);

    const shown = (await as(null, 'get', `/${_id}/comments`)).body.data.comments;
    assert.deepEqual([shown[0].state, shown[0].content, shown[0].author, shown[1].state], ['removed', '', null, 'visible']);
    assert.equal((await as(null, 'get', `/${_id}`)).body.data.complaint.commentsCount, before - 1);
    assert.equal((await as('mod_mina', 'get', '/moderation/queue')).body.data.reports.length, 0);
    const records = await model('ModerationRecord').find({ complaint: _id }).sort({ _id: 1 }).lean();
    assert.deepEqual(records.map((r) => r.action), ['removeComplaint', 'restoreComplaint', 'dismissReports', 'removeComment']);
  });
});
