const router = require('express').Router();
const authenticate = require('../middleware/authenticate');
const { uploadFotoAbsen } = require('../middleware/upload');
const attendanceController = require('../controller/attendanceController');

router.get('/day', authenticate, attendanceController.getDay);
router.get('/month', authenticate, attendanceController.getMonth);
router.post('/', authenticate, uploadFotoAbsen.single('foto'), attendanceController.submitAttendance);

module.exports = router;
