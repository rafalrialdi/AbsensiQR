const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { logAudit } = require('../../utils/audit');
const { toDateStr } = require('../../utils/attendance');

/**
 * GET /api/admin/users/:id/exceptions
 * List all schedule exceptions for a user, sorted by tanggal DESC
 */
const listExceptions = async (req, res) => {
  try {
    const userId = req.params.id;

    // Verify user exists
    const [users] = await pool.query(
      'SELECT id, nama FROM users WHERE id = ?',
      [userId]
    );

    if (users.length === 0) {
      return sendError(res, 'User tidak ditemukan', 404);
    }

    const [exceptions] = await pool.query(
      `SELECT se.id, se.user_id, se.tanggal, se.tipe, se.shift_id, se.catatan,
              s.nama AS shift_nama
       FROM schedule_exceptions se
       LEFT JOIN shifts s ON se.shift_id = s.id
       WHERE se.user_id = ?
       ORDER BY se.tanggal DESC`,
      [userId]
    );

    return sendSuccess(res, 'Daftar exception berhasil diambil', {
      user: users[0],
      exceptions,
    });
  } catch (error) {
    console.error('List exceptions error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * POST /api/admin/users/:id/exceptions
 * Create a schedule exception for a user
 */
const createException = async (req, res) => {
  try {
    const userId = req.params.id;
    const { tanggal, tipe, shift_id, catatan } = req.body;

    // Verify user exists
    const [users] = await pool.query(
      'SELECT id, nama FROM users WHERE id = ?',
      [userId]
    );

    if (users.length === 0) {
      return sendError(res, 'User tidak ditemukan', 404);
    }

    // Transactional conflict check & insert
    const conn = await pool.getConnection();
    let result;
    try {
      await conn.beginTransaction();

      const [attendances] = await conn.query(
        'SELECT id FROM attendances WHERE user_id = ? AND tanggal = ? FOR UPDATE',
        [userId, tanggal]
      );
      if (attendances.length > 0) {
        await conn.rollback();
        return sendError(res, 'Tidak dapat membuat exception: sudah ada data absensi pada tanggal tersebut', 400);
      }

      const [existing] = await conn.query(
        'SELECT id FROM schedule_exceptions WHERE user_id = ? AND tanggal = ? FOR UPDATE',
        [userId, tanggal]
      );
      if (existing.length > 0) {
        await conn.rollback();
        return sendError(res, 'Exception sudah ada pada tanggal tersebut', 409);
      }

      if (shift_id) {
        const [shifts] = await conn.query('SELECT id FROM shifts WHERE id = ? AND aktif = 1 LIMIT 1', [shift_id]);
        if (shifts.length === 0) {
          await conn.rollback();
          return sendError(res, 'Shift tidak ditemukan atau tidak aktif', 400);
        }
      }

      [result] = await conn.query(
        `INSERT INTO schedule_exceptions (user_id, tanggal, tipe, shift_id, catatan)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, tanggal, tipe, shift_id || null, catatan || null]
      );

      await conn.commit();
    } catch (txErr) {
      await conn.rollback().catch(() => {});
      if (txErr.code === 'ER_DUP_ENTRY') {
        return sendError(res, 'Exception sudah ada pada tanggal tersebut', 409);
      }
      throw txErr;
    } finally {
      conn.release();
    }

    await logAudit(
      req.user.id,
      'CREATE_EXCEPTION',
      'schedule_exceptions',
      result.insertId,
      null,
      { user_id: userId, tanggal, tipe, shift_id, catatan }
    );

    return sendSuccess(res, 'Exception berhasil ditambahkan', {
      id: result.insertId,
      user_id: parseInt(userId, 10),
      tanggal,
      tipe,
      shift_id: shift_id || null,
      catatan: catatan || null,
    }, 201);
  } catch (error) {
    console.error('Create exception error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * DELETE /api/admin/users/:id/exceptions/:excId
 * Delete a schedule exception
 */
const deleteException = async (req, res) => {
  try {
    const { id: userId, excId } = req.params;

    // Verify exception exists and belongs to user
    const [exceptions] = await pool.query(
      'SELECT * FROM schedule_exceptions WHERE id = ? AND user_id = ?',
      [excId, userId]
    );

    if (exceptions.length === 0) {
      return sendError(res, 'Exception tidak ditemukan atau bukan milik user ini', 404);
    }

    await pool.query('DELETE FROM schedule_exceptions WHERE id = ?', [excId]);

    await logAudit(
      req.user.id,
      'DELETE_EXCEPTION',
      'schedule_exceptions',
      excId,
      exceptions[0],
      null
    );

    return sendSuccess(res, 'Exception berhasil dihapus');
  } catch (error) {
    console.error('Delete exception error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * POST /api/admin/users/:id/swap
 * Swap two dates: create libur on tanggal_libur, masuk on tanggal_masuk
 */
const swapSchedule = async (req, res) => {
  try {
    const userId = req.params.id;
    const { tanggal_libur, tanggal_masuk, shift_id, catatan } = req.body;

    if (tanggal_libur === tanggal_masuk) {
      return sendError(res, 'Tanggal libur dan tanggal masuk tidak boleh sama', 422);
    }

    if (shift_id) {
      const [shifts] = await pool.query('SELECT id FROM shifts WHERE id = ? LIMIT 1', [shift_id]);
      if (shifts.length === 0) {
        return sendError(res, 'Shift tidak ditemukan', 400);
      }
    }

    // Verify user exists
    const [users] = await pool.query(
      'SELECT id, nama FROM users WHERE id = ?',
      [userId]
    );

    if (users.length === 0) {
      return sendError(res, 'User tidak ditemukan', 404);
    }

    const autoCatatan = catatan
      || `Tukar jadwal: libur ${tanggal_libur} ↔ masuk ${tanggal_masuk}`;

    // Use a connection for atomic transaction (checks inside transaction with FOR UPDATE)
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [attendances] = await conn.query(
        'SELECT tanggal FROM attendances WHERE user_id = ? AND tanggal IN (?, ?) FOR UPDATE',
        [userId, tanggal_libur, tanggal_masuk]
      );
      if (attendances.length > 0) {
        await conn.rollback();
        const tanggalList = attendances.map((a) => toDateStr(a.tanggal)).join(', ');
        return sendError(
          res,
          `Tidak dapat swap: sudah ada data absensi pada tanggal ${tanggalList}`,
          400
        );
      }

      const [existingExc] = await conn.query(
        'SELECT id, tanggal FROM schedule_exceptions WHERE user_id = ? AND tanggal IN (?, ?) FOR UPDATE',
        [userId, tanggal_libur, tanggal_masuk]
      );
      if (existingExc.length > 0) {
        await conn.rollback();
        const tanggalList = existingExc.map((e) => toDateStr(e.tanggal)).join(', ');
        return sendError(
          res,
          `Sudah ada exception pada tanggal ${tanggalList}. Hapus terlebih dahulu.`,
          409
        );
      }

      // Create libur exception
      const [liburResult] = await conn.query(
        `INSERT INTO schedule_exceptions (user_id, tanggal, tipe, shift_id, catatan)
         VALUES (?, ?, 'libur', NULL, ?)`,
        [userId, tanggal_libur, autoCatatan]
      );

      // Create masuk exception
      const [masukResult] = await conn.query(
        `INSERT INTO schedule_exceptions (user_id, tanggal, tipe, shift_id, catatan)
         VALUES (?, ?, 'masuk', ?, ?)`,
        [userId, tanggal_masuk, shift_id || null, autoCatatan]
      );

      await conn.commit();

      await logAudit(
        req.user.id,
        'SWAP_SCHEDULE',
        'schedule_exceptions',
        null,
        null,
        {
          user_id: userId,
          tanggal_libur,
          tanggal_masuk,
          shift_id,
          libur_id: liburResult.insertId,
          masuk_id: masukResult.insertId,
        }
      );

      return sendSuccess(res, 'Jadwal berhasil ditukar', {
        libur: {
          id: liburResult.insertId,
          tanggal: tanggal_libur,
          tipe: 'libur',
        },
        masuk: {
          id: masukResult.insertId,
          tanggal: tanggal_masuk,
          tipe: 'masuk',
          shift_id: shift_id || null,
        },
        catatan: autoCatatan,
      }, 201);
    } catch (txError) {
      await conn.rollback();
      throw txError;
    } finally {
      conn.release();
    }
  } catch (error) {
    console.error('Swap schedule error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

module.exports = {
  listExceptions,
  createException,
  deleteException,
  swapSchedule,
};
