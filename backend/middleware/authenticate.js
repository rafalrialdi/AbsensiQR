const { verifyAccessToken } = require('../utils/tokens');
const { sendError } = require('../utils/response');
const pool = require('../config/database');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return sendError(res, 'Silakan login terlebih dahulu', 401);
    }

    const token = authHeader.split(' ')[1];
    if (!token) {
      return sendError(res, 'Silakan login terlebih dahulu', 401);
    }

    const decoded = verifyAccessToken(token);

    // Verify token_version matches (for session invalidation)
    const [users] = await pool.query(
      'SELECT id, nama, nip_email, role, aktif, token_version, wajib_ganti_password, foto_profil, shift_default_id, hari_kerja, tanggal_mulai, tanggal_berhenti FROM users WHERE id = ?',
      [decoded.id]
    );

    if (users.length === 0) {
      return sendError(res, 'Akun tidak ditemukan', 401);
    }

    const user = users[0];

    if (!user.aktif) {
      return sendError(res, 'Akun telah dinonaktifkan', 401);
    }

    if (user.token_version !== decoded.token_version) {
      return sendError(res, 'Sesi telah berakhir. Silakan login kembali', 401);
    }

    req.user = {
      id: user.id,
      nama: user.nama,
      nip_email: user.nip_email,
      role: user.role,
      aktif: user.aktif,
      token_version: user.token_version,
      wajib_ganti_password: user.wajib_ganti_password,
      foto_profil: user.foto_profil,
      shift_default_id: user.shift_default_id,
      hari_kerja: user.hari_kerja,
      tanggal_mulai: user.tanggal_mulai,
      tanggal_berhenti: user.tanggal_berhenti,
    };

    return next();
  } catch (error) {
    return sendError(res, 'Token tidak valid atau sudah kedaluwarsa', 401);
  }
}

module.exports = authenticate;
