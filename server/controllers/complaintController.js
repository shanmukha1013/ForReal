const mongoose = require('mongoose');
const Complaint = require('../models/Complaint');
const ComplaintMedia = require('../models/ComplaintMedia');
const ComplaintComment = require('../models/ComplaintComment');
const ComplaintUpdate = require('../models/ComplaintUpdate');
const ComplaintStatusChange = require('../models/ComplaintStatusChange');
const ComplaintReport = require('../models/ComplaintReport');
const Notification = require('../models/Notification');
const { ComplaintSupport, ComplaintBookmark, ComplaintFollow } = require('../models/complaintMarks');
const { CATEGORIES, STATUSES, REPORT_REASONS, CLOSE_REASONS } = require('../config/complaintOptions');
const { successResponse } = require('../utils/apiResponse');
const { httpError, isObjectId, asString, asTrimmed, clampInt, escapeRegex } = require('../utils/validators');
const service = require('../services/complaintService');
const {
  isOn, oneLine, readDraft, readDraftOrThrow, findProblems, readNote, readLink, readComment, findComplaint, findComment,
} = require('../services/complaintInput');

const { same, isAuthorOf, partOf } = service;
const DAY = 24 * 60 * 60 * 1000;

// Once others stand behind a complaint, its words can no longer change.
const isUntouched = async (complaint) => {
  const others = { $ne: complaint.author };
  const [support, comment] = await Promise.all([
    ComplaintSupport.exists({ complaint: complaint._id, user: others }),
    ComplaintComment.exists({ complaint: complaint._id, author: others }),
  ]);
  return !support && !comment;
};

/* ---- Complaints ------------------------------------------------------- */

// @desc    The complaint feed, with filters, search and sorting
// @route   GET /api/complaints
// @access  Public (mine, saved, following and supported need sign-in)
const listComplaints = async (req, res, next) => {
  try {
    const { query } = req;
    const show = asString(query.show);
    if (show && !['mine', 'saved', 'following', 'supported'].includes(show)) throw httpError(400, 'Unknown list.');
    if (show && !req.user) throw httpError(401, 'Sign in to see your complaints.');
    const category = asString(query.category);
    if (category && !Object.hasOwn(CATEGORIES, category)) throw httpError(400, 'Unknown category.');
    const status = asString(query.status);
    if (status && !STATUSES.includes(status)) throw httpError(400, 'Unknown status.');
    const sort = asString(query.sort);
    if (sort && !Object.hasOwn(service.SORTS, sort)) throw httpError(400, 'Unknown order.');

    const data = await service.listComplaints({
      viewer: req.user,
      show,
      category,
      status,
      sort: sort || undefined,
      q: asTrimmed(query.q).slice(0, 80),
      place: asTrimmed(query.place).slice(0, 120),
      cursor: service.readCursor(asString(query.cursor)),
      limit: clampInt(query.limit, { fallback: 10, max: 30 }),
    });
    return successResponse(res, 200, 'Complaints fetched', data);
  } catch (error) {
    return next(error);
  }
};

// @desc    Live counts and short lists for the side of the page
// @route   GET /api/complaints/overview
// @access  Public
const getOverview = async (req, res, next) => {
  try {
    return successResponse(res, 200, 'Overview fetched', await service.loadOverview());
  } catch (error) {
    return next(error);
  }
};

// @desc    Look over a draft: what to fix, and what is already there
// @route   POST /api/complaints/check
// @access  Private
const checkDraft = async (req, res, next) => {
  try {
    const draft = readDraft(req.body);
    const similar = await service.findSimilar({ ...draft, isNearby: true, atLeast: 0.45 });
    return successResponse(res, 200, 'Draft checked', {
      problems: findProblems(draft),
      similar: await service.shapeComplaints(similar, req.user),
    });
  } catch (error) {
    return next(error);
  }
};

