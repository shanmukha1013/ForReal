const Complaint = require('../models/Complaint');
const ComplaintMedia = require('../models/ComplaintMedia');
const ComplaintComment = require('../models/ComplaintComment');
const ComplaintReport = require('../models/ComplaintReport');
const ModerationRecord = require('../models/ModerationRecord');
const { successResponse } = require('../utils/apiResponse');
const { httpError, isObjectId, asString } = require('../utils/validators');
const service = require('../services/complaintService');
const { readNote, findComplaint, findComment } = require('../services/complaintInput');

// Moderators act on reports and check evidence. Every step is recorded, the
// person concerned is told why, and removed text stays in the database, so a
// wrong decision can be undone.

const requireReviewer = (req, res, next) => (service.isReviewer(req.user) ? next() : next(httpError(403, 'Only moderators can do this.')));
const requireAdmin = (req, res, next) => (req.user.role === 'Admin' ? next() : next(httpError(403, 'Only admins can do this.')));

const refuseOwn = (item, user) => {
  if (service.isAuthorOf(item, user)) throw httpError(403, 'This is your own, so another moderator has to handle it.');
};

const closeReports = (item, user, state) => ComplaintReport.updateMany(
  { ...item, state: 'open' },
  { $set: { state, handledBy: user._id, handledAt: new Date() } }
);

// @desc    What is waiting for a moderator
// @route   GET /api/complaints/moderation/queue
// @access  Moderators
const getQueue = async (req, res, next) => {
  try {
    const [reports, files] = await Promise.all([
      ComplaintReport.find({ state: 'open' }).sort({ _id: 1 }).limit(300).lean(),
      service.loadFiles({ state: 'pending' }).limit(60),
    ]);
    // A moderator's own complaints are for somebody else, and seeing them
    // missing here is no secret to their author.
    const complaints = await Complaint.find({ _id: { $in: [...reports, ...files].map((item) => item.complaint) }, author: { $ne: req.user._id } }).lean();
    const byId = new Map(complaints.map((c) => [String(c._id), c]));
    const comments = await ComplaintComment.find({ _id: { $in: reports.map((r) => r.comment).filter(Boolean) }, state: 'visible' }).lean();

    const items = new Map();
    reports.forEach((report) => {
      const complaint = byId.get(String(report.complaint));
      const comment = report.comment && comments.find((c) => service.same(c._id, report.comment));
      if (!complaint || (report.comment && !comment)) return;
      const key = String(report.comment || report.complaint);
      const item = items.get(key) || { _id: key, complaint, comment, count: 0, reasons: {}, details: [], firstAt: report.createdAt };
      item.count += 1;
      item.reasons[report.reason] = (item.reasons[report.reason] || 0) + 1;
      if (report.details) item.details.push(report.details);
      items.set(key, item);
    });

    return successResponse(res, 200, 'Queue fetched', {
      reports: await Promise.all([...items.values()].map(async (item) => ({
        ...item,
        complaint: { ...service.shapeBrief(item.complaint), isRemoved: Boolean(item.complaint.removedAt) },
        comment: item.comment ? (await service.shapeComments([item.comment], item.complaint, req.user))[0] : null,
      }))),
      files: files.filter((file) => byId.has(String(file.complaint))).map((file) => ({
        ...service.shapeFile(file),
        createdAt: file.createdAt,
        complaint: service.shapeBrief(byId.get(String(file.complaint))),
      })),
    });
  } catch (error) {
    return next(error);
  }
};

// @desc    Remove a complaint from public view, or bring it back
// @route   POST /api/complaints/moderation/complaints/:id   { action, reason }
// @access  Moderators
const moderateComplaint = async (req, res, next) => {
  try {
    const complaint = await findComplaint(req.params.id, { withRemoved: true });
    refuseOwn(complaint, req.user);
    const action = asString(req.body?.action);
    if (!['remove', 'restore'].includes(action)) throw httpError(400, 'Unknown action.');
    const reason = readNote(req.body.reason, 'The reason');
    const isRemoving = action === 'remove';

    const changed = await Complaint.findOneAndUpdate(
      { _id: complaint._id, removedAt: isRemoving ? null : { $ne: null } },
      { $set: isRemoving ? { removedAt: new Date(), removedReason: reason } : { removedAt: null, removedReason: '' } },
      { returnDocument: 'after' }
    ).lean();
    if (!changed) throw httpError(409, isRemoving ? 'This complaint was removed already.' : 'This complaint is visible already.');

    await Promise.all([
      ModerationRecord.create({ moderator: req.user._id, action: isRemoving ? 'removeComplaint' : 'restoreComplaint', complaint: complaint._id, reason }),
      closeReports({ complaint: complaint._id, comment: null }, req.user, isRemoving ? 'actioned' : 'dismissed'),
    ]);
    service.tellAuthor(complaint, req.user._id, isRemoving
      ? `Your complaint “${complaint.title}” was removed by a moderator: ${reason}`
      : `Your complaint “${complaint.title}” is visible again: ${reason}`);
    return successResponse(res, 200, isRemoving ? 'Complaint removed' : 'Complaint restored', await service.shapeComplaint(changed, req.user));
  } catch (error) {
    return next(error);
  }
};

