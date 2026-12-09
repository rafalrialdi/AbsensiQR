const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { sesiTerbuka } = require('../../utils/attendance');
const { logAudit } = require('../../utils/audit');

/**
 * GET /api/admin/session
 * Return current session status for all locations
 */
const getSessionStatus = async (req, res) => {
  try {
    // Get all active locations
    const [locations] = await pool.query(
      'SELECT id, nama, latitude, longitude, radius_meter, aktif FROM locations WHERE aktif = 1'
    );

    // Get durasi_sesi_menit from settings
    const [settings] = await pool.query(
      "SELECT nilai FROM settings WHERE kunci = 'durasi_sesi_menit'"
    );
    const durasiMenit = settings.length > 0 ? parseInt(settings[0].nilai, 10) : 180;

    const results = [];

    for (const lokasi of locations) {
      const sesi = await sesiTerbuka(lokasi.id);

      let sessionData = null;

      if (sesi.terbuka && sesi.session) {
        const [admins] = await pool.query(
          'SELECT id, nama FROM users WHERE id = ?',
          [sesi.session.dibuka_oleh]
        );

        const dibukaPada = sesi.session.dibuka_pada;
        const expireTime = new Date(dibukaPada).getTime() + durasiMenit * 60 * 1000;
        const sisaDetik = Math.max(0, Math.floor((expireTime - Date.now()) / 1000));

        sessionData = {
          id: sesi.session.id,
          dibuka_oleh: admins.length > 0 ? admins[0] : null,
          dibuka_pada: dibukaPada,
          sisa_detik: sisaDetik,
          sisa_menit: Math.ceil(sisaDetik / 60),
          durasi_menit: durasiMenit,
        };
      } else {
        const [lastRows] = await pool.query(
          `SELECT as2.id, as2.dibuka_pada, as2.ditutup_pada, as2.aktif, u.nama AS dibuka_oleh_nama
           FROM attendance_sessions as2
           LEFT JOIN users u ON as2.dibuka_oleh = u.id
           WHERE as2.lokasi_id = ?
           ORDER BY as2.id DESC
           LIMIT 1`,
          [lokasi.id]
        );
        if (lastRows.length > 0) {
          const last = lastRows[0];
          const autoClosedAt = new Date(new Date(last.dibuka_pada).getTime() + durasiMenit * 60 * 1000);
          sessionData = {
            id: last.id,
            dibuka_pada: last.dibuka_pada,
            ditutup_pada: last.ditutup_pada || autoClosedAt,
            ditutup_otomatis: !last.ditutup_pada,
            dibuka_oleh_nama: last.dibuka_oleh_nama || null,
          };
        }
      }

      results.push({
        lokasi: {
          id: lokasi.id,
          nama: lokasi.nama,
        },
        terbuka: sesi.terbuka,
        session: sessionData,
      });
    }

    return sendSuccess(res, 'Status sesi berhasil diambil', {
      durasi_sesi_menit: durasiMenit,
      locations: results,
    });
  } catch (error) {
    console.error('Get session status error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * POST /api/admin/session/open
 * Open attendance session for a location
 */
const openSession = async (req, res) => {
  try {
    const { lokasi_id } = req.body;

    // Verify location exists and is active
    const [locations] = await pool.query(
      'SELECT id, nama FROM locations WHERE id = ? AND aktif = 1',
      [lokasi_id]
    );

    if (locations.length === 0) {
      return sendError(res, 'Lokasi tidak ditemukan atau tidak aktif', 404);
    }

    // Get durasi_sesi_menit
    const [settings] = await pool.query(
      "SELECT nilai FROM settings WHERE kunci = 'durasi_sesi_menit'"
    );
    const durasiMenit = settings.length > 0 ? parseInt(settings[0].nilai, 10) : 180;

    // Use a transaction to close expired session and insert new session atomically
    const conn = await pool.getConnection();
    let insertedId;
    try {
      await conn.beginTransaction();

      const [activeSessions] = await conn.query(
        'SELECT id, dibuka_pada FROM attendance_sessions WHERE lokasi_id = ? AND aktif = 1 FOR UPDATE',
        [lokasi_id]
      );

      if (activeSessions.length > 0) {
        const session = activeSessions[0];
        const expireTime = new Date(session.dibuka_pada).getTime() + durasiMenit * 60 * 1000;

        if (Date.now() > expireTime) {
          await conn.query(
            'UPDATE attendance_sessions SET aktif = 0, ditutup_pada = NOW() WHERE id = ?',
            [session.id]
          );
        } else {
          await conn.rollback();
          return sendError(res, 'Sesi absensi masih aktif untuk lokasi ini', 400);
        }
      }

      const [result] = await conn.query(
        `INSERT INTO attendance_sessions (lokasi_id, dibuka_oleh, dibuka_pada, aktif)
         VALUES (?, ?, NOW(), 1)`,
        [lokasi_id, req.user.id]
      );
      insertedId = result.insertId;

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      if (txErr.code === 'ER_DUP_ENTRY') {
        return sendError(res, 'Sesi absensi masih aktif untuk lokasi ini', 409);
      }
      throw txErr;
    } finally {
      conn.release();
    }

    // Fetch the created session
    const [newSession] = await pool.query(
      `SELECT as2.id, as2.lokasi_id, as2.dibuka_oleh, as2.dibuka_pada, as2.aktif,
              u.nama AS admin_nama, l.nama AS lokasi_nama
       FROM attendance_sessions as2
       JOIN users u ON as2.dibuka_oleh = u.id
       JOIN locations l ON as2.lokasi_id = l.id
       WHERE as2.id = ?`,
      [insertedId]
    );

    await logAudit(req.user.id, 'BUKA_SESI', 'attendance_sessions', insertedId, null, {
      lokasi_id,
      durasi_menit: durasiMenit,
    });

    const io = req.app.get('io');
    if (io) {
      io.to('admins').emit('session:updated', {
        lokasi_id,
        terbuka: true,
        session: newSession[0],
        durasi_menit: durasiMenit,
      });
    }

    return sendSuccess(res, 'Sesi absensi berhasil dibuka', {
      session: newSession[0],
      durasi_menit: durasiMenit,
    }, 201);
  } catch (error) {
    console.error('Open session error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * POST /api/admin/session/close
 * Close attendance session for a location
 */
const closeSession = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { lokasi_id } = req.body;
    await conn.beginTransaction();

    // Lock active session for location
    const [activeSessions] = await conn.query(
      'SELECT id FROM attendance_sessions WHERE lokasi_id = ? AND aktif = 1 FOR UPDATE',
      [lokasi_id]
    );

    if (activeSessions.length === 0) {
      await conn.rollback();
      return sendError(res, 'Tidak ada sesi aktif untuk lokasi ini', 404);
    }

    const sessionId = activeSessions[0].id;
    const [updateRes] = await conn.query(
      'UPDATE attendance_sessions SET aktif = 0, ditutup_pada = NOW() WHERE id = ? AND aktif = 1',
      [sessionId]
    );

    if (updateRes.affectedRows === 0) {
      await conn.rollback();
      return sendError(res, 'Sesi sudah ditutup sebelumnya', 409);
    }

    await conn.commit();

    await logAudit(req.user.id, 'TUTUP_SESI', 'attendance_sessions', sessionId, { aktif: 1 }, { aktif: 0 });

    const io = req.app.get('io');
    if (io) {
      io.to('admins').emit('session:updated', {
        lokasi_id,
        terbuka: false,
      });
    }

    return sendSuccess(res, 'Sesi absensi berhasil ditutup');
  } catch (error) {
    await conn.rollback().catch(() => {});
    console.error('Close session error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  } finally {
    conn.release();
  }
};

module.exports = {
  getSessionStatus,
  openSession,
  closeSession,
};
