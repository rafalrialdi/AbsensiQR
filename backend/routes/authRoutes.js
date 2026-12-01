const express = require('express');
const { body } = require('express-validator');
const router = express.Router();

const { login, logout, getMe } = require('../controller/authController');
const authenticate = require('../middleware/authenticate');
const { validate } = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiter');

// POST /api/auth/login
router.post(
  '/login',
  authLimiter,
  [
    body('nip_email')
      .notEmpty()
      .withMessage('NIP/email wajib diisi')
      .trim(),
    body('password')
      .notEmpty()
      .withMessage('Password wajib diisi'),
  ],
  validate,
  login
);

// POST /api/auth/logout
router.post('/logout', authenticate, logout);

// GET /api/auth/me
router.get('/me', authenticate, getMe);

module.exports = router;
