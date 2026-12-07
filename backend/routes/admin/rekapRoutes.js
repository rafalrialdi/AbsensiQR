const router = require('express').Router();
const rekapController = require('../../controller/admin/rekapController');

router.get('/rekap', rekapController.getRekapDetail);
router.get('/rekap/ringkasan', rekapController.getRekapRingkasan);
router.get('/rekap/export', rekapController.exportRekapDetail);
router.get('/rekap/ringkasan/export', rekapController.exportRekapRingkasan);

module.exports = router;
