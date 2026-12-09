const rateLimit = require('express-rate-limit');

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Terlalu banyak request. Silakan coba lagi setelah 15 menit.',
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Terlalu banyak percobaan masuk. Silakan coba lagi setelah 15 menit.',
  },
});

const passwordLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : 'anonymous'),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Terlalu banyak percobaan ganti password. Silakan coba lagi nanti.',
  },
});

const attendanceLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 20,
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : 'anonymous'),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Terlalu banyak percobaan kirim absensi. Silakan coba lagi beberapa saat.',
  },
});

const chatUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15,
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : 'anonymous'),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Terlalu banyak unggahan file. Silakan coba lagi beberapa saat.',
  },
});

module.exports = { generalLimiter, authLimiter, passwordLimiter, attendanceLimiter, chatUploadLimiter };
