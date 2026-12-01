const router = require('express').Router();
const authenticate = require('../../middleware/authenticate');
const adminOnly = require('../../middleware/adminOnly');
const dashboardController = require('../../controller/admin/dashboardController');

router.use(authenticate, adminOnly);
router.get('/dashboard', dashboardController.getDashboard);

module.exports = router;