// @desc    Raise a complaint
// @route   POST /api/complaints
// @access  Private
const createComplaint = async (req, res, next) => {
  try {
    const author = req.user._id;
    const draft = readDraftOrThrow(req.body);
    const clientId = asTrimmed(req.body.clientId).slice(0, 64) || undefined;
    const respond = async (status, complaint) => successResponse(res, status, 'Complaint published', await service.shapeComplaint(complaint, req.user));

    // The same form sent twice, for example after a lost connection.
    const findSent = () => clientId && Complaint.findOne({ author, clientId }).lean();
    const sent = await findSent();
    if (sent) return await respond(200, sent);

    const repeated = await Complaint.exists({
      author,
      title: new RegExp(`^${escapeRegex(draft.title)}$`, 'i'),
      createdAt: { $gte: new Date(Date.now() - 7 * DAY) },
      status: { $ne: 'CLOSED' },
      removedAt: null,
    });
    if (repeated) throw httpError(409, 'You already raised a complaint with this title. Add an update to it instead.');

    const _id = new mongoose.Types.ObjectId();
    const isAnonymous = isOn(req.body.isAnonymous);
    const files = await service.storeEvidence(req.files, { complaint: _id, owner: author, isAnonymous, isSensitive: isOn(req.body.isSensitive) });
    let complaint;
    try {
      complaint = (await Complaint.create({ _id, author, isAnonymous, clientId, ...draft })).toObject();
    } catch (error) {
      await ComplaintMedia.deleteMany({ complaint: _id });
      const first = error.code === 11000 && await findSent();
      if (first) return await respond(200, first);
      throw error;
    }

    if (files.some((file) => file.state === 'pending')) {
      service.tellReviewers(complaint, author, `Evidence is waiting for review on “${complaint.title}”.`);
    }
    return await respond(201, complaint);
  } catch (error) {
    return next(error);
  }
};

// @desc    One complaint with its history and related ones
// @route   GET /api/complaints/:id
// @access  Public
const getComplaint = async (req, res, next) => {
  try {
    const complaint = await findComplaint(req.params.id, { withRemoved: true });
    const shaped = await service.shapeComplaint(complaint, req.user);
    const part = partOf(complaint, req.user);
    if (complaint.removedAt && !part) {
      return successResponse(res, 200, 'This complaint was removed', { complaint: shaped, timeline: [], related: [], permissions: {} });
    }

    const isMine = part === 'author';
    const isLive = !complaint.removedAt;
    const [timeline, related, canEdit] = await Promise.all([
      service.loadTimeline(complaint, req.user),
      service.findSimilar({ ...complaint, exclude: complaint._id, atLeast: 0.25 }),
      isMine && isLive && complaint.status === 'OPEN' ? isUntouched(complaint) : false,
    ]);
    return successResponse(res, 200, 'Complaint fetched', {
      complaint: shaped,
      timeline,
      related: related.map(service.shapeBrief),
      permissions: {
        canEdit,
        canDelete: isMine && isLive,
        canUpdate: Boolean(part) && isLive && complaint.status !== 'CLOSED',
        canModerate: part === 'reviewer',
        canViewIdentity: part === 'reviewer' && req.user.role === 'Admin' && complaint.isAnonymous,
        transitions: isLive ? service.transitionsFor(complaint, req.user) : [],
      },
    });
  } catch (error) {
    return next(error);
  }
};

// @desc    Correct a complaint nobody has responded to yet
// @route   PATCH /api/complaints/:id
// @access  Private (author)
const editComplaint = async (req, res, next) => {
  try {
    const complaint = await findComplaint(req.params.id);
    if (!isAuthorOf(complaint, req.user)) throw httpError(403, 'Only the author can edit a complaint.');
    const draft = readDraftOrThrow(req.body);
    if (complaint.status !== 'OPEN' || !(await isUntouched(complaint))) {
      throw httpError(409, 'People have responded to this already, so its text can’t change. Add an update instead.');
    }
    const edited = await Complaint.findOneAndUpdate(
      { _id: complaint._id, status: 'OPEN' },
      { $set: { ...draft, isEdited: true } },
      { returnDocument: 'after', runValidators: true }
    ).lean();
    if (!edited) throw httpError(409, 'The status of this complaint just changed. Reload it and try again.');
    return successResponse(res, 200, 'Complaint saved', await service.shapeComplaint(edited, req.user));
  } catch (error) {
    return next(error);
  }
};

