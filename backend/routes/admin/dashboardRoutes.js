const router = require('express').Router();
const dashboardController = require('../../controller/admin/dashboardController');

router.get('/dashboard', dashboardController.getDashboard);
router.get('/dashboard/grafik', dashboardController.getDashboardGrafik);

module.exports = router;
