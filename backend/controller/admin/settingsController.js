const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { logAudit } = require('../../utils/audit');
const { getSignedUrl, uploadFile, deleteFile } = require('../../utils/storage');
const { validateImageFile } = require('../../utils/fileValidation');
const { dayjs } = require('../../utils/helpers');
const sharp = require('sharp');

const VALID_TIMEZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'];

const SETTING_VALIDATORS = {
  durasi_sesi_menit: (v) => { const n = parseInt(v,10); return n >= 15 && n <= 720 ? null : 'Durasi sesi harus antara 15 dan 720 menit'; },
  gps_accuracy_max_m: (v) => { const n = parseInt(v,10); return n >= 10 && n <= 500 ? null : 'Akurasi GPS harus antara 10 dan 500 meter'; },
  foto_maks_mb: (v) => { const n = parseInt(v,10); return n >= 1 && n <= 10 ? null : 'Ukuran foto harus antara 1 dan 10 MB'; },
  nama_admin_chat: (v) => { return v && v.length >= 1 && v.length <= 40 ? null : 'Nama admin chat harus 1-40 karakter'; },
  zona_waktu: (v) => { return VALID_TIMEZONES.includes(v) ? null : 'Zona waktu hanya boleh: ' + VALID_TIMEZONES.join(', '); },
};

async function getSettings(req, res) {
  try {
    const [rows] = await pool.query('SELECT kunci, nilai FROM settings');
    const settings = {};
    for (const row of rows) {
      settings[row.kunci] = row.nilai;
    }

    // Add signed URL for foto_admin_chat if exists
    if (settings.foto_admin_chat) {
      settings.foto_admin_chat_url = await getSignedUrl(settings.foto_admin_chat);
    }

    return sendSuccess(res, 'Pengaturan berhasil dimuat', settings);
  } catch (error) {
    console.error('getSettings error:', error);
    return sendError(res, 'Gagal memuat pengaturan', 500);
  }
}

async function updateSettings(req, res) {
  try {
    const updates = req.body;
    const errors = [];
    const changes = [];

    // Get current values
    const [currentRows] = await pool.query('SELECT kunci, nilai FROM settings');
    const current = {};
    currentRows.forEach((r) => { current[r.kunci] = r.nilai; });

    for (const [key, value] of Object.entries(updates)) {
      if (key === 'foto_admin_chat') continue; // handled separately

      const validator = SETTING_VALIDATORS[key];
      if (!validator) continue; // skip unknown keys

      const error = validator(value);
      if (error) {
        errors.push({ field: key, message: error });
        continue;
      }

      if (current[key] !== String(value)) {
        changes.push({ key, oldValue: current[key], newValue: String(value) });
      }
    }

    if (errors.length > 0) {
      return sendError(res, `Periksa ${errors.length} isian yang belum benar`, 422, errors);
    }

    // Apply changes
    for (const change of changes) {
      await pool.query(
        'UPDATE settings SET nilai = ? WHERE kunci = ?',
        [change.newValue, change.key]
      );
      await logAudit(req.user.id, 'ubah_pengaturan', 'settings', change.key, { nilai: change.oldValue }, { nilai: change.newValue });
    }

    return sendSuccess(res, changes.length > 0 ? 'Pengaturan berhasil disimpan' : 'Tidak ada perubahan');
  } catch (error) {
    console.error('updateSettings error:', error);
    return sendError(res, 'Gagal menyimpan pengaturan', 500);
  }
}

async function uploadFotoAdminChat(req, res) {
  try {
    if (!req.file) {
      return sendError(res, 'File tidak ditemukan', 400);
    }

    const { buffer, originalname, mimetype } = req.file;

    const validation = await validateImageFile(buffer, mimetype, 2);
    if (!validation.valid) {
      return sendError(res, validation.message, 400);
    }

    // Process image
    const processed = await sharp(buffer)
      .resize(400, 400, { fit: 'cover' })
      .removeAlpha()
      .jpeg({ quality: 85 })
      .toBuffer();

    const now = dayjs();
    const folder = `admin-chat/${now.format('YYYY')}/${now.format('MM')}`;
    const result = await uploadFile(processed, folder, 'foto.jpg', 'image/jpeg');

    if (result.error) {
      return sendError(res, 'Gagal mengunggah foto', 500);
    }

    // Delete old photo
    const [current] = await pool.query("SELECT nilai FROM settings WHERE kunci = 'foto_admin_chat'");
    if (current.length > 0 && current[0].nilai) {
      await deleteFile(current[0].nilai);
    }

    // Update setting
    await pool.query("UPDATE settings SET nilai = ? WHERE kunci = 'foto_admin_chat'", [result.path]);
    await logAudit(req.user.id, 'ubah_foto_admin_chat', 'settings', 'foto_admin_chat',
      { nilai: current[0]?.nilai || '' }, { nilai: result.path });

    const signedUrl = await getSignedUrl(result.path);
    return sendSuccess(res, 'Foto admin chat berhasil diubah', { url: signedUrl });
  } catch (error) {
    console.error('uploadFotoAdminChat error:', error);
    return sendError(res, 'Gagal mengunggah foto', 500);
  }
}

async function deleteFotoAdminChat(req, res) {
  try {
    const [current] = await pool.query("SELECT nilai FROM settings WHERE kunci = 'foto_admin_chat'");

    if (current.length > 0 && current[0].nilai) {
      await deleteFile(current[0].nilai);
    }

    await pool.query("UPDATE settings SET nilai = '' WHERE kunci = 'foto_admin_chat'");
    await logAudit(req.user.id, 'hapus_foto_admin_chat', 'settings', 'foto_admin_chat', { nilai: current[0]?.nilai || '' }, { nilai: '' });

    return sendSuccess(res, 'Foto admin chat berhasil dihapus');
  } catch (error) {
    console.error('deleteFotoAdminChat error:', error);
    return sendError(res, 'Gagal menghapus foto', 500);
  }
}

module.exports = { getSettings, updateSettings, uploadFotoAdminChat, deleteFotoAdminChat };
