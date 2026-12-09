const bcrypt = require('bcryptjs');
const sharp = require('sharp');
const pool = require('../config/database');
const { sendSuccess, sendError } = require('../utils/response');
const { generateAccessToken } = require('../utils/tokens');
const { uploadFile, deleteFile, getSignedUrl } = require('../utils/storage');
const { logAudit } = require('../utils/audit');
const { validateImageFile } = require('../utils/fileValidation');
const { dayjs } = require('../utils/helpers');

/**
 * PUT /api/me/password
 * Change authenticated user's password
 */
const changePassword = async (req, res) => {
  try {
    const userId = req.user.id;
    const { password_lama, password_baru } = req.body;

    // Fetch current user
    const [users] = await pool.query(
      'SELECT id, password_hash, token_version FROM users WHERE id = ? LIMIT 1',
      [userId]
    );

    if (users.length === 0) {
      return sendError(res, 'User tidak ditemukan', 404);
    }

    const user = users[0];

    // Verify old password
    const isOldPasswordValid = await bcrypt.compare(password_lama, user.password_hash);
    if (!isOldPasswordValid) {
      await logAudit(userId, 'CHANGE_PASSWORD_FAILED', 'users', userId, null, {
        ip: req.ip || null,
        user_agent: req.get('user-agent') || null,
      });
      return sendError(res, 'Password lama tidak sesuai', 400);
    }

    // Ensure new password is different from old password
    const isSamePassword = await bcrypt.compare(password_baru, user.password_hash);
    if (isSamePassword) {
      return sendError(res, 'Password baru tidak boleh sama dengan password lama', 400);
    }

    // Hash new password
    const salt = await bcrypt.genSalt(12);
    const newPasswordHash = await bcrypt.hash(password_baru, salt);

    // Update password, clear wajib_ganti_password, and increment token_version
    const newTokenVersion = user.token_version + 1;
    await pool.query(
      `UPDATE users 
       SET password_hash = ?, wajib_ganti_password = 0, token_version = ?, diubah_pada = NOW() 
       WHERE id = ?`,
      [newPasswordHash, newTokenVersion, userId]
    );

    // Generate new token with updated token_version
    const tokenPayload = {
      id: userId,
      role: req.user.role,
      token_version: newTokenVersion,
    };
    const token = generateAccessToken(tokenPayload);

    // Disconnect all pre-existing Socket.IO sessions after token_version bump
    const io = req.app.get('io');
    if (io) {
      io.in(`user:${userId}`).disconnectSockets(true);
    }

    await logAudit(userId, 'CHANGE_PASSWORD', 'users', userId, null, null);

    return sendSuccess(res, 'Password berhasil diubah', { token });
  } catch (error) {
    console.error('Change password error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * PUT /api/me/foto
 * Upload/update profile photo
 */
const changeFoto = async (req, res) => {
  try {
    const userId = req.user.id;

    // Check if file was uploaded
    if (!req.file) {
      return sendError(res, 'File foto wajib diupload', 400);
    }

    // Validate image file (jpg/png/webp, max 2MB)
    const validation = await validateImageFile(req.file.buffer, req.file.mimetype, 2);

    if (!validation.valid) {
      return sendError(res, validation.message, 400);
    }

    // Process image with sharp: auto-rotate from EXIF, resize to 400x400, strip EXIF by default
    const processedBuffer = await sharp(req.file.buffer)
      .rotate()
      .resize(400, 400, {
        fit: 'cover',
        position: 'center',
      })
      .jpeg({ quality: 85 })
      .toBuffer();

    const now = dayjs();
    const year = now.format('YYYY');
    const month = now.format('MM');
    const folder = `foto-profil/${year}/${month}`;

    // Fetch current foto_profil path for cleanup
    const [users] = await pool.query(
      'SELECT foto_profil FROM users WHERE id = ? LIMIT 1',
      [userId]
    );

    if (users.length === 0) {
      return sendError(res, 'User tidak ditemukan', 404);
    }

    const oldFotoPath = users[0].foto_profil;

    // Upload new photo to Supabase storage
    const uploadResult = await uploadFile(processedBuffer, folder, 'foto.jpg', 'image/jpeg');
    if (uploadResult.error) {
      return sendError(res, 'Gagal mengunggah foto profil', 500);
    }
    const uploadPath = uploadResult.path;

    // Update users.foto_profil with new path before deleting old file
    await pool.query(
      'UPDATE users SET foto_profil = ?, diubah_pada = NOW() WHERE id = ?',
      [uploadPath, userId]
    );

    // Delete old photo from Supabase if exists (after DB update succeeds)
    if (oldFotoPath) {
      try {
        await deleteFile(oldFotoPath);
      } catch (err) {
        console.error('Error deleting old foto:', err);
      }
    }

    // Get signed URL for the new photo
    const fotoUrl = await getSignedUrl(uploadPath);

    await logAudit(userId, 'UPDATE_FOTO_PROFIL', 'users', userId,
      { foto_profil: oldFotoPath },
      { foto_profil: uploadPath }
    );

    return sendSuccess(res, 'Foto profil berhasil diperbarui', {
      foto_profil: uploadPath,
      foto_profil_url: fotoUrl,
    });
  } catch (error) {
    console.error('Change foto error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

module.exports = {
  changePassword,
  changeFoto,
};
