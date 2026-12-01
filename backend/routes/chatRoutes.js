const router = require('express').Router();
const authenticate = require('../middleware/authenticate');
const { uploadAttachment } = require('../middleware/upload');
const chatController = require('../controller/chatController');

router.get('/messages', authenticate, chatController.getMessages);
router.post('/upload', authenticate, uploadAttachment.single('file'), chatController.uploadChatFile);
router.get('/messages/:id/lampiran', authenticate, chatController.getAttachment);
router.get('/unread', authenticate, chatController.getUnreadCount);

module.exports = router;
