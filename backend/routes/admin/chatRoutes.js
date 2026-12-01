const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const adminOnly = require('../../middleware/adminOnly');
const chatController = require('../../controller/admin/chatController');

router.use(authenticate, adminOnly);

router.get('/conversations', chatController.getConversations);
router.get('/conversations/:id/messages', chatController.getConversationMessages);
router.get('/conversations/:id/lampiran', chatController.getConversationAttachments);
router.get('/chat/unread', chatController.getAdminUnreadCount);

module.exports = router;
