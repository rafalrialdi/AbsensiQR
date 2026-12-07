const express = require('express');
const { body } = require('express-validator');
const router = express.Router();

const {
  getSessionStatus,
  openSession,
  closeSession,
} = require('../../controller/admin/sessionController');
const { validate } = require('../../middleware/validate');

// GET /api/admin/session
router.get('/', getSessionStatus);

// POST /api/admin/session/open
router.post(
  '/open',
  [
    body('lokasi_id')
      .notEmpty()
      .withMessage('lokasi_id wajib diisi')
      .isInt()
      .withMessage('lokasi_id harus berupa angka'),
  ],
  validate,
  openSession
);

// POST /api/admin/session/close
router.post(
  '/close',
  [
    body('lokasi_id')
      .notEmpty()
      .withMessage('lokasi_id wajib diisi')
      .isInt()
      .withMessage('lokasi_id harus berupa angka'),
  ],
  validate,
  closeSession
);

module.exports = router;