// @desc    Remove a comment from public view
// @route   POST /api/complaints/moderation/complaints/:id/comments/:commentId   { reason }
// @access  Moderators
const removeComment = async (req, res, next) => {
  try {
    const complaint = await findComplaint(req.params.id, { withRemoved: true });
    const comment = await findComment(complaint, req.params.commentId);
    refuseOwn(comment, req.user);
    const reason = readNote(req.body?.reason, 'The reason');

    const changed = await ComplaintComment.findOneAndUpdate(
      { _id: comment._id, state: 'visible' },
      { $set: { state: 'removed', removedReason: reason } },
      { returnDocument: 'after' }
    ).lean();
    if (!changed) throw httpError(409, 'This comment was removed already.');
    await Promise.all([
      Complaint.updateOne({ _id: complaint._id, commentsCount: { $gt: 0 } }, { $inc: { commentsCount: -1 } }, { timestamps: false }),
      ModerationRecord.create({ moderator: req.user._id, action: 'removeComment', complaint: complaint._id, target: comment._id, reason }),
      closeReports({ complaint: complaint._id, comment: comment._id }, req.user, 'actioned'),
    ]);
    service.tellAuthor(complaint, req.user._id, `Your comment on “${complaint.title}” was removed by a moderator: ${reason}`, comment.author);
    const [shaped] = await service.shapeComments([changed], complaint, req.user);
    return successResponse(res, 200, 'Comment removed', shaped);
  } catch (error) {
    return next(error);
  }
};

// @desc    Make held evidence public, or keep a file out of public view
// @route   POST /api/complaints/moderation/media/:mediaId   { action, reason }
// @access  Moderators
const reviewMedia = async (req, res, next) => {
  try {
    const file = isObjectId(req.params.mediaId) && await ComplaintMedia.findById(req.params.mediaId).select('complaint state').lean();
    if (!file) throw httpError(404, 'That file is no longer here.');
    const complaint = await findComplaint(file.complaint, { withRemoved: true });
    refuseOwn(complaint, req.user);
    const action = asString(req.body?.action);
    if (!['approve', 'reject'].includes(action)) throw httpError(400, 'Unknown action.');
    const isApproving = action === 'approve';
    const reason = isApproving ? '' : readNote(req.body.reason, 'The reason');

    const changed = await ComplaintMedia.findOneAndUpdate(
      { _id: file._id, state: file.state },
      { $set: { state: isApproving ? 'public' : 'rejected' } },
      { returnDocument: 'after', projection: '-data -owner' }
    ).lean();
    if (!changed) throw httpError(409, 'Somebody else just reviewed this file.');
    await ModerationRecord.create({ moderator: req.user._id, action: isApproving ? 'approveMedia' : 'rejectMedia', complaint: complaint._id, target: file._id, reason });
    service.tellAuthor(complaint, req.user._id, isApproving
      ? `A file on your complaint “${complaint.title}” was reviewed and is public now.`
      : `A file on your complaint “${complaint.title}” will not be shown: ${reason}`);
    return successResponse(res, 200, isApproving ? 'File approved' : 'File hidden', service.shapeFile(changed));
  } catch (error) {
    return next(error);
  }
};

// @desc    Close the reports about a complaint or comment without removing it
// @route   POST /api/complaints/moderation/complaints/:id/dismiss   { comment }
// @access  Moderators
const dismissReports = async (req, res, next) => {
  try {
    const complaint = await findComplaint(req.params.id, { withRemoved: true });
    const comment = req.body?.comment ? await findComment(complaint, req.body.comment) : null;
    refuseOwn(comment || complaint, req.user);
    await Promise.all([
      closeReports({ complaint: complaint._id, comment: comment?._id || null }, req.user, 'dismissed'),
      ModerationRecord.create({ moderator: req.user._id, action: 'dismissReports', complaint: complaint._id, target: comment?._id || null }),
    ]);
    return successResponse(res, 200, 'Reports dismissed');
  } catch (error) {
    return next(error);
  }
};

// @desc    Look up who raised an anonymous complaint. The reason is recorded
//          before the name is given out.
// @route   POST /api/complaints/moderation/complaints/:id/identity   { reason }
// @access  Admins
const viewIdentity = async (req, res, next) => {
  try {
    const complaint = await findComplaint(req.params.id, { withRemoved: true });
    const reason = readNote(req.body?.reason, 'The reason');
    await ModerationRecord.create({ moderator: req.user._id, action: 'viewIdentity', complaint: complaint._id, reason });
    const people = await service.loadPeople([complaint.author]);
    res.set('Cache-Control', 'no-store');
    return successResponse(res, 200, 'Recorded', { author: people.get(String(complaint.author)) || null });
  } catch (error) {
    return next(error);
  }
};

module.exports = { requireReviewer, requireAdmin, getQueue, moderateComplaint, removeComment, reviewMedia, dismissReports, viewIdentity };
