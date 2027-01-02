const express = require('express');
const router = express.Router();
const { protect, optionalAuth } = require('../middleware/authMiddleware');
const { userRateLimit } = require('../middleware/userRateLimit');
const { evidenceUpload } = require('../middleware/evidenceUploadMiddleware');
const complaints = require('../controllers/complaintController');
const moderation = require('../controllers/complaintModerationController');

const limits = {
  raise: userRateLimit({ minutes: 60, limit: 5, message: 'You have raised several complaints in the last hour. Please wait a while before the next one.' }),
  check: userRateLimit({ minutes: 10, limit: 60, message: 'Too many checks at once. Please wait a moment.' }),
  comment: userRateLimit({ minutes: 10, limit: 30, message: 'You are commenting very quickly. Please wait a few minutes.' }),
  update: userRateLimit({ minutes: 60, limit: 20, message: 'That is a lot of updates in an hour. Please wait a while.' }),
  mark: userRateLimit({ minutes: 10, limit: 150, message: 'That was very fast. Please wait a few minutes.' }),
  report: userRateLimit({ minutes: 60, limit: 20, message: 'You have sent many reports. Please wait a while before the next one.' }),
};

// Named paths come before /:id so they are never read as an id.
router.route('/')
  .get(optionalAuth, complaints.listComplaints)
  .post(protect, limits.raise, evidenceUpload, complaints.createComplaint);
router.get('/overview', complaints.getOverview);
router.post('/check', protect, limits.check, complaints.checkDraft);
router.route('/media/:mediaId')
  .get(optionalAuth, complaints.getMedia)
  .delete(protect, complaints.deleteMedia);

const reviewer = [protect, moderation.requireReviewer];
router.get('/moderation/queue', reviewer, moderation.getQueue);
router.post('/moderation/media/:mediaId', reviewer, moderation.reviewMedia);
router.post('/moderation/complaints/:id', reviewer, moderation.moderateComplaint);
router.post('/moderation/complaints/:id/dismiss', reviewer, moderation.dismissReports);
router.post('/moderation/complaints/:id/comments/:commentId', reviewer, moderation.removeComment);
router.post('/moderation/complaints/:id/identity', protect, moderation.requireAdmin, moderation.viewIdentity);

router.route('/:id')
  .get(optionalAuth, complaints.getComplaint)
  .patch(protect, complaints.editComplaint)
  .delete(protect, complaints.deleteComplaint);

router.put('/:id/support', protect, limits.mark, complaints.setSupport);
router.put('/:id/bookmark', protect, limits.mark, complaints.setBookmark);
router.put('/:id/follow', protect, limits.mark, complaints.setFollow);

router.route('/:id/comments')
  .get(optionalAuth, complaints.getComments)
  .post(protect, limits.comment, complaints.addComment);
router.route('/:id/comments/:commentId')
  .patch(protect, complaints.editComment)
  .delete(protect, complaints.deleteComment);

router.post('/:id/updates', protect, limits.update, evidenceUpload, complaints.addUpdate);
router.post('/:id/status', protect, limits.update, evidenceUpload, complaints.changeStatus);
router.post('/:id/reports', protect, limits.report, complaints.report);

module.exports = router;
