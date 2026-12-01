const { sendError } = require('../utils/response');

function adminOnly(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return sendError(res, 'Akses ditolak. Hanya admin yang diizinkan.', 403);
  }
  return next();
}

module.exports = adminOnly;
