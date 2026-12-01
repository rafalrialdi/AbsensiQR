const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const adminOnly = require('../../middleware/adminOnly');
const { uploadFotoProfil } = require('../../middleware/upload');
const settingsController = require('../../controller/admin/settingsController');

router.use(authenticate, adminOnly);

router.get('/settings', settingsController.getSettings);
router.put('/settings', settingsController.updateSettings);
router.put('/settings/foto-admin-chat', uploadFotoProfil.single('foto'), settingsController.uploadFotoAdminChat);
router.delete('/settings/foto-admin-chat', settingsController.deleteFotoAdminChat);

module.exports = router;