// @desc    Delete one's own complaint and everything attached to it
// @route   DELETE /api/complaints/:id
// @access  Private (author)
const deleteComplaint = async (req, res, next) => {
  try {
    const complaint = await findComplaint(req.params.id, { withRemoved: true });
    if (!isAuthorOf(complaint, req.user)) throw httpError(403, 'Only the author can delete a complaint.');
    if (complaint.removedAt) throw httpError(409, 'A moderator removed this complaint, so it stays on record.');
    await Complaint.deleteOne({ _id: complaint._id });
    const of = { complaint: complaint._id };
    await Promise.all([
      ...[ComplaintMedia, ComplaintComment, ComplaintUpdate, ComplaintStatusChange, ComplaintReport, ComplaintSupport, ComplaintBookmark, ComplaintFollow]
        .map((Model) => Model.deleteMany(of)),
      Notification.deleteMany({ entityModel: 'Complaint', entity: complaint._id }),
    ]);
    return successResponse(res, 200, 'Complaint deleted', { _id: complaint._id });
  } catch (error) {
    return next(error);
  }
};

/* ---- Support, bookmark, follow ---------------------------------------- */

// The request says which state it wants rather than "switch", so a double
// click or a retry cannot end up on the wrong side.
const setMark = (Model, flag, counter) => async (req, res, next) => {
  try {
    const { on } = req.body || {};
    if (typeof on !== 'boolean') throw httpError(400, 'Say whether it should be on or off.');
    const complaint = await findComplaint(req.params.id);
    if (on && flag === 'isSupported' && complaint.status === 'CLOSED') throw httpError(409, 'This complaint is closed and no longer takes support.');

    const mark = { user: req.user._id, complaint: complaint._id };
    let change = 0;
    if (on) {
      try {
        await Model.create(mark);
        change = 1;
      } catch (error) {
        if (error.code !== 11000) throw error; // already on
      }
    } else {
      change = -(await Model.deleteOne(mark)).deletedCount;
    }

    const data = { [flag]: on };
    if (counter) {
      const counted = change
        ? await Complaint.findByIdAndUpdate(complaint._id, { $inc: { [counter]: change } }, { returnDocument: 'after', timestamps: false }).select(counter).lean()
        : complaint;
      data[counter] = Math.max(0, counted?.[counter] || 0);
    }
    return successResponse(res, 200, 'Saved', data);
  } catch (error) {
    return next(error);
  }
};

// @route   PUT /api/complaints/:id/support    { on }
const setSupport = setMark(ComplaintSupport, 'isSupported', 'supportCount');
// @route   PUT /api/complaints/:id/bookmark   { on }
const setBookmark = setMark(ComplaintBookmark, 'isSaved');
// @route   PUT /api/complaints/:id/follow     { on }
const setFollow = setMark(ComplaintFollow, 'isFollowing');

/* ---- Comments --------------------------------------------------------- */

// @desc    Comments, newest first; replies to one of them, oldest first
// @route   GET /api/complaints/:id/comments?parent=&cursor=
// @access  Public
const getComments = async (req, res, next) => {
  try {
    const complaint = await findComplaint(req.params.id);
    const parent = isObjectId(req.query.parent) ? req.query.parent : null;
    const cursor = isObjectId(req.query.cursor) ? req.query.cursor : null;
    const limit = clampInt(req.query.limit, { fallback: 20, max: 50 });

    const filter = { complaint: complaint._id, parentComment: parent };
    if (cursor) filter._id = parent ? { $gt: cursor } : { $lt: cursor };
    const blocked = (req.user?.blockedUsers || []).filter((id) => !(complaint.isAnonymous && same(id, complaint.author)));
    if (blocked.length) filter.author = { $nin: blocked };

    const found = await ComplaintComment.find(filter).sort({ _id: parent ? 1 : -1 }).limit(limit + 1).lean();
    const page = found.slice(0, limit);
    return successResponse(res, 200, 'Comments fetched', {
      comments: await service.shapeComments(page, complaint, req.user),
      nextCursor: found.length > limit ? page[page.length - 1]._id : null,
    });
  } catch (error) {
    return next(error);
  }
};

