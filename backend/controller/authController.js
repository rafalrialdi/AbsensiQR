const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const { sendSuccess, sendError } = require('../utils/response');
const { generateAccessToken } = require('../utils/tokens');
const { getSignedUrl } = require('../utils/storage');
const { logAudit } = require('../utils/audit');

const DUMMY_BCRYPT_HASH = '$2b$12$4QM/yg.ddcI6TW8ay7k9nueA01Sp.RBFH.KOZud.cmE7fwMGwW92m';

/**
 * POST /api/auth/login
 * Authenticate user with NIP/email and password
 */
const login = async (req, res) => {
  try {
    const { nip_email, password } = req.body;

    // Find user by nip_email
    const [users] = await pool.query(
      'SELECT * FROM users WHERE nip_email = ? LIMIT 1',
      [nip_email]
    );

    if (users.length === 0) {
      // Constant-time mitigation against timing-based account enumeration
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      return sendError(res, 'NIP/email atau password salah', 401);
    }

    const user = users[0];

    // Check if user is active
    if (!user.aktif) {
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      await logAudit(user.id, 'LOGIN_FAILED', 'users', user.id, null, {
        reason: 'inactive',
        ip: req.ip || null,
        user_agent: req.get('user-agent') || null,
      });
      return sendError(res, 'NIP/email atau password salah', 401);
    }

    // Compare password
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      await logAudit(user.id, 'LOGIN_FAILED', 'users', user.id, null, {
        reason: 'invalid_password',
        ip: req.ip || null,
        user_agent: req.get('user-agent') || null,
      });
      return sendError(res, 'NIP/email atau password salah', 401);
    }

    // Generate JWT
    const tokenPayload = {
      id: user.id,
      role: user.role,
      token_version: user.token_version,
    };
    const token = generateAccessToken(tokenPayload);

    // Build user data without password_hash
    const userData = {
      id: user.id,
      nama: user.nama,
      nip_email: user.nip_email,
      role: user.role,
      foto_profil: user.foto_profil,
      aktif: user.aktif,
      wajib_ganti_password: Boolean(user.wajib_ganti_password),
      nik: user.nik,
      jabatan: user.jabatan,
      departemen: user.departemen,
      penempatan: user.penempatan,
    };

    await logAudit(user.id, 'LOGIN', 'users', user.id, null, null);

    return sendSuccess(res, 'Login berhasil', { token, user: userData });
  } catch (error) {
    console.error('Login error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * POST /api/auth/logout
 * Invalidate all sessions by incrementing token_version
 */
const logout = async (req, res) => {
  try {
    const userId = req.user.id;

    // Increment token_version to invalidate all existing tokens
    await pool.query(
      'UPDATE users SET token_version = token_version + 1 WHERE id = ?',
      [userId]
    );

    const io = req.app.get('io');
    if (io) {
      io.in(`user:${userId}`).disconnectSockets(true);
    }

    await logAudit(userId, 'LOGOUT', 'users', userId, null, null);

    return sendSuccess(res, 'Logout berhasil');
  } catch (error) {
    console.error('Logout error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * GET /api/auth/me
 * Get current authenticated user profile
 */
const getMe = async (req, res) => {
  try {
    const userId = req.user.id;

    // Fetch user with optional shift and location joins
    const [users] = await pool.query(
      `SELECT 
        u.id, u.nama, u.nip_email, u.role, u.foto_profil, u.aktif,
        u.wajib_ganti_password, u.tanggal_mulai, u.tanggal_berhenti,
        u.hari_kerja, u.shift_default_id, u.nik, u.jabatan,
        u.departemen, u.penempatan, u.atasan_langsung,
        u.dibuat_pada, u.diubah_pada,
        s.id AS shift_id, s.nama AS nama_shift, s.jam_masuk, s.jam_pulang,
        s.toleransi_menit,
        l.id AS lokasi_id, l.nama AS nama_lokasi, l.latitude AS lokasi_latitude,
        l.longitude AS lokasi_longitude, l.radius_meter AS lokasi_radius
      FROM users u
      LEFT JOIN shifts s ON u.shift_default_id = s.id
      LEFT JOIN locations l ON u.penempatan = l.nama
      WHERE u.id = ? LIMIT 1`,
      [userId]
    );

    if (users.length === 0) {
      return sendError(res, 'User tidak ditemukan', 404);
    }

    const user = users[0];

    // Build response data
    const userData = {
      id: user.id,
      nama: user.nama,
      nip_email: user.nip_email,
      role: user.role,
      foto_profil: user.foto_profil,
      aktif: user.aktif,
      wajib_ganti_password: Boolean(user.wajib_ganti_password),
      tanggal_mulai: user.tanggal_mulai,
      tanggal_berhenti: user.tanggal_berhenti,
      hari_kerja: user.hari_kerja,
      nik: user.nik,
      jabatan: user.jabatan,
      departemen: user.departemen,
      penempatan: user.penempatan,
      atasan_langsung: user.atasan_langsung,
      dibuat_pada: user.dibuat_pada,
      diubah_pada: user.diubah_pada,
    };

    // Include signed URL for foto_profil if exists
    if (user.foto_profil) {
      try {
        userData.foto_profil_url = await getSignedUrl(user.foto_profil);
      } catch (err) {
        console.error('Error generating signed URL:', err);
        userData.foto_profil_url = null;
      }
    }

    // Include shift info if shift_default_id exists
    if (user.shift_default_id) {
      userData.shift = {
        id: user.shift_id,
        nama: user.nama_shift,
        jam_masuk: user.jam_masuk,
        jam_pulang: user.jam_pulang,
        toleransi_menit: user.toleransi_menit,
      };
    }

    // Include location info if penempatan matched a location
    if (user.lokasi_id) {
      userData.lokasi = {
        id: user.lokasi_id,
        nama_lokasi: user.nama_lokasi,
        latitude: user.lokasi_latitude,
        longitude: user.lokasi_longitude,
        radius: user.lokasi_radius,
      };
    }

    return sendSuccess(res, 'Profil berhasil diambil', { user: userData });
  } catch (error) {
    console.error('Get me error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

module.exports = {
  login,
  logout,
  getMe,
};
