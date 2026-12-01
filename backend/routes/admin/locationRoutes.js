const express = require('express');
const { body, param } = require('express-validator');
const router = express.Router();

const {
  getLocations,
  updateLocation,
  getQRCode,
  regenerateQR,
} = require('../../controller/admin/locationController');
const authenticate = require('../../middleware/authenticate');
const adminOnly = require('../../middleware/adminOnly');
const validate = require('../../middleware/validate');

// All routes require authentication + admin role
router.use(authenticate, adminOnly);

// GET /api/admin/locations
router.get('/', getLocations);

// PUT /api/admin/locations/:id
router.put(
  '/:id',
  [
    param('id')
      .isInt({ min: 1 })
      .withMessage('ID lokasi tidak valid'),
    body('nama')
      .optional()
      .notEmpty()
      .withMessage('Nama lokasi tidak boleh kosong')
      .isLength({ max: 100 })
      .withMessage('Nama lokasi maksimal 100 karakter')
      .trim(),
    body('latitude')
      .optional()
      .isFloat({ min: -90, max: 90 })
      .withMessage('Latitude harus antara -90 dan 90'),
    body('longitude')
      .optional()
      .isFloat({ min: -180, max: 180 })
      .withMessage('Longitude harus antara -180 dan 180'),
    body('radius_meter')
      .optional()
      .isInt({ min: 10, max: 1000 })
      .withMessage('Radius meter harus antara 10 dan 1000'),
  ],
  validate,
  updateLocation
);

// GET /api/admin/locations/:id/qr
router.get(
  '/:id/qr',
  [
    param('id')
      .isInt({ min: 1 })
      .withMessage('ID lokasi tidak valid'),
  ],
  validate,
  getQRCode
);

// POST /api/admin/locations/:id/regenerate
router.post(
  '/:id/regenerate',
  [
    param('id')
      .isInt({ min: 1 })
      .withMessage('ID lokasi tidak valid'),
  ],
  validate,
  regenerateQR
);

module.exports = router;
