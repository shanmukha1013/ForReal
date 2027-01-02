const User = require('../models/User');
const Complaint = require('../models/Complaint');
const ComplaintMedia = require('../models/ComplaintMedia');
const ComplaintUpdate = require('../models/ComplaintUpdate');
const ComplaintStatusChange = require('../models/ComplaintStatusChange');
const { ComplaintSupport, ComplaintBookmark, ComplaintFollow } = require('../models/complaintMarks');
const { CATEGORIES, TRANSITIONS } = require('../config/complaintOptions');
const { escapeRegex } = require('../utils/validators');
const { readEvidence } = require('../utils/evidenceFiles');
const { findPrivateDetails } = require('../utils/privateDetails');
const { notify } = require('./notificationService');
const logger = require('../utils/logger');

/*
 * Everything a client learns about a complaint is put together here, field by
 * field. Two rules hold throughout:
 *
 *   1. The account behind an anonymous complaint is never in a response, not
 *      even for moderators. It is not looked up either. This also covers the
 *      author's own comments and updates on that complaint.
 *   2. Nothing may depend on that account in a way a reader could notice. For
 *      example, blocking somebody does not hide their anonymous complaints,
 *      because then blocking would reveal them.
 */

const DAY = 24 * 60 * 60 * 1000;

const same = (a, b) => Boolean(a && b) && String(a) === String(b);
const isReviewer = (user) => user?.role === 'Moderator' || user?.role === 'Admin';
const isAuthorOf = (complaint, user) => same(complaint?.author, user?._id);
// Who may open held evidence and removed complaints.
const isInsider = (complaint, user) => isAuthorOf(complaint, user) || isReviewer(user);

// Nobody reviews their own complaint: there, a moderator is only its author.
const partOf = (complaint, user) => {
  if (!user) return null;
  if (isAuthorOf(complaint, user)) return 'author';
  return isReviewer(user) ? 'reviewer' : null;
};
const roleName = (complaint, user) => (isAuthorOf(complaint, user) ? 'Author' : user.role);
const transitionsFor = (complaint, user) => TRANSITIONS[partOf(complaint, user)]?.[complaint.status] || [];

/* ---- Reading --------------------------------------------------------- */

const loadPeople = async (ids) => {
  const unique = [...new Set(ids.map(String))];
  if (!unique.length) return new Map();
  const people = await User.find({ _id: { $in: unique } })
    .select('username profile.avatar profile.displayName')
    .lean();
  return new Map(people.map((person) => [String(person._id), person]));
};

const loadMarks = async (viewer, ids) => {
  if (!viewer || !ids.length) return { support: new Set(), saved: new Set(), follow: new Set() };
  const mine = (Model) => Model.find({ user: viewer._id, complaint: { $in: ids } })
    .select('complaint')
    .lean()
    .then((marks) => new Set(marks.map((mark) => String(mark.complaint))));
  const [support, saved, follow] = await Promise.all([ComplaintSupport, ComplaintBookmark, ComplaintFollow].map(mine));
  return { support, saved, follow };
};

const loadFiles = (filter) => ComplaintMedia.find(filter).select('-data -owner').sort({ _id: 1 }).lean();

const shapeFile = ({ _id, kind, name, size, width, height, isSensitive, state }) => ({
  _id, kind, name, size, width, height, isSensitive, state, url: `/api/complaints/media/${_id}`,
});

// Readers see what is public and how much is still waiting for a moderator.
const shapeFiles = (files, canOpenHeld) => ({
  attachments: files.filter((file) => canOpenHeld || file.state === 'public').map(shapeFile),
  heldCount: files.filter((file) => file.state === 'pending').length,
});

