const bcrypt = require('bcryptjs');
const sharp = require('sharp');
const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { generateRandomPassword, dayjs } = require('../../utils/helpers');
const { uploadFile, deleteFile, getSignedUrl, getSignedUrls } = require('../../utils/storage');
const { validateImageFile } = require('../../utils/fileValidation');
const { logAudit } = require('../../utils/audit');

/**
 * GET /api/admin/users
 * List users with pagination, search, filter by role and status
 */
const getUsers = async (req, res) => {
  try {
    const {
      search = '',
      role = 'all',
      status = 'all',
      page = 1,
      limit = 10,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    const offset = (pageNum - 1) * limitNum;

    // Build WHERE conditions
    const conditions = [];
    const params = [];

    if (search) {
      conditions.push('(u.nama LIKE ? OR u.nip_email LIKE ?)');
      const searchPattern = `%${search}%`;
      params.push(searchPattern, searchPattern);
    }

    if (role !== 'all') {
      conditions.push('u.role = ?');
      params.push(role);
    }

    if (status === 'active' || status === 'aktif') {
      conditions.push('u.aktif = 1');
    } else if (status === 'inactive' || status === 'nonaktif') {
      conditions.push('u.aktif = 0');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Count total
    const [countResult] = await pool.query(
      `SELECT COUNT(*) AS total FROM users u ${whereClause}`,
      params
    );
    const total = countResult[0].total;

    // Fetch users with shift name
    const [users] = await pool.query(
      `SELECT u.id, u.nama, u.nip_email, u.role, u.foto_profil, u.aktif,
              u.nik, u.jabatan, u.departemen, u.penempatan,
              u.tanggal_mulai, u.tanggal_berhenti, u.hari_kerja,
              u.shift_default_id, u.dibuat_pada, u.diubah_pada,
              s.nama AS nama_shift
       FROM users u
       LEFT JOIN shifts s ON u.shift_default_id = s.id
       ${whereClause}
       ORDER BY u.dibuat_pada DESC
       LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    // Collect foto_profil paths for batch signed URL
    const fotoPaths = users.map((u) => u.foto_profil).filter(Boolean);
    const signedUrls = fotoPaths.length > 0 ? await getSignedUrls(fotoPaths) : {};

    // Attach signed URLs
    const usersData = users.map((u) => ({
      ...u,
      foto_profil_url: u.foto_profil ? (signedUrls[u.foto_profil] || null) : null,
    }));

    return sendSuccess(res, 'Daftar user berhasil diambil', {
      users: usersData,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        total_pages: Math.ceil(total / limitNum),
      },
    });
  } catch (error) {
    console.error('Get users error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * POST /api/admin/users
 * Create new user
 */
const createUser = async (req, res) => {
  try {
    const {
      nama,
      nip_email,
      password,
      role,
      nik,
      jabatan,
      departemen,
      penempatan,
      atasan_langsung,
      tanggal_mulai,
      tanggal_berhenti,
      hari_kerja,
      shift_default_id,
    } = req.body;

    // Validate hari_kerja items (1..7) if provided
    if (hari_kerja !== undefined && hari_kerja !== null) {
      if (
        !Array.isArray(hari_kerja) ||
        !hari_kerja.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)
      ) {
        return sendError(res, 'Hari kerja harus berupa daftar angka 1 sampai 7', 422);
      }
    }

    if (tanggal_mulai && tanggal_berhenti && tanggal_berhenti < tanggal_mulai) {
      return sendError(res, 'Tanggal berhenti tidak boleh lebih awal dari tanggal mulai', 422);
    }

    // For role=user, jadwal fields are required
    if (role === 'user') {
      if (!tanggal_mulai) {
        return sendError(res, 'Tanggal mulai wajib diisi untuk role user', 422);
      }
      if (!hari_kerja || !Array.isArray(hari_kerja) || hari_kerja.length === 0) {
        return sendError(res, 'Hari kerja wajib diisi untuk role user', 422);
      }
      if (!shift_default_id) {
        return sendError(res, 'Shift default wajib diisi untuk role user', 422);
      }
    }

    // Check unique nip_email
    const [existingEmail] = await pool.query(
      'SELECT id FROM users WHERE nip_email = ? LIMIT 1',
      [nip_email]
    );
    if (existingEmail.length > 0) {
      return sendError(res, 'NIP/email sudah digunakan', 409);
    }

    // Check unique nik (if provided)
    if (nik) {
      const [existingNik] = await pool.query(
        'SELECT id FROM users WHERE nik = ? LIMIT 1',
        [nik]
      );
      if (existingNik.length > 0) {
        return sendError(res, 'NIK sudah digunakan', 409);
      }
    }

    // Validate shift_default_id exists and is active
    if (shift_default_id) {
      const [shiftCheck] = await pool.query(
        'SELECT id FROM shifts WHERE id = ? AND aktif = 1 LIMIT 1',
        [shift_default_id]
      );
      if (shiftCheck.length === 0) {
        return sendError(res, 'Shift tidak ditemukan atau tidak aktif', 400);
      }
    }

    // Hash password
    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(password, salt);

    // Insert user
    const hariKerjaJson = hari_kerja ? JSON.stringify(hari_kerja) : null;

    const [result] = await pool.query(
      `INSERT INTO users (nama, nip_email, password_hash, role, nik, jabatan, departemen,
        penempatan, atasan_langsung, tanggal_mulai, tanggal_berhenti, hari_kerja,
        shift_default_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        nama,
        nip_email,
        passwordHash,
        role,
        nik || null,
        jabatan || null,
        departemen || null,
        penempatan || null,
        atasan_langsung || null,
        tanggal_mulai || null,
        tanggal_berhenti || null,
        hariKerjaJson,
        shift_default_id || null,
      ]
    );

    await logAudit(req.user.id, 'CREATE_USER', 'users', result.insertId, null, {
      nama,
      nip_email,
      role,
    });

    return sendSuccess(res, 'User berhasil dibuat', { id: result.insertId }, 201);
  } catch (error) {
    console.error('Create user error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * GET /api/admin/users/:id
 * Get user detail with shift info, location info, recent attendance, schedule exceptions
 */
const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    // Fetch user with shift and location
    const [users] = await pool.query(
      `SELECT u.id, u.nama, u.nip_email, u.role, u.foto_profil, u.aktif,
              u.tanggal_mulai, u.tanggal_berhenti,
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
      [id]
    );

    if (users.length === 0) {
      return sendError(res, 'User tidak ditemukan', 404);
    }

    const user = users[0];
    const userData = {
      id: user.id,
      nama: user.nama,
      nip_email: user.nip_email,
      role: user.role,
      foto_profil: user.foto_profil,
      aktif: user.aktif,
      tanggal_mulai: user.tanggal_mulai,
      tanggal_berhenti: user.tanggal_berhenti,
      hari_kerja: user.hari_kerja,
      shift_default_id: user.shift_default_id,
      nik: user.nik,
      jabatan: user.jabatan,
      departemen: user.departemen,
      penempatan: user.penempatan,
      atasan_langsung: user.atasan_langsung,
      dibuat_pada: user.dibuat_pada,
      diubah_pada: user.diubah_pada,
    };

    // Signed URL for foto_profil
    if (user.foto_profil) {
      try {
        userData.foto_profil_url = await getSignedUrl(user.foto_profil);
      } catch (err) {
        console.error('Error generating signed URL:', err);
        userData.foto_profil_url = null;
      }
    } else {
      userData.foto_profil_url = null;
    }

    // Shift info
    if (user.shift_default_id) {
      userData.shift = {
        id: user.shift_id,
        nama: user.nama_shift,
        jam_masuk: user.jam_masuk,
        jam_pulang: user.jam_pulang,
        toleransi_menit: user.toleransi_menit,
      };
    }

    // Location info
    if (user.lokasi_id) {
      userData.lokasi = {
        id: user.lokasi_id,
        nama: user.nama_lokasi,
        latitude: user.lokasi_latitude,
        longitude: user.lokasi_longitude,
        radius_meter: user.lokasi_radius,
      };
    }

    // Recent attendance records (last 10)
    const [attendances] = await pool.query(
      `SELECT a.id, a.tanggal, a.waktu_scan, a.status, a.sumber,
              a.jarak_meter, a.catatan, a.dibuat_pada,
              s.nama AS nama_shift
       FROM attendances a
       LEFT JOIN shifts s ON a.shift_id = s.id
       WHERE a.user_id = ?
       ORDER BY a.tanggal DESC
       LIMIT 10`,
      [id]
    );
    userData.recent_attendances = attendances;

    // Schedule exceptions
    const [exceptions] = await pool.query(
      `SELECT se.id, se.tanggal, se.tipe, se.catatan, se.shift_id,
              s.nama AS nama_shift, s.jam_masuk AS shift_jam_masuk, s.jam_pulang AS shift_jam_pulang
       FROM schedule_exceptions se
       LEFT JOIN shifts s ON se.shift_id = s.id
       WHERE se.user_id = ?
       ORDER BY se.tanggal DESC
       LIMIT 20`,
      [id]
    );
    userData.schedule_exceptions = exceptions;

    return sendSuccess(res, 'Detail user berhasil diambil', { user: userData });
  } catch (error) {
    console.error('Get user by ID error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * PUT /api/admin/users/:id
 * Update user fields (not password)
 */
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      nama,
      nip_email,
      role,
      nik,
      jabatan,
      departemen,
      penempatan,
      atasan_langsung,
      tanggal_mulai,
      tanggal_berhenti,
      hari_kerja,
      shift_default_id,
    } = req.body;

    // Check user exists
    const [existing] = await pool.query(
      'SELECT * FROM users WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) {
      return sendError(res, 'User tidak ditemukan', 404);
    }

    const oldUser = existing[0];

    // Check unique nip_email (exclude current user)
    if (nip_email && nip_email !== oldUser.nip_email) {
      const [dupEmail] = await pool.query(
        'SELECT id FROM users WHERE nip_email = ? AND id != ? LIMIT 1',
        [nip_email, id]
      );
      if (dupEmail.length > 0) {
        return sendError(res, 'NIP/email sudah digunakan', 409);
      }
    }

    // Check unique nik (exclude current user)
    const newNik = nik !== undefined ? nik : oldUser.nik;
    if (newNik && newNik !== oldUser.nik) {
      const [dupNik] = await pool.query(
        'SELECT id FROM users WHERE nik = ? AND id != ? LIMIT 1',
        [newNik, id]
      );
      if (dupNik.length > 0) {
        return sendError(res, 'NIK sudah digunakan', 409);
      }
    }

    // Validate shift_default_id if provided
    const newShiftId = shift_default_id !== undefined ? shift_default_id : oldUser.shift_default_id;
    if (newShiftId) {
      const [shiftCheck] = await pool.query(
        'SELECT id FROM shifts WHERE id = ? AND aktif = 1 LIMIT 1',
        [newShiftId]
      );
      if (shiftCheck.length === 0) {
        return sendError(res, 'Shift tidak ditemukan atau tidak aktif', 400);
      }
    }

    // Build update fields
    const updatedNama = nama !== undefined ? nama : oldUser.nama;
    const updatedNipEmail = nip_email !== undefined ? nip_email : oldUser.nip_email;
    const updatedRole = role !== undefined ? role : oldUser.role;
    const updatedNik = nik !== undefined ? (nik || null) : oldUser.nik;
    const updatedJabatan = jabatan !== undefined ? (jabatan || null) : oldUser.jabatan;
    const updatedDepartemen = departemen !== undefined ? (departemen || null) : oldUser.departemen;
    const updatedPenempatan = penempatan !== undefined ? (penempatan || null) : oldUser.penempatan;
    const updatedAtasan = atasan_langsung !== undefined ? (atasan_langsung || null) : oldUser.atasan_langsung;
    const updatedTglMulai = tanggal_mulai !== undefined ? (tanggal_mulai || null) : oldUser.tanggal_mulai;
    const updatedTglBerhenti = tanggal_berhenti !== undefined ? (tanggal_berhenti || null) : oldUser.tanggal_berhenti;

    if (hari_kerja !== undefined && hari_kerja !== null) {
      if (
        !Array.isArray(hari_kerja) ||
        !hari_kerja.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)
      ) {
        return sendError(res, 'Hari kerja harus berupa daftar angka 1 sampai 7', 422);
      }
    }

    const updatedHariKerjaArr = hari_kerja !== undefined
      ? (Array.isArray(hari_kerja) && hari_kerja.length > 0 ? hari_kerja : null)
      : (oldUser.hari_kerja ? (typeof oldUser.hari_kerja === 'string' ? JSON.parse(oldUser.hari_kerja) : oldUser.hari_kerja) : null);
    const updatedHariKerja = updatedHariKerjaArr ? JSON.stringify(updatedHariKerjaArr) : null;
    const updatedShiftId = shift_default_id !== undefined ? (shift_default_id || null) : oldUser.shift_default_id;

    // Prevent self-demotion and removing last active admin
    const roleChanged = updatedRole !== oldUser.role;
    if (roleChanged && oldUser.role === 'admin' && updatedRole !== 'admin') {
      if (parseInt(id, 10) === req.user.id) {
        return sendError(res, 'Tidak dapat menurunkan role akun sendiri', 400);
      }
      if (oldUser.aktif) {
        const [adminCount] = await pool.query(
          'SELECT COUNT(*) AS count FROM users WHERE role = ? AND aktif = 1 AND id != ?',
          ['admin', id]
        );
        if (adminCount[0].count < 1) {
          return sendError(res, 'Harus ada minimal 1 admin aktif', 400);
        }
      }
    }

    if (updatedTglMulai && updatedTglBerhenti && String(updatedTglBerhenti).slice(0, 10) < String(updatedTglMulai).slice(0, 10)) {
      return sendError(res, 'Tanggal berhenti tidak boleh lebih awal dari tanggal mulai', 422);
    }

    if (updatedRole === 'user') {
      if (!updatedTglMulai) {
        return sendError(res, 'Tanggal mulai wajib diisi untuk role user', 422);
      }
      if (!Array.isArray(updatedHariKerjaArr) || updatedHariKerjaArr.length === 0) {
        return sendError(res, 'Hari kerja wajib diisi untuk role user', 422);
      }
      if (!updatedShiftId) {
        return sendError(res, 'Shift default wajib diisi untuk role user', 422);
      }
    }

    await pool.query(
      `UPDATE users SET
        nama = ?, nip_email = ?, role = ?, nik = ?, jabatan = ?,
        departemen = ?, penempatan = ?, atasan_langsung = ?,
        tanggal_mulai = ?, tanggal_berhenti = ?, hari_kerja = ?,
        shift_default_id = ?,${roleChanged ? ' token_version = token_version + 1,' : ''} diubah_pada = NOW()
       WHERE id = ?`,
      [
        updatedNama, updatedNipEmail, updatedRole, updatedNik, updatedJabatan,
        updatedDepartemen, updatedPenempatan, updatedAtasan,
        updatedTglMulai, updatedTglBerhenti, updatedHariKerja,
        updatedShiftId, id,
      ]
    );

    if (roleChanged) {
      const io = req.app.get('io');
      if (io) io.in(`user:${id}`).disconnectSockets(true);
    }

    // Audit log
    const nilaiLama = {
      nama: oldUser.nama,
      nip_email: oldUser.nip_email,
      role: oldUser.role,
      nik: oldUser.nik,
      jabatan: oldUser.jabatan,
      departemen: oldUser.departemen,
      penempatan: oldUser.penempatan,
    };
    const nilaiBaru = {
      nama: updatedNama,
      nip_email: updatedNipEmail,
      role: updatedRole,
      nik: updatedNik,
      jabatan: updatedJabatan,
      departemen: updatedDepartemen,
      penempatan: updatedPenempatan,
    };

    await logAudit(req.user.id, 'UPDATE_USER', 'users', id, nilaiLama, nilaiBaru);

    return sendSuccess(res, 'User berhasil diperbarui');
  } catch (error) {
    console.error('Update user error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * POST /api/admin/users/:id/reset-password
 * Generate random password, hash and update. Return temporary password.
 */
const resetPassword = async (req, res) => {
  try {
    const { id } = req.params;

    // Check user exists
    const [users] = await pool.query(
      'SELECT id, nama, nip_email, token_version FROM users WHERE id = ? LIMIT 1',
      [id]
    );
    if (users.length === 0) {
      return sendError(res, 'User tidak ditemukan', 404);
    }

    const user = users[0];

    // Generate random password
    const tempPassword = generateRandomPassword(10);

    // Hash password
    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(tempPassword, salt);

    // Update password, mark wajib_ganti_password = 1, and increment token_version
    const newTokenVersion = user.token_version + 1;
    await pool.query(
      `UPDATE users
       SET password_hash = ?, wajib_ganti_password = 1, token_version = ?, diubah_pada = NOW()
       WHERE id = ?`,
      [passwordHash, newTokenVersion, id]
    );

    const io = req.app.get('io');
    if (io) io.in(`user:${id}`).disconnectSockets(true);

    await logAudit(req.user.id, 'RESET_PASSWORD', 'users', id, null, {
      target_nama: user.nama,
      target_nip_email: user.nip_email,
    });

    return sendSuccess(res, 'Password berhasil direset', {
      temporary_password: tempPassword,
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * POST /api/admin/users/:id/toggle-aktif
 * Toggle user aktif field
 */
const toggleAktif = async (req, res) => {
  try {
    const { id } = req.params;

    // Check user exists
    const [users] = await pool.query(
      'SELECT id, nama, nip_email, role, aktif, token_version FROM users WHERE id = ? LIMIT 1',
      [id]
    );
    if (users.length === 0) {
      return sendError(res, 'User tidak ditemukan', 404);
    }

    const user = users[0];

    // Cannot deactivate yourself
    if (parseInt(id, 10) === req.user.id && user.aktif) {
      return sendError(res, 'Tidak dapat menonaktifkan akun sendiri', 400);
    }

    // If deactivating an admin, ensure at least 1 active admin remains
    if (user.aktif && user.role === 'admin') {
      const [adminCount] = await pool.query(
        'SELECT COUNT(*) AS count FROM users WHERE role = ? AND aktif = 1 AND id != ?',
        ['admin', id]
      );
      if (adminCount[0].count < 1) {
        return sendError(res, 'Harus ada minimal 1 admin aktif', 400);
      }
    }

    const newAktif = user.aktif ? 0 : 1;
    const updateFields = ['aktif = ?', 'diubah_pada = NOW()'];
    const updateParams = [newAktif];

    // If deactivating, increment token_version to invalidate sessions
    if (newAktif === 0) {
      updateFields.push('token_version = token_version + 1');
    }

    await pool.query(
      `UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`,
      [...updateParams, id]
    );

    if (newAktif === 0) {
      const io = req.app.get('io');
      if (io) io.in(`user:${id}`).disconnectSockets(true);
    }

    await logAudit(req.user.id, 'TOGGLE_AKTIF_USER', 'users', id,
      { aktif: user.aktif },
      { aktif: newAktif }
    );

    return sendSuccess(res, `User berhasil ${newAktif ? 'diaktifkan' : 'dinonaktifkan'}`, {
      aktif: newAktif,
    });
  } catch (error) {
    console.error('Toggle aktif error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * PUT /api/admin/users/:id/foto
 * Upload/update target user profile photo (Admin)
 */
const uploadUserFoto = async (req, res) => {
  try {
    const { id } = req.params;

    if (!req.file) {
      return sendError(res, 'File foto wajib diupload', 400);
    }

    const validation = await validateImageFile(req.file.buffer, req.file.mimetype, 2);
    if (!validation.valid) {
      return sendError(res, validation.message, 400);
    }

    const [users] = await pool.query(
      'SELECT id, foto_profil FROM users WHERE id = ? LIMIT 1',
      [id]
    );
    if (users.length === 0) {
      return sendError(res, 'User tidak ditemukan', 404);
    }

    const oldFotoPath = users[0].foto_profil;

    const processedBuffer = await sharp(req.file.buffer)
      .rotate()
      .resize(400, 400, {
        fit: 'cover',
        position: 'center',
      })
      .jpeg({ quality: 85 })
      .toBuffer();

    const now = dayjs();
    const folder = `foto-profil/${now.format('YYYY')}/${now.format('MM')}`;

    const uploadResult = await uploadFile(processedBuffer, folder, 'foto.jpg', 'image/jpeg');
    if (uploadResult.error) {
      return sendError(res, 'Gagal mengunggah foto profil', 500);
    }
    const uploadPath = uploadResult.path;

    await pool.query(
      'UPDATE users SET foto_profil = ?, diubah_pada = NOW() WHERE id = ?',
      [uploadPath, id]
    );

    if (oldFotoPath) {
      try {
        await deleteFile(oldFotoPath);
      } catch (err) {
        console.error('Error deleting old foto:', err);
      }
    }

    const fotoUrl = await getSignedUrl(uploadPath);

    await logAudit(
      req.user.id,
      'ADMIN_UPDATE_FOTO_PROFIL',
      'users',
      id,
      { foto_profil: oldFotoPath },
      { foto_profil: uploadPath }
    );

    return sendSuccess(res, 'Foto profil user berhasil diperbarui', {
      foto_profil: uploadPath,
      foto_profil_url: fotoUrl,
    });
  } catch (error) {
    console.error('Admin upload user foto error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

module.exports = {
  getUsers,
  createUser,
  getUserById,
  updateUser,
  resetPassword,
  toggleAktif,
  uploadUserFoto,
};
