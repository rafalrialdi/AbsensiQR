const router = require('express').Router();
const authenticate = require('../middleware/authenticate');
const { uploadFotoAbsen } = require('../middleware/upload');
const { attendanceLimiter } = require('../middleware/rateLimiter');
const attendanceController = require('../controller/attendanceController');

router.get('/day', authenticate, attendanceController.getDay);
router.get('/month', authenticate, attendanceController.getMonth);
// Daftar shift aktif untuk dropdown form absen (user & admin yang ikut absen)
router.get('/shifts', authenticate, attendanceController.getActiveShifts);
router.post('/', authenticate, attendanceLimiter, uploadFotoAbsen.single('foto'), attendanceController.submitAttendance);

module.exports = router;