const shapeComplaints = async (complaints, viewer) => {
  const ids = complaints.map((c) => c._id);
  const [people, files, marks] = await Promise.all([
    loadPeople(complaints.filter((c) => !c.isAnonymous).map((c) => c.author)),
    ids.length ? loadFiles({ complaint: { $in: ids }, entry: null }) : [],
    loadMarks(viewer, ids),
  ]);

  return complaints.map((c) => {
    const id = String(c._id);
    const canSeeAll = isInsider(c, viewer);
    if (c.removedAt && !canSeeAll) {
      return { _id: c._id, isRemoved: true, removedReason: c.removedReason, createdAt: c.createdAt };
    }
    return {
      _id: c._id,
      title: c.title,
      description: c.description,
      category: c.category,
      location: { area: c.location?.area || '', city: c.location?.city || '', state: c.location?.state || '' },
      status: c.status,
      createdAt: c.createdAt,
      lastUpdateAt: c.lastUpdateAt,
      resolvedAt: c.resolvedAt,
      isEdited: c.isEdited,
      isAnonymous: c.isAnonymous,
      author: c.isAnonymous ? null : people.get(String(c.author)) || null,
      isMine: isAuthorOf(c, viewer),
      supportCount: c.supportCount,
      commentsCount: c.commentsCount,
      isSupported: marks.support.has(id),
      isSaved: marks.saved.has(id),
      isFollowing: marks.follow.has(id),
      ...shapeFiles(files.filter((file) => same(file.complaint, c._id)), canSeeAll),
      ...(c.removedAt && { isRemoved: true, removedReason: c.removedReason }),
    };
  });
};

const shapeComplaint = async (complaint, viewer) => (await shapeComplaints([complaint], viewer))[0];

// The short form used beside the page and in suggestions.
const shapeBrief = (c) => ({
  _id: c._id,
  title: c.title,
  category: c.category,
  status: c.status,
  location: { area: c.location?.area || '', city: c.location?.city || '', state: c.location?.state || '' },
  supportCount: c.supportCount,
  createdAt: c.createdAt,
  resolvedAt: c.resolvedAt,
});

const shapeComments = async (comments, complaint, viewer) => {
  const isHidden = (comment) => complaint.isAnonymous && same(comment.author, complaint.author);
  const people = await loadPeople(comments.filter((c) => c.state === 'visible' && !isHidden(c)).map((c) => c.author));
  return comments.map((c) => {
    const isVisible = c.state === 'visible';
    return {
      _id: c._id,
      parentComment: c.parentComment,
      state: c.state,
      content: isVisible ? c.content : '',
      removedReason: c.removedReason || '',
      repliesCount: c.repliesCount,
      isEdited: isVisible && c.isEdited,
      createdAt: c.createdAt,
      isMine: same(c.author, viewer?._id),
      isByAuthor: isVisible && same(c.author, complaint.author),
      author: (isVisible && !isHidden(c) && people.get(String(c.author))) || null,
    };
  });
};

// Status changes and updates as one story, oldest first.
const loadTimeline = async (complaint, viewer) => {
  const of = { complaint: complaint._id };
  const [changes, updates, files] = await Promise.all([
    ComplaintStatusChange.find(of).sort({ _id: -1 }).limit(200).lean(),
    ComplaintUpdate.find(of).sort({ _id: -1 }).limit(200).lean(),
    loadFiles({ ...of, entry: { $ne: null } }),
  ]);
  const entries = [
    ...changes.map((c) => ({ ...c, type: 'status' })),
    ...updates.map((u) => ({ ...u, type: 'update' })),
  ].sort((a, b) => a.createdAt - b.createdAt);

  const isHidden = (entry) => complaint.isAnonymous && same(entry.by, complaint.author);
  const people = await loadPeople(entries.filter((entry) => !isHidden(entry)).map((entry) => entry.by));
  const canSeeAll = isInsider(complaint, viewer);

  return entries.map((entry) => ({
    _id: entry._id,
    type: entry.type,
    createdAt: entry.createdAt,
    role: entry.role,
    by: isHidden(entry) ? null : people.get(String(entry.by)) || null,
    ...(entry.type === 'status'
      ? { from: entry.from, to: entry.to, note: entry.note, closeReason: entry.closeReason, evidenceUrl: entry.evidenceUrl }
      : { kind: entry.kind, text: entry.text, source: entry.source?.name ? { name: entry.source.name, url: entry.source.url || null } : null }),
    ...shapeFiles(files.filter((file) => same(file.entry, entry._id)), canSeeAll),
  }));
};

/* ---- Listing --------------------------------------------------------- */

const SORTS = {
  latest: 'createdAt',
  supported: 'supportCount',
  discussed: 'commentsCount',
  updated: 'lastUpdateAt',
  resolved: 'resolvedAt',
};
const DATE_FIELDS = ['createdAt', 'lastUpdateAt', 'resolvedAt'];

// Every word has to appear somewhere: in the text, the place or the category.
const searchFilters = (q) => q.split(/\s+/).filter(Boolean).slice(0, 6).map((word) => {
  const pattern = new RegExp(escapeRegex(word), 'i');
  const categories = Object.keys(CATEGORIES).filter((id) => pattern.test(CATEGORIES[id]));
  return {
    $or: [
      { title: pattern }, { description: pattern },
      { 'location.area': pattern }, { 'location.city': pattern }, { 'location.state': pattern },
      { category: { $in: categories } },
    ],
  };
});