// @desc    Comment, or reply to a comment
// @route   POST /api/complaints/:id/comments   { content, parentComment }
// @access  Private
const addComment = async (req, res, next) => {
  try {
    const content = readComment(req.body?.content);
    const complaint = await findComplaint(req.params.id);
    const answered = req.body.parentComment ? await findComment(complaint, req.body.parentComment) : null;
    const thread = answered && (answered.parentComment || answered._id);

    const comment = await ComplaintComment.create({ complaint: complaint._id, author: req.user._id, content, parentComment: thread });
    await Promise.all([
      Complaint.updateOne({ _id: complaint._id }, { $inc: { commentsCount: 1 } }, { timestamps: false }),
      thread && ComplaintComment.updateOne({ _id: thread }, { $inc: { repliesCount: 1 } }, { timestamps: false }),
    ]);
    service.tellCommenters(complaint, req.user, answered);

    const [shaped] = await service.shapeComments([comment.toObject()], complaint, req.user);
    return successResponse(res, 201, 'Comment added', shaped);
  } catch (error) {
    return next(error);
  }
};

// @desc    Edit one's own comment
// @route   PATCH /api/complaints/:id/comments/:commentId   { content }
// @access  Private (writer)
const editComment = async (req, res, next) => {
  try {
    const content = readComment(req.body?.content);
    const complaint = await findComplaint(req.params.id);
    const comment = await findComment(complaint, req.params.commentId);
    if (!same(comment.author, req.user._id)) throw httpError(403, 'You can only edit your own comments.');
    const edited = await ComplaintComment.findByIdAndUpdate(comment._id, { $set: { content, isEdited: true } }, { returnDocument: 'after' }).lean();
    const [shaped] = await service.shapeComments([edited], complaint, req.user);
    return successResponse(res, 200, 'Comment saved', shaped);
  } catch (error) {
    return next(error);
  }
};

// @desc    Delete one's own comment. Replies by other people stay.
// @route   DELETE /api/complaints/:id/comments/:commentId
// @access  Private (writer)
const deleteComment = async (req, res, next) => {
  try {
    const complaint = await findComplaint(req.params.id);
    const comment = await findComment(complaint, req.params.commentId);
    if (!same(comment.author, req.user._id)) throw httpError(403, 'You can only delete your own comments.');

    const keepsPlace = comment.repliesCount > 0;
    if (keepsPlace) {
      await ComplaintComment.updateOne({ _id: comment._id }, { $set: { state: 'deleted', content: '' } });
    } else {
      await ComplaintComment.deleteOne({ _id: comment._id });
      if (comment.parentComment) {
        await ComplaintComment.updateOne({ _id: comment.parentComment, repliesCount: { $gt: 0 } }, { $inc: { repliesCount: -1 } }, { timestamps: false });
        // A place kept for its replies goes with the last of them.
        await ComplaintComment.deleteOne({ _id: comment.parentComment, state: 'deleted', repliesCount: 0 });
      }
    }
    await Complaint.updateOne({ _id: complaint._id, commentsCount: { $gt: 0 } }, { $inc: { commentsCount: -1 } }, { timestamps: false });
    return successResponse(res, 200, 'Comment deleted', { _id: comment._id, keepsPlace });
  } catch (error) {
    return next(error);
  }
};

/* ---- Updates and status ------------------------------------------------ */

