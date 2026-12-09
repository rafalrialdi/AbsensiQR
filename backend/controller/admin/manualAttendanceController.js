const path = require('path');
const sharp = require('sharp');
const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { logAudit } = require('../../utils/audit');
const { getToday, dayjs } = require('../../utils/helpers');
const { getZonaWaktu, isPesertaAbsen, toDateStr } = require('../../utils/attendance');
const { uploadFile, copyFile, deleteFile } = require('../../utils/storage');
const { validateAttachment, ALLOWED_IMAGE_TYPES, sanitizeFilename } = require('../../utils/fileValidation');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function createManualAttendance(req, res) {
  let createdFilePath = null;
  try {
    const { user_id, tanggal, shift_id, status, catatan, lampiran_path } = req.body;

    if (!catatan || catatan.trim().length === 0) {
      return sendError(res, 'Catatan alasan wajib diisi untuk absen manual', 422);
    }

    if (!['Hadir', 'Terlambat', 'Izin', 'Sakit'].includes(status)) {
      return sendError(res, 'Status tidak valid', 422);
    }

    if (Number(user_id) === Number(req.user.id)) {
      return sendError(res, 'Admin tidak dapat mencatat absen manual untuk diri sendiri', 403);
    }

    // Check user exists and is an attendance participant
    const [users] = await pool.query(
      'SELECT id, nama, aktif, tanggal_mulai, tanggal_berhenti, hari_kerja, shift_default_id FROM users WHERE id = ? AND aktif = 1',
      [user_id]
    );
    if (users.length === 0) {
      return sendError(res, 'Karyawan tidak ditemukan atau tidak aktif', 404);
    }
    const targetUser = users[0];
    if (!isPesertaAbsen(targetUser)) {
      return sendError(res, 'User ini tidak terdaftar sebagai peserta absensi', 400);
    }

    // Check active shift exists
    const [shifts] = await pool.query('SELECT id FROM shifts WHERE id = ? AND aktif = 1', [shift_id]);
    if (shifts.length === 0) {
      return sendError(res, 'Shift tidak ditemukan atau sudah dinonaktifkan', 404);
    }

    const tz = await getZonaWaktu();
    const todayStr = getToday(tz);
    const targetDate = tanggal || todayStr;
    if (!DATE_RE.test(targetDate) || !dayjs(targetDate).isValid()) {
      return sendError(res, 'Format tanggal tidak valid (YYYY-MM-DD)', 422);
    }
    if (targetDate > todayStr) {
      return sendError(res, 'Tidak dapat mencatat absen manual untuk tanggal masa depan', 422);
    }
    const mulaiStr = toDateStr(targetUser.tanggal_mulai);
    const berhentiStr = toDateStr(targetUser.tanggal_berhenti);
    if ((mulaiStr && targetDate < mulaiStr) || (berhentiStr && targetDate > berhentiStr)) {
      return sendError(res, 'Tanggal berada di luar masa kerja karyawan', 422);
    }

    // Check duplicate
    const [existing] = await pool.query(
      'SELECT id FROM attendances WHERE user_id = ? AND tanggal = ?',
      [user_id, targetDate]
    );
    if (existing.length > 0) {
      return sendError(res, `Karyawan sudah memiliki record absen pada tanggal ${targetDate}`, 409);
    }

    // Handle attachment
    let lampiranPath = null;
    let lampiranNama = null;

    if (req.file) {
      const { buffer, originalname, mimetype } = req.file;
      const validation = await validateAttachment(buffer, mimetype, originalname);
      if (!validation.valid) {
        return sendError(res, validation.message, 400);
      }

      let uploadBuffer = buffer;
      let uploadMime = validation.detectedType || mimetype;
      let uploadName = sanitizeFilename(originalname, path.extname(originalname).toLowerCase());

      if (ALLOWED_IMAGE_TYPES.includes(uploadMime)) {
        uploadBuffer = await sharp(buffer).rotate().jpeg({ quality: 85 }).toBuffer();
        uploadMime = 'image/jpeg';
        uploadName = sanitizeFilename(originalname, '.jpg');
      }

      const now = dayjs();
      const folder = `lampiran-absen/${now.format('YYYY')}/${now.format('MM')}`;
      const result = await uploadFile(uploadBuffer, folder, uploadName, uploadMime);
      if (result.error) {
        return sendError(res, 'Gagal mengunggah lampiran', 500);
      }
      lampiranPath = result.path;
      createdFilePath = result.path;
      lampiranNama = uploadName;
    } else if (lampiran_path) {
      // Copy an existing chat attachment into lampiran-absen so chat cleanup won't break it (PRD 7.4.4)
      const [owned] = await pool.query(
        `SELECT m.lampiran, m.lampiran_nama
         FROM messages m
         JOIN conversations c ON m.conversation_id = c.id
         WHERE m.lampiran = ? AND c.user_id = ?
         LIMIT 1`,
        [lampiran_path, user_id]
      );
      if (owned.length === 0) {
        return sendError(res, 'Lampiran chat tidak ditemukan untuk karyawan ini', 404);
      }
      const now = dayjs();
      const folder = `lampiran-absen/${now.format('YYYY')}/${now.format('MM')}`;
      const srcExt = path.extname(owned[0].lampiran).toLowerCase();
      const safeCopyName = sanitizeFilename(owned[0].lampiran_nama || owned[0].lampiran, srcExt);
      const copied = await copyFile(owned[0].lampiran, folder, safeCopyName);
      if (copied.error) {
        return sendError(res, 'Gagal menyalin lampiran chat', 500);
      }
      lampiranPath = copied.path;
      createdFilePath = copied.path;
      lampiranNama = owned[0].lampiran_nama ? safeCopyName : null;
    }

    // Insert record
    let result;
    try {
      [result] = await pool.query(
        `INSERT INTO attendances (user_id, tanggal, shift_id, status, sumber, dibuat_oleh, catatan, lampiran, lampiran_nama)
         VALUES (?, ?, ?, ?, 'manual', ?, ?, ?, ?)`,
        [user_id, targetDate, shift_id, status, req.user.id, catatan, lampiranPath, lampiranNama]
      );
    } catch (insertErr) {
      if (createdFilePath) {
        await deleteFile(createdFilePath).catch(() => {});
        createdFilePath = null;
      }
      if (insertErr.code === 'ER_DUP_ENTRY') {
        return sendError(res, `Karyawan sudah memiliki record absen pada tanggal ${targetDate}`, 409);
      }
      throw insertErr;
    }

    await logAudit(req.user.id, 'absen_manual', 'attendances', result.insertId, null, {
      user_id, tanggal: targetDate, status, catatan,
    });

    // Emit socket event
    const io = req.app.get('io');
    if (io) {
      io.to('admins').emit('attendance:new', {
        id: result.insertId,
        user_id,
        nama: users[0].nama,
        tanggal: targetDate,
        status,
        sumber: 'manual',
      });
    }

    return sendSuccess(res, 'Absen manual berhasil dicatat', { id: result.insertId }, 201);
  } catch (error) {
    if (createdFilePath) {
      await deleteFile(createdFilePath).catch(() => {});
    }
    console.error('createManualAttendance error:', error);
    return sendError(res, 'Gagal mencatat absen manual', 500);
  }
}

