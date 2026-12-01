const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { getToday, dayjs, DEFAULT_TZ } = require('../../utils/helpers');
const { terjadwal, sesiTerbuka, isPesertaAbsen } = require('../../utils/attendance');
const { getSignedUrls } = require('../../utils/storage');

async function getDashboard(req, res) {
  try {
    const today = getToday();
    const { page: pageStr, limit: limitStr } = req.query;
    const page = parseInt(pageStr, 10) || 1;
    const limit = parseInt(limitStr, 10) || 10;
    const offset = (page - 1) * limit;

    // Get all peserta absen (active users with schedule)
    const [allUsers] = await pool.query(
      `SELECT id, nama, nip_email, role, aktif, foto_profil,
              tanggal_mulai, tanggal_berhenti, hari_kerja, shift_default_id
       FROM users
       WHERE aktif = 1
         AND tanggal_mulai IS NOT NULL
         AND hari_kerja IS NOT NULL`
    );

    // Filter: only users scheduled today
    const scheduledUsers = [];
    for (const user of allUsers) {
      if (!isPesertaAbsen(user)) continue;
      if (user.tanggal_mulai && today < user.tanggal_mulai) continue;
      if (user.tanggal_berhenti && today > user.tanggal_berhenti) continue;

      const hariKerja = typeof user.hari_kerja === 'string' ? JSON.parse(user.hari_kerja) : user.hari_kerja;
      const jadwal = await terjadwal(user.id, today, hariKerja, user.shift_default_id);
      if (jadwal.terjadwal) {
        scheduledUsers.push(user);
      }
    }

    const totalScheduled = scheduledUsers.length;

    // Get today's attendance records
    const [todayAttendances] = await pool.query(
      `SELECT a.*, u.nama, u.nip_email, u.foto_profil, s.nama as shift_nama
       FROM attendances a
       JOIN users u ON a.user_id = u.id
       JOIN shifts s ON a.shift_id = s.id
       WHERE a.tanggal = ?
       ORDER BY a.dibuat_pada DESC`,
      [today]
    );

    // Count by status
    let hadir = 0, terlambat = 0, izinSakit = 0;
    const attendedUserIds = new Set();
    for (const att of todayAttendances) {
      attendedUserIds.add(att.user_id);
      if (att.status === 'Hadir') hadir++;
      else if (att.status === 'Terlambat') terlambat++;
      else if (att.status === 'Izin' || att.status === 'Sakit') izinSakit++;
    }

    // Belum absen = scheduled but no record
    const belumAbsenUsers = scheduledUsers.filter((u) => !attendedUserIds.has(u.id));
    const totalBelumAbsen = belumAbsenUsers.length;

    // Paginate belum absen
    const paginatedBelumAbsen = belumAbsenUsers.slice(offset, offset + limit);

    // Get signed URLs
    const fotoPaths = [
      ...todayAttendances.filter((a) => a.foto_profil).map((a) => a.foto_profil),
      ...todayAttendances.filter((a) => a.foto_lokasi).map((a) => a.foto_lokasi),
      ...paginatedBelumAbsen.filter((u) => u.foto_profil).map((u) => u.foto_profil),
    ];
    const signedUrls = await getSignedUrls(fotoPaths);

    // Get session status
    const [locations] = await pool.query('SELECT id, nama FROM locations WHERE aktif = 1');
    const sessionStatus = [];
    for (const loc of locations) {
      const sesi = await sesiTerbuka(loc.id);
      sessionStatus.push({
        lokasi_id: loc.id,
        lokasi_nama: loc.nama,
        ...sesi,
      });
    }

    return sendSuccess(res, 'Dashboard berhasil dimuat', {
      ringkasan: {
        total_terjadwal: totalScheduled,
        hadir,
        terlambat,
        izin_sakit: izinSakit,
        belum_absen: totalBelumAbsen,
      },
      sesi: sessionStatus,
      absen_masuk: todayAttendances.map((a) => ({
        id: a.id,
        user_id: a.user_id,
        nama: a.nama,
        nip_email: a.nip_email,
        foto_profil: a.foto_profil ? (signedUrls[a.foto_profil] || null) : null,
        shift_nama: a.shift_nama,
        waktu_scan: a.waktu_scan,
        status: a.status,
        sumber: a.sumber,
        foto_lokasi: a.foto_lokasi ? (signedUrls[a.foto_lokasi] || null) : null,
        dibuat_pada: a.dibuat_pada,
      })),
      belum_absen: {
        data: paginatedBelumAbsen.map((u) => ({
          id: u.id,
          nama: u.nama,
          nip_email: u.nip_email,
          foto_profil: u.foto_profil ? (signedUrls[u.foto_profil] || null) : null,
          shift_default_id: u.shift_default_id,
        })),
        total: totalBelumAbsen,
        page,
        limit,
        total_pages: Math.ceil(totalBelumAbsen / limit),
      },
    });
  } catch (error) {
    console.error('getDashboard error:', error);
    return sendError(res, 'Gagal memuat dashboard', 500);
  }
}

module.exports = { getDashboard };
