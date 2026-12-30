const express = require('express');
const router = express.Router();
const messages = require('../controllers/messageController');
const { protect } = require('../middleware/authMiddleware');
const { chatUpload } = require('../middleware/chatUploadMiddleware');

router.use(protect);

// Named paths come before /:conversationId so they are never read as an id.
router.route('/conversations')
  .get(messages.getConversations)
  .post(messages.getOrCreateConversation);
router.route('/conversations/:conversationId')
  .patch(messages.updateConversation)
  .delete(messages.clearConversation);

router.get('/contacts', messages.getContacts);
router.get('/starred', messages.getStarred);
router.get('/search', messages.searchMessages);
router.get('/media/:mediaId', messages.getMedia);
router.put('/blocked/:userId', messages.setBlocked);

router.route('/item/:messageId')
  .patch(messages.editMessage)
  .delete(messages.deleteMessage);
router.put('/item/:messageId/reaction', messages.reactToMessage);
router.put('/item/:messageId/star', messages.starMessage);

router.post('/', chatUpload, messages.sendMessage);
router.get('/:conversationId', messages.getMessages);
router.post('/:conversationId/read', messages.readConversation);

module.exports = router;