async function updateAttendance(req, res) {
  try {
    const { id } = req.params;
    const { status, catatan } = req.body;

    if (!['Hadir', 'Terlambat', 'Izin', 'Sakit'].includes(status)) {
      return sendError(res, 'Status tidak valid', 422);
    }

    if (!catatan || String(catatan).trim().length === 0) {
      return sendError(res, 'Catatan alasan wajib diisi saat mengubah status absen', 422);
    }

    const [existing] = await pool.query('SELECT * FROM attendances WHERE id = ?', [id]);
    if (existing.length === 0) {
      return sendError(res, 'Record absen tidak ditemukan', 404);
    }

    const oldData = existing[0];
    if (Number(oldData.user_id) === Number(req.user.id)) {
      return sendError(res, 'Admin tidak dapat mengubah status absen miliknya sendiri', 403);
    }

    const cleanCatatan = String(catatan).trim();
    await pool.query(
      'UPDATE attendances SET status = ?, catatan = ? WHERE id = ?',
      [status, cleanCatatan, id]
    );

    await logAudit(req.user.id, 'ubah_status_absen', 'attendances', id,
      { status: oldData.status, catatan: oldData.catatan },
      { status, catatan: cleanCatatan }
    );

    return sendSuccess(res, 'Status absen berhasil diubah');
  } catch (error) {
    console.error('updateAttendance error:', error);
    return sendError(res, 'Gagal mengubah status absen', 500);
  }
}

module.exports = { createManualAttendance, updateAttendance };
