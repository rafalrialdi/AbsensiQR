const express = require('express');
const { body } = require('express-validator');
const router = express.Router();

const {
  listExceptions,
  createException,
  deleteException,
  swapSchedule,
} = require('../../controller/admin/exceptionController');
const authenticate = require('../../middleware/authenticate');
const adminOnly = require('../../middleware/adminOnly');
const { validate } = require('../../middleware/validate');

// All routes require authentication + admin
router.use(authenticate, adminOnly);

// GET /api/admin/users/:id/exceptions
router.get('/:id/exceptions', listExceptions);

// POST /api/admin/users/:id/exceptions
router.post(
  '/:id/exceptions',
  [
    body('tanggal')
      .notEmpty()
      .withMessage('Tanggal wajib diisi')
      .isDate()
      .withMessage('Format tanggal tidak valid (YYYY-MM-DD)'),
    body('tipe')
      .notEmpty()
      .withMessage('Tipe wajib diisi')
      .isIn(['libur', 'masuk'])
      .withMessage('Tipe harus libur atau masuk'),
    body('shift_id')
      .optional({ nullable: true })
      .isInt()
      .withMessage('shift_id harus berupa angka'),
    body('catatan')
      .optional({ nullable: true })
      .trim(),
  ],
  validate,
  createException
);

// DELETE /api/admin/users/:id/exceptions/:excId
router.delete('/:id/exceptions/:excId', deleteException);

// POST /api/admin/users/:id/swap
router.post(
  '/:id/swap',
  [
    body('tanggal_libur')
      .notEmpty()
      .withMessage('Tanggal libur wajib diisi')
      .isDate()
      .withMessage('Format tanggal tidak valid (YYYY-MM-DD)'),
    body('tanggal_masuk')
      .notEmpty()
      .withMessage('Tanggal masuk wajib diisi')
      .isDate()
      .withMessage('Format tanggal tidak valid (YYYY-MM-DD)'),
    body('shift_id')
      .optional({ nullable: true })
      .isInt()
      .withMessage('shift_id harus berupa angka'),
    body('catatan')
      .optional({ nullable: true })
      .trim(),
  ],
  validate,
  swapSchedule
);

module.exports = router;
