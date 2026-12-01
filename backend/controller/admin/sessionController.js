const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { sesiTerbuka } = require('../../utils/attendance');
const { getNow } = require('../../utils/helpers');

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
        // Get who opened it
        const [admins] = await pool.query(
          'SELECT id, nama FROM users WHERE id = ?',
          [sesi.session.dibuka_oleh]
        );

        const dibukaPada = sesi.session.dibuka_pada;
        const now = getNow();
        const expiresAt = getNow()
          .set('year', dibukaPada.getFullYear ? dibukaPada.getFullYear() : now.year())
          .toDate();

        // Calculate remaining time in seconds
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

    // Check if there's an active session
    const [activeSessions] = await pool.query(
      'SELECT id, dibuka_pada FROM attendance_sessions WHERE lokasi_id = ? AND aktif = 1',
      [lokasi_id]
    );

    if (activeSessions.length > 0) {
      const session = activeSessions[0];
      const expireTime = new Date(session.dibuka_pada).getTime() + durasiMenit * 60 * 1000;

      if (Date.now() > expireTime) {
        // Session expired but still marked active, close it
        await pool.query(
          'UPDATE attendance_sessions SET aktif = 0, ditutup_pada = NOW() WHERE id = ?',
          [session.id]
        );
      } else {
        // Session still active
        return sendError(res, 'Sesi absensi masih aktif untuk lokasi ini', 400);
      }
    }

    // Create new session
    const [result] = await pool.query(
      `INSERT INTO attendance_sessions (lokasi_id, dibuka_oleh, dibuka_pada, aktif)
       VALUES (?, ?, NOW(), 1)`,
      [lokasi_id, req.user.id]
    );

    // Fetch the created session
    const [newSession] = await pool.query(
      `SELECT as2.id, as2.lokasi_id, as2.dibuka_oleh, as2.dibuka_pada, as2.aktif,
              u.nama AS admin_nama, l.nama AS lokasi_nama
       FROM attendance_sessions as2
       JOIN users u ON as2.dibuka_oleh = u.id
       JOIN locations l ON as2.lokasi_id = l.id
       WHERE as2.id = ?`,
      [result.insertId]
    );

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
  try {
    const { lokasi_id } = req.body;

    // Find active session for location
    const [activeSessions] = await pool.query(
      'SELECT id FROM attendance_sessions WHERE lokasi_id = ? AND aktif = 1',
      [lokasi_id]
    );

    if (activeSessions.length === 0) {
      return sendError(res, 'Tidak ada sesi aktif untuk lokasi ini', 404);
    }

    // Close the session
    await pool.query(
      'UPDATE attendance_sessions SET aktif = 0, ditutup_pada = NOW() WHERE lokasi_id = ? AND aktif = 1',
      [lokasi_id]
    );

    return sendSuccess(res, 'Sesi absensi berhasil ditutup');
  } catch (error) {
    console.error('Close session error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

module.exports = {
  getSessionStatus,
  openSession,
  closeSession,
};
