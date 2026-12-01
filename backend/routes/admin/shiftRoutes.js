const express = require('express');
const { body, param } = require('express-validator');
const router = express.Router();

const {
  getShifts,
  createShift,
  updateShift,
  toggleShift,
} = require('../../controller/admin/shiftController');
const authenticate = require('../../middleware/authenticate');
const adminOnly = require('../../middleware/adminOnly');
const validate = require('../../middleware/validate');

// All routes require authentication + admin role
router.use(authenticate, adminOnly);

// GET /api/admin/shifts
router.get('/', getShifts);

// POST /api/admin/shifts
router.post(
  '/',
  [
    body('nama')
      .notEmpty()
      .withMessage('Nama shift wajib diisi')
      .isLength({ max: 60 })
      .withMessage('Nama shift maksimal 60 karakter')
      .trim(),
    body('jam_masuk')
      .notEmpty()
      .withMessage('Jam masuk wajib diisi')
      .matches(/^\d{2}:\d{2}(:\d{2})?$/)
      .withMessage('Format jam masuk tidak valid (HH:MM atau HH:MM:SS)'),
    body('jam_pulang')
      .notEmpty()
      .withMessage('Jam pulang wajib diisi')
      .matches(/^\d{2}:\d{2}(:\d{2})?$/)
      .withMessage('Format jam pulang tidak valid (HH:MM atau HH:MM:SS)'),
    body('toleransi_menit')
      .optional()
      .isInt({ min: 0, max: 120 })
      .withMessage('Toleransi menit harus antara 0-120'),
  ],
  validate,
  createShift
);

// PUT /api/admin/shifts/:id
router.put(
  '/:id',
  [
    param('id')
      .isInt({ min: 1 })
      .withMessage('ID shift tidak valid'),
    body('nama')
      .optional()
      .notEmpty()
      .withMessage('Nama shift tidak boleh kosong')
      .isLength({ max: 60 })
      .withMessage('Nama shift maksimal 60 karakter')
      .trim(),
    body('jam_masuk')
      .optional()
      .matches(/^\d{2}:\d{2}(:\d{2})?$/)
      .withMessage('Format jam masuk tidak valid (HH:MM atau HH:MM:SS)'),
    body('jam_pulang')
      .optional()
      .matches(/^\d{2}:\d{2}(:\d{2})?$/)
      .withMessage('Format jam pulang tidak valid (HH:MM atau HH:MM:SS)'),
    body('toleransi_menit')
      .optional()
      .isInt({ min: 0, max: 120 })
      .withMessage('Toleransi menit harus antara 0-120'),
  ],
  validate,
  updateShift
);

// PUT /api/admin/shifts/:id/toggle
router.put(
  '/:id/toggle',
  [
    param('id')
      .isInt({ min: 1 })
      .withMessage('ID shift tidak valid'),
  ],
  validate,
  toggleShift
);

module.exports = router;