// @desc    Add news. The author's word, a moderator's finding and an office's
//          answer are kept apart.
// @route   POST /api/complaints/:id/updates   { text, kind, sourceName, sourceUrl } + evidence
// @access  Private (author, moderators)
const addUpdate = async (req, res, next) => {
  try {
    const { user, body = {} } = req;
    const complaint = await findComplaint(req.params.id);
    const part = partOf(complaint, user);
    if (!part) throw httpError(403, 'Only the author and moderators can add updates.');
    if (complaint.status === 'CLOSED') throw httpError(409, 'This complaint is closed.');

    const text = readNote(body.text, 'The update');
    const kind = part === 'author' ? 'author' : asString(body.kind);
    if (part === 'reviewer' && !['verified', 'official'].includes(kind)) throw httpError(400, 'Say whether this is verified information or an official response.');
    const source = part === 'reviewer' ? { name: oneLine(body.sourceName).slice(0, 120), url: readLink(body.sourceUrl) } : {};
    if (kind === 'official' && !source.name) throw httpError(400, 'Name the office or person who responded.');

    const _id = new mongoose.Types.ObjectId();
    await service.storeEvidence(req.files, {
      complaint: complaint._id, entry: _id, owner: user._id, isAnonymous: complaint.isAnonymous, isSensitive: isOn(body.isSensitive), isTrusted: part === 'reviewer',
    });
    await ComplaintUpdate.create({ _id, complaint: complaint._id, by: user._id, role: service.roleName(complaint, user), kind, text, source });
    await Complaint.updateOne({ _id: complaint._id }, { $set: { lastUpdateAt: new Date() } }, { timestamps: false });

    const news = { author: 'The author posted an update on', verified: 'A moderator added verified information to', official: 'There is an official response to' }[kind];
    service.announce(complaint, user._id, 'complaintUpdate', { toAuthor: `${news} your complaint “${complaint.title}”.`, toFollowers: `${news} “${complaint.title}”.` });
    return successResponse(res, 201, 'Update added', { timeline: await service.loadTimeline(complaint, user) });
  } catch (error) {
    return next(error);
  }
};

const STATUS_NEWS = {
  OPEN: 'is open again',
  UNDER_REVIEW: 'is now under review',
  ACTION_REPORTED: 'has a report that action was taken',
  RESOLVED: 'was resolved',
  CLOSED: 'was closed',
};

// @desc    Move a complaint to another status, with an explanation on record
// @route   POST /api/complaints/:id/status   { status, note, closeReason, evidenceUrl } + evidence
// @access  Private (moderators; the author within limits)
const changeStatus = async (req, res, next) => {
  try {
    const { user, body = {} } = req;
    const complaint = await findComplaint(req.params.id);
    const part = partOf(complaint, user);
    if (!part) throw httpError(403, 'Only moderators can change the status of a complaint.');
    const to = asString(body.status);
    if (!STATUSES.includes(to)) throw httpError(400, 'Unknown status.');
    if (!service.transitionsFor(complaint, user).includes(to)) {
      throw httpError(403, part === 'author' ? 'Only a moderator can set this status.' : 'This complaint can’t move to that status.');
    }

    const note = readNote(body.note, 'The explanation');
    const evidenceUrl = readLink(body.evidenceUrl);
    let closeReason = null;
    if (to === 'CLOSED') {
      closeReason = part === 'author' ? 'withdrawn' : asString(body.closeReason);
      if (!CLOSE_REASONS.includes(closeReason) || (part === 'reviewer' && closeReason === 'withdrawn')) throw httpError(400, 'Say why the complaint is being closed.');
    }

    // The record is written first: no status ever changes without one.
    const _id = new mongoose.Types.ObjectId();
    await service.storeEvidence(req.files, {
      complaint: complaint._id, entry: _id, owner: user._id, isAnonymous: complaint.isAnonymous, isSensitive: isOn(body.isSensitive), isTrusted: part === 'reviewer',
    });
    await ComplaintStatusChange.create({ _id, complaint: complaint._id, from: complaint.status, to, by: user._id, role: service.roleName(complaint, user), note, closeReason, evidenceUrl });
    const now = new Date();
    const moved = await Complaint.findOneAndUpdate(
      { _id: complaint._id, status: complaint.status, removedAt: null },
      { $set: { status: to, lastUpdateAt: now, resolvedAt: to === 'RESOLVED' ? now : null } },
      { returnDocument: 'after' }
    ).lean();
    if (!moved) {
      await Promise.all([ComplaintStatusChange.deleteOne({ _id }), ComplaintMedia.deleteMany({ entry: _id })]);
      throw httpError(409, 'Somebody else just changed this complaint. Reload it and try again.');
    }

    service.announce(moved, user._id, 'complaintStatus', {
      toAuthor: `Your complaint “${moved.title}” ${STATUS_NEWS[to]}.`,
      toFollowers: `“${moved.title}” ${STATUS_NEWS[to]}.`,
    });
    const [shaped, timeline] = await Promise.all([service.shapeComplaint(moved, user), service.loadTimeline(moved, user)]);
    return successResponse(res, 200, 'Status changed', { complaint: shaped, timeline, transitions: service.transitionsFor(moved, user) });
  } catch (error) {
    return next(error);
  }
};