// "Madhapur, Hyderabad": each part names an area, a city or a state.
const placeFilters = (place) => place.split(',').map((part) => part.trim()).filter(Boolean).slice(0, 3).map((part) => {
  const pattern = new RegExp(`(?:^|[\\s-])${escapeRegex(part)}`, 'i');
  return { $or: [{ 'location.area': pattern }, { 'location.city': pattern }, { 'location.state': pattern }] };
});

const MARK_LISTS = { saved: ComplaintBookmark, following: ComplaintFollow, supported: ComplaintSupport };

const listComplaints = async ({ viewer, category, status, q, place, show, sort = 'latest', cursor, limit }) => {
  const field = SORTS[sort] || SORTS.latest;
  const all = [...searchFilters(q || ''), ...placeFilters(place || '')];
  const filter = {};
  if (show === 'mine') filter.author = viewer._id; // one's own stay listed after a removal
  else filter.removedAt = null;
  if (category) filter.category = category;
  if (status) filter.status = status;
  if (field === 'resolvedAt') all.push({ status: 'RESOLVED' });
  if (MARK_LISTS[show]) filter._id = { $in: await MARK_LISTS[show].distinct('complaint', { user: viewer._id }) };
  if (viewer?.blockedUsers?.length) all.push({ $or: [{ isAnonymous: true }, { author: { $nin: viewer.blockedUsers } }] });

  const total = cursor ? undefined : await Complaint.countDocuments(all.length ? { ...filter, $and: all } : filter);

  if (cursor) {
    const value = DATE_FIELDS.includes(field) ? new Date(cursor.value) : cursor.value;
    all.push({ $or: [{ [field]: { $lt: value } }, { [field]: value, _id: { $lt: cursor.id } }] });
  }
  const found = await Complaint.find(all.length ? { ...filter, $and: all } : filter)
    .sort({ [field]: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const page = found.slice(0, limit);
  const last = page[page.length - 1];
  return {
    complaints: await shapeComplaints(page, viewer),
    nextCursor: found.length > limit ? `${Number(last[field])}_${last._id}` : null,
    total,
  };
};

const readCursor = (value) => {
  const match = /^(\d{1,15})_([a-f0-9]{24})$/i.exec(value);
  return match ? { value: Number(match[1]), id: match[2] } : null;
};

/* ---- Overview -------------------------------------------------------- */

// All numbers on the page come from here, counted at the time of asking.
const loadOverview = async () => {
  const live = { removedAt: null };
  const now = Date.now();
  const brief = (query) => query.limit(3).lean();

  const [byStatus, thisWeek, authors, trending, mostSupported, recentlyResolved, changes, places] = await Promise.all([
    Complaint.aggregate([
      { $match: live },
      { $group: { _id: '$status', count: { $sum: 1 }, supports: { $sum: '$supportCount' }, comments: { $sum: '$commentsCount' } } },
    ]),
    Complaint.countDocuments({ ...live, createdAt: { $gte: new Date(now - 7 * DAY) } }),
    Complaint.aggregate([{ $match: live }, { $group: { _id: '$author' } }, { $count: 'people' }]),
    Complaint.aggregate([
      { $match: { ...live, createdAt: { $gte: new Date(now - 30 * DAY) } } },
      { $group: { _id: '$category', raised: { $sum: 1 }, supports: { $sum: '$supportCount' } } },
      { $sort: { raised: -1, supports: -1, _id: 1 } },
      { $limit: 5 },
      { $project: { _id: 0, category: '$_id', raised: 1, supports: 1 } },
    ]),
    brief(Complaint.find({ ...live, supportCount: { $gt: 0 }, status: { $nin: ['RESOLVED', 'CLOSED'] } }).sort({ supportCount: -1, _id: -1 })),
    brief(Complaint.find({ ...live, status: 'RESOLVED' }).sort({ resolvedAt: -1, _id: -1 })),
    ComplaintStatusChange.aggregate([
      { $sort: { _id: -1 } },
      { $limit: 30 },
      { $lookup: { from: Complaint.collection.name, localField: 'complaint', foreignField: '_id', pipeline: [{ $project: { title: 1, removedAt: 1 } }], as: 'complaint' } },
      { $unwind: '$complaint' },
      { $match: { 'complaint.removedAt': null } },
      { $project: { to: 1, createdAt: 1, 'complaint._id': 1, 'complaint.title': 1 } },
    ]),
    Complaint.aggregate([
      { $match: { ...live, 'location.city': { $gt: '' } } },
      { $group: { _id: { city: { $toLower: '$location.city' }, state: { $toLower: '$location.state' } }, city: { $first: '$location.city' }, state: { $first: '$location.state' }, count: { $sum: 1 } } },
      { $sort: { count: -1, city: 1 } },
      { $limit: 30 },
      { $project: { _id: 0, city: 1, state: 1, count: 1 } },
    ]),
  ]);

  // The latest step of each complaint, not every step of a busy one.
  const isLatest = (change, i) => changes.findIndex((other) => same(other.complaint._id, change.complaint._id)) === i;
  const count = (status) => byStatus.find((row) => row._id === status)?.count || 0;
  const sum = (key) => byStatus.reduce((total, row) => total + row[key], 0);
  return {
    stats: {
      total: sum('count'),
      open: count('OPEN'),
      underReview: count('UNDER_REVIEW'),
      actionReported: count('ACTION_REPORTED'),
      resolved: count('RESOLVED'),
      closed: count('CLOSED'),
    },
    community: { thisWeek, people: authors[0]?.people || 0, supports: sum('supports'), comments: sum('comments') },
    trending,
    mostSupported: mostSupported.map(shapeBrief),
    recentlyResolved: recentlyResolved.map(shapeBrief),
    latestChanges: changes.filter(isLatest).slice(0, 4),
    places,
  };
};

/* ---- Similar complaints ---------------------------------------------- */

const COMMON_WORDS = new Set(('the and for are was were has have had not but with from this that they them their there then than when where which who whom what why how '
  + 'our your his her its all any can could would should will been being into onto over under after before about because since until also only very more most much many '
  + 'some such same other every each been does did done you she him out off too get got now one two day days week weeks month months year years time people please').split(' '));
const stem = (word) => (word.length > 4 ? word.replace(/ies$/, 'y').replace(/s$/, '') : word);
const wordsIn = (text) => new Set((text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !COMMON_WORDS.has(w)).map(stem));
const overlap = (a, b) => {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  a.forEach((word) => { if (b.has(word)) shared += 1; });
  return shared / Math.min(a.size, b.size);
};
const samePlace = (a, b) => Boolean(a && b) && a.trim().toLowerCase() === b.trim().toLowerCase();
const otherPlace = (a, b) => Boolean(a && b) && !samePlace(a, b);

// Shared words weigh most, those in the title more so; the same area, city or
// category adds to it. `isNearby` leaves out complaints from somewhere else.
const findSimilar = async ({ title, description, category, location = {}, exclude, isNearby = false, atLeast, limit = 3 }) => {
  const titleWords = wordsIn(title || '');
  const allWords = new Set([...titleWords, ...wordsIn((description || '').slice(0, 600))]);
  if (!allWords.size) return [];
  const candidates = await Complaint.find(
    { $text: { $search: [...allWords].slice(0, 40).join(' ') }, removedAt: null, status: { $ne: 'CLOSED' }, _id: { $ne: exclude } },
    { score: { $meta: 'textScore' } },
  ).sort({ score: { $meta: 'textScore' } }).limit(40).lean();

  return candidates
    .filter((c) => !isNearby || !(otherPlace(c.location?.city, location.city) || otherPlace(c.location?.state, location.state)))
    .map((c) => {
      const theirTitle = wordsIn(c.title);
      const theirWords = new Set([...theirTitle, ...wordsIn(c.description.slice(0, 600))]);
      const score = 0.6 * overlap(titleWords, theirTitle)
        + 0.4 * overlap(allWords, theirWords)
        + (samePlace(c.location?.city, location.city) ? 0.1 : 0)
        + (samePlace(c.location?.area, location.area) ? 0.15 : 0)
        + (c.category === category ? 0.1 : 0);
      return { complaint: c, score };
    })
    .filter(({ score }) => score >= atLeast)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ complaint }) => complaint);
};

