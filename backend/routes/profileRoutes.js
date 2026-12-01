const express = require('express');
const { body } = require('express-validator');
const router = express.Router();

const { changePassword, changeFoto } = require('../controller/profileController');
const authenticate = require('../middleware/authenticate');
const { validate } = require('../middleware/validate');
const { passwordLimiter } = require('../middleware/rateLimiter');
const { uploadFotoProfil } = require('../middleware/upload');

// PUT /api/me/password
router.put(
  '/password',
  authenticate,
  passwordLimiter,
  [
    body('password_lama')
      .notEmpty()
      .withMessage('Password lama wajib diisi'),
    body('password_baru')
      .isLength({ min: 8 })
      .withMessage('Password baru minimal 8 karakter'),
    body('konfirmasi_password')
      .notEmpty()
      .withMessage('Konfirmasi password wajib diisi')
      .custom((value, { req }) => {
        if (value !== req.body.password_baru) {
          throw new Error('Konfirmasi password tidak cocok dengan password baru');
        }
        return true;
      }),
  ],
  validate,
  changePassword
);

// PUT /api/me/foto
router.put(
  '/foto',
  authenticate,
  uploadFotoProfil.single('foto'),
  changeFoto
);

module.exports = router;