/* ---- Reports and files ------------------------------------------------- */

// @desc    Report a complaint or one of its comments to the moderators
// @route   POST /api/complaints/:id/reports   { reason, details, comment }
// @access  Private
const report = async (req, res, next) => {
  try {
    const { body = {} } = req;
    const reason = asString(body.reason);
    if (!REPORT_REASONS.includes(reason)) throw httpError(400, 'Choose a reason.');
    const details = asTrimmed(body.details).slice(0, 500);
    const complaint = await findComplaint(req.params.id);
    const comment = body.comment ? await findComment(complaint, body.comment) : null;
    if (same((comment || complaint).author, req.user._id)) throw httpError(400, 'You wrote this yourself. You can edit or delete it instead.');

    const item = { complaint: complaint._id, comment: comment?._id || null };
    try {
      await ComplaintReport.create({ ...item, reporter: req.user._id, reason, details });
    } catch (error) {
      if (error.code === 11000) return successResponse(res, 200, 'You have already reported this. A moderator will look at it.');
      throw error;
    }
    // One message per item, however many people report it.
    if (await ComplaintReport.countDocuments({ ...item, state: 'open' }) === 1) {
      service.tellReviewers(complaint, req.user._id, `${comment ? 'A comment on ' : ''}“${complaint.title}” was reported.`);
    }
    return successResponse(res, 201, 'Thank you. A moderator will look at it.');
  } catch (error) {
    return next(error);
  }
};

// @desc    Open a piece of evidence
// @route   GET /api/complaints/media/:mediaId
// @access  Public; held files and those of removed complaints: author, moderators
const getMedia = async (req, res, next) => {
  try {
    const { mediaId } = req.params;
    const file = isObjectId(mediaId) && await ComplaintMedia.findById(mediaId).lean();
    const complaint = file && await Complaint.findById(file.complaint).select('author removedAt').lean();
    const isPublic = complaint && file.state === 'public' && !complaint.removedAt;
    if (!complaint || (!isPublic && !service.isInsider(complaint, req.user))) throw httpError(404, 'That file is no longer here.');

    res.set({
      'Content-Type': file.mime,
      'Content-Disposition': `${file.kind === 'document' ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      // Short enough for a removal to take effect soon.
      'Cache-Control': isPublic ? 'public, max-age=3600' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.send(Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data.buffer));
  } catch (error) {
    return next(error);
  }
};

// @desc    Take back a file after publishing
// @route   DELETE /api/complaints/media/:mediaId
// @access  Private (author)
const deleteMedia = async (req, res, next) => {
  try {
    const { mediaId } = req.params;
    const file = isObjectId(mediaId) && await ComplaintMedia.findOne({ _id: mediaId, owner: req.user._id }).select('complaint').lean();
    if (!file) throw httpError(404, 'That file is no longer here.');
    await findComplaint(String(file.complaint));
    await ComplaintMedia.deleteOne({ _id: file._id });
    return successResponse(res, 200, 'File removed', { _id: file._id });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  listComplaints,
  getOverview,
  checkDraft,
  createComplaint,
  getComplaint,
  editComplaint,
  deleteComplaint,
  setSupport,
  setBookmark,
  setFollow,
  getComments,
  addComment,
  editComment,
  deleteComment,
  addUpdate,
  changeStatus,
  report,
  getMedia,
  deleteMedia,
};