/* ---- Evidence -------------------------------------------------------- */

const documentName = (original, number, isAnonymous) => {
  const name = String(original || '').replace(/[\p{C}\\/:*?"<>|]+/gu, ' ').replace(/\.pdf$/i, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const isSafe = name && !isAnonymous && !findPrivateDetails({ name }).length;
  return `${isSafe ? name : `Document ${number}`}.pdf`;
};

// Cleans every file before the first one is stored, so that a bad file leaves
// nothing behind. File names can identify their owner and are dropped when
// the author is anonymous.
const storeEvidence = async (files, { complaint, entry = null, owner, isAnonymous = false, isSensitive = false, isTrusted = false }) => {
  if (!files?.length) return [];
  const numbers = { photo: 0, document: 0 };
  const records = files.map((file) => {
    const { kind, mime, data, width, height } = readEvidence(file.buffer);
    numbers[kind] += 1;
    const needsReview = !isTrusted && (kind === 'document' || isSensitive);
    return {
      complaint, entry, owner, kind, mime, data, width, height,
      size: data.length,
      name: kind === 'photo' ? `Photo ${numbers.photo}` : documentName(file.originalname, numbers.document, isAnonymous),
      isSensitive: kind === 'photo' && isSensitive,
      state: needsReview ? 'pending' : 'public',
    };
  });
  return ComplaintMedia.insertMany(records);
};

/* ---- Notifications --------------------------------------------------- */

const send = async (notices) => {
  for (let i = 0; i < notices.length; i += 50) {
    await Promise.all(notices.slice(i, i + 50).map(notify));
  }
};
const quietly = (promise) => promise.catch((error) => logger.warn(`Complaint notifications failed: ${error.message}`));

const about = (complaint, type) => ({ type, entity: complaint._id, entityModel: 'Complaint' });

// Tells the author and everyone following. The sentence is about the complaint
// and never names who acted: that may be an anonymous author.
const announce = (complaint, actor, type, { toAuthor, toFollowers }) => quietly((async () => {
  const common = { ...about(complaint, type), sender: actor, isSenderHidden: true };
  const followers = await ComplaintFollow.find({ complaint: complaint._id, user: { $nin: [actor, complaint.author] } }).select('user').lean();
  await send([
    ...(same(actor, complaint.author) ? [] : [{ ...common, recipient: complaint.author, message: toAuthor }]),
    ...followers.map(({ user }) => ({ ...common, recipient: user, message: toFollowers })),
  ]);
})());

const tellAuthor = (complaint, actor, message, recipient = complaint.author) => quietly(
  send([{ ...about(complaint, 'complaintModeration'), sender: actor, isSenderHidden: true, recipient, message }])
);

const tellReviewers = (complaint, actor, message) => quietly((async () => {
  const reviewers = await User.find({ role: { $in: ['Moderator', 'Admin'] }, status: 'Active', _id: { $nin: [actor, complaint.author] } }).select('_id').lean();
  await send(reviewers.map(({ _id }) => ({ ...about(complaint, 'complaintReview'), sender: actor, isSenderHidden: true, recipient: _id, message })));
})());

// A comment or reply names its writer, unless that is the anonymous author.
const tellCommenters = (complaint, writer, parent) => quietly((async () => {
  const isHidden = complaint.isAnonymous && isAuthorOf(complaint, writer);
  const recipients = [{ id: complaint.author, type: 'complaintComment', text: `commented on your complaint “${complaint.title}”` }];
  if (parent) recipients.push({ id: parent.author, type: 'complaintReply', text: `replied to your comment on “${complaint.title}”` });
  // One message per person: for the author, a reply to them matters more.
  const notices = recipients
    .filter(({ id, type }) => !(type === 'complaintComment' && same(id, parent?.author)))
    .filter(({ id }) => !same(id, writer._id));
  const blockers = isHidden ? [] : await User.find({ _id: { $in: notices.map(({ id }) => id) }, blockedUsers: writer._id }).select('_id').lean();
  await send(notices.filter(({ id }) => !blockers.some((b) => same(b._id, id))).map(({ id, type, text }) => ({
    ...about(complaint, type), sender: writer._id, isSenderHidden: isHidden, recipient: id, message: isHidden ? `The author ${text}` : text,
  })));
})());

module.exports = {
  same,
  isReviewer,
  isAuthorOf,
  isInsider,
  partOf,
  roleName,
  transitionsFor,
  loadPeople,
  loadFiles,
  shapeFile,
  shapeComplaints,
  shapeComplaint,
  shapeBrief,
  shapeComments,
  loadTimeline,
  listComplaints,
  readCursor,
  SORTS,
  loadOverview,
  findSimilar,
  storeEvidence,
  announce,
  tellAuthor,
  tellReviewers,
  tellCommenters,
};
