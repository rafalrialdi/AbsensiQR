const router = require('express').Router();
const { body, param } = require('express-validator');
const validate = require('../../middleware/validate');
const { uploadAttachment } = require('../../middleware/upload');
const manualAttendanceController = require('../../controller/admin/manualAttendanceController');

router.post('/attendance/manual', uploadAttachment.single('lampiran'), [
  body('user_id').isInt().withMessage('ID karyawan wajib diisi'),
  body('shift_id').isInt().withMessage('Shift wajib dipilih'),
  body('status').isIn(['Hadir', 'Terlambat', 'Izin', 'Sakit']).withMessage('Status tidak valid'),
  body('catatan').notEmpty().withMessage('Catatan alasan wajib diisi'),
  body('lampiran_path').optional({ nullable: true }).isString().trim(),
], validate, manualAttendanceController.createManualAttendance);

router.put('/attendance/:id', [
  param('id').isInt({ min: 1 }).withMessage('ID absen tidak valid'),
  body('status').isIn(['Hadir', 'Terlambat', 'Izin', 'Sakit']).withMessage('Status tidak valid'),
  body('catatan').trim().notEmpty().withMessage('Catatan alasan wajib diisi'),
], validate, manualAttendanceController.updateAttendance);

module.exports = router;
