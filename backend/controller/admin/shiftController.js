const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { logAudit } = require('../../utils/audit');

/**
 * GET /api/admin/shifts
 * List all shifts (active first, then inactive)
 */
const getShifts = async (req, res) => {
  try {
    const [shifts] = await pool.query(
      `SELECT id, nama, jam_masuk, jam_pulang, toleransi_menit, aktif, dibuat_pada
       FROM shifts
       ORDER BY aktif DESC, nama ASC`
    );

    return sendSuccess(res, 'Daftar shift berhasil diambil', { shifts });
  } catch (error) {
    console.error('Get shifts error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * POST /api/admin/shifts
 * Create a new shift
 */
const createShift = async (req, res) => {
  try {
    const { nama, jam_masuk, jam_pulang, toleransi_menit = 10 } = req.body;

    // Check unique nama
    const [existing] = await pool.query(
      'SELECT id FROM shifts WHERE nama = ? LIMIT 1',
      [nama]
    );
    if (existing.length > 0) {
      return sendError(res, 'Nama shift sudah digunakan', 409);
    }

    const [result] = await pool.query(
      `INSERT INTO shifts (nama, jam_masuk, jam_pulang, toleransi_menit)
       VALUES (?, ?, ?, ?)`,
      [nama, jam_masuk, jam_pulang, toleransi_menit]
    );

    await logAudit(req.user.id, 'CREATE_SHIFT', 'shifts', result.insertId, null, {
      nama,
      jam_masuk,
      jam_pulang,
      toleransi_menit,
    });

    return sendSuccess(res, 'Shift berhasil dibuat', { id: result.insertId }, 201);
  } catch (error) {
    console.error('Create shift error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * PUT /api/admin/shifts/:id
 * Update a shift
 */
const updateShift = async (req, res) => {
  try {
    const { id } = req.params;
    const { nama, jam_masuk, jam_pulang, toleransi_menit } = req.body;

    // Check shift exists
    const [existing] = await pool.query(
      'SELECT * FROM shifts WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) {
      return sendError(res, 'Shift tidak ditemukan', 404);
    }

    const oldShift = existing[0];

    // Check unique nama (exclude current shift)
    if (nama && nama !== oldShift.nama) {
      const [dupNama] = await pool.query(
        'SELECT id FROM shifts WHERE nama = ? AND id != ? LIMIT 1',
        [nama, id]
      );
      if (dupNama.length > 0) {
        return sendError(res, 'Nama shift sudah digunakan', 409);
      }
    }

    const updatedNama = nama !== undefined ? nama : oldShift.nama;
    const updatedJamMasuk = jam_masuk !== undefined ? jam_masuk : oldShift.jam_masuk;
    const updatedJamPulang = jam_pulang !== undefined ? jam_pulang : oldShift.jam_pulang;
    const updatedToleransi = toleransi_menit !== undefined ? toleransi_menit : oldShift.toleransi_menit;

    await pool.query(
      `UPDATE shifts SET nama = ?, jam_masuk = ?, jam_pulang = ?, toleransi_menit = ?
       WHERE id = ?`,
      [updatedNama, updatedJamMasuk, updatedJamPulang, updatedToleransi, id]
    );

    await logAudit(req.user.id, 'UPDATE_SHIFT', 'shifts', id,
      { nama: oldShift.nama, jam_masuk: oldShift.jam_masuk, jam_pulang: oldShift.jam_pulang, toleransi_menit: oldShift.toleransi_menit },
      { nama: updatedNama, jam_masuk: updatedJamMasuk, jam_pulang: updatedJamPulang, toleransi_menit: updatedToleransi }
    );

    return sendSuccess(res, 'Shift berhasil diperbarui');
  } catch (error) {
    console.error('Update shift error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * PUT /api/admin/shifts/:id/toggle
 * Toggle shift aktif. Cannot deactivate if still default shift of active users.
 */
const toggleShift = async (req, res) => {
  try {
    const { id } = req.params;

    // Check shift exists
    const [existing] = await pool.query(
      'SELECT id, nama, aktif FROM shifts WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) {
      return sendError(res, 'Shift tidak ditemukan', 404);
    }

    const shift = existing[0];

    // If deactivating, check no active users use this as default shift
    if (shift.aktif) {
      const [userCount] = await pool.query(
        'SELECT COUNT(*) AS count FROM users WHERE shift_default_id = ? AND aktif = 1',
        [id]
      );
      if (userCount[0].count > 0) {
        return sendError(
          res,
          `Tidak dapat menonaktifkan shift. Masih digunakan oleh ${userCount[0].count} user aktif.`,
          400
        );
      }
    }

    const newAktif = shift.aktif ? 0 : 1;

    await pool.query(
      'UPDATE shifts SET aktif = ? WHERE id = ?',
      [newAktif, id]
    );

    await logAudit(req.user.id, 'TOGGLE_AKTIF_SHIFT', 'shifts', id,
      { aktif: shift.aktif },
      { aktif: newAktif }
    );

    return sendSuccess(res, `Shift berhasil ${newAktif ? 'diaktifkan' : 'dinonaktifkan'}`, {
      aktif: newAktif,
    });
  } catch (error) {
    console.error('Toggle shift error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

module.exports = {
  getShifts,
  createShift,
  updateShift,
  toggleShift,
};
