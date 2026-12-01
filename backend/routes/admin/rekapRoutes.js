const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const adminOnly = require('../../middleware/adminOnly');
const rekapController = require('../../controller/admin/rekapController');

router.use(authenticate, adminOnly);

router.get('/rekap', rekapController.getRekapDetail);
router.get('/rekap/ringkasan', rekapController.getRekapRingkasan);
router.get('/rekap/export', rekapController.exportRekapDetail);
router.get('/rekap/ringkasan/export', rekapController.exportRekapRingkasan);

module.exports = router;
