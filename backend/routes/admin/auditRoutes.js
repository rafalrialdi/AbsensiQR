const router = require('express').Router();
const auditController = require('../../controller/admin/auditController');

router.get('/audit-logs', auditController.getAuditLogs);

module.exports = router;
