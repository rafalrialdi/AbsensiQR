const router = require('express').Router();
const { body } = require('express-validator');
const authenticate = require('../../middleware/authenticate');
const adminOnly = require('../../middleware/adminOnly');
const validate = require('../../middleware/validate');
const { uploadAttachment } = require('../../middleware/upload');
const manualAttendanceController = require('../../controller/admin/manualAttendanceController');

router.use(authenticate, adminOnly);

router.post('/attendance/manual', uploadAttachment.single('lampiran'), [
  body('user_id').isInt().withMessage('ID karyawan wajib diisi'),
  body('shift_id').isInt().withMessage('Shift wajib dipilih'),
  body('status').isIn(['Hadir', 'Terlambat', 'Izin', 'Sakit']).withMessage('Status tidak valid'),
  body('catatan').notEmpty().withMessage('Catatan alasan wajib diisi'),
  body('lampiran_path').optional({ nullable: true }).isString().trim(),
], validate, manualAttendanceController.createManualAttendance);

router.put('/attendance/:id', [
  body('status').isIn(['Hadir', 'Terlambat', 'Izin', 'Sakit']).withMessage('Status tidak valid'),
], validate, manualAttendanceController.updateAttendance);

module.exports = router;
