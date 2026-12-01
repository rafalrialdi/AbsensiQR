const pool = require('../config/database');
const { dayjs, DEFAULT_TZ, getToday } = require('./helpers');

/**
 * Check if a user is "peserta absen" (participant in attendance)
 * Must be active, have tanggal_mulai and hari_kerja filled
 */
function isPesertaAbsen(user) {
  return (
    user.aktif === 1 &&
    user.tanggal_mulai !== null &&
    user.hari_kerja !== null &&
    (Array.isArray(user.hari_kerja) ? user.hari_kerja.length > 0 : true)
  );
}

/**
 * Check if a user is scheduled on a given date
 * Priority: schedule_exceptions > holidays > users.hari_kerja
 * Returns: { terjadwal: boolean, shiftId: number|null, reason: string }
 */
async function terjadwal(userId, tanggal, userHariKerja, shiftDefaultId) {
  // 1. Check schedule_exceptions
  const [exceptions] = await pool.query(
    'SELECT tipe, shift_id FROM schedule_exceptions WHERE user_id = ? AND tanggal = ?',
    [userId, tanggal]
  );

  if (exceptions.length > 0) {
    const exc = exceptions[0];
    if (exc.tipe === 'masuk') {
      return {
        terjadwal: true,
        shiftId: exc.shift_id || shiftDefaultId,
        reason: 'exception_masuk',
      };
    }
    return { terjadwal: false, shiftId: null, reason: 'exception_libur' };
  }

  // 2. Check holidays
  const [holidays] = await pool.query(
    'SELECT id FROM holidays WHERE tanggal = ?',
    [tanggal]
  );

  if (holidays.length > 0) {
    return { terjadwal: false, shiftId: null, reason: 'holiday' };
  }

  // 3. Check hari_kerja pattern
  const hariKerja = typeof userHariKerja === 'string'
    ? JSON.parse(userHariKerja)
    : userHariKerja;

  if (!Array.isArray(hariKerja)) {
    return { terjadwal: false, shiftId: null, reason: 'no_schedule' };
  }

  const dayOfWeek = dayjs(tanggal).isoWeekday(); // 1=Monday...7=Sunday
  if (hariKerja.includes(dayOfWeek)) {
    return { terjadwal: true, shiftId: shiftDefaultId, reason: 'hari_kerja' };
  }

  return { terjadwal: false, shiftId: null, reason: 'not_workday' };
}

/**
 * Determine status for a user on a given date
 * Returns: 'Hadir' | 'Terlambat' | 'Izin' | 'Sakit' | 'Alpha' | 'Belum absen' | 'Libur' | null
 */
async function statusHarian(user, tanggal, tz = DEFAULT_TZ) {
  const today = getToday(tz);

  // Before tanggal_mulai
  if (user.tanggal_mulai && tanggal < user.tanggal_mulai) {
    return { status: null, reason: 'before_start' };
  }

  // After tanggal_berhenti
  if (user.tanggal_berhenti && tanggal > user.tanggal_berhenti) {
    return { status: null, reason: 'after_end' };
  }

  // Check if attendance record exists
  const [records] = await pool.query(
    'SELECT status FROM attendances WHERE user_id = ? AND tanggal = ?',
    [user.id, tanggal]
  );

  if (records.length > 0) {
    return { status: records[0].status, reason: 'record' };
  }

  // Check if scheduled
  const hariKerja = typeof user.hari_kerja === 'string'
    ? JSON.parse(user.hari_kerja)
    : user.hari_kerja;

  const jadwal = await terjadwal(user.id, tanggal, hariKerja, user.shift_default_id);

  if (!jadwal.terjadwal) {
    return { status: 'Libur', reason: jadwal.reason };
  }

  // Scheduled but no record
  if (tanggal === today) {
    return { status: 'Belum absen', reason: 'today_no_record' };
  }

  if (tanggal < today) {
    return { status: 'Alpha', reason: 'past_no_record' };
  }

  // Future date
  return { status: null, reason: 'future' };
}

/**
 * Check if attendance session is open for a location
 */
async function sesiTerbuka(lokasiId) {
  // Get durasi_sesi_menit from settings
  const [settings] = await pool.query(
    "SELECT nilai FROM settings WHERE kunci = 'durasi_sesi_menit'"
  );
  const durasiMenit = settings.length > 0 ? parseInt(settings[0].nilai, 10) : 180;

  const [sessions] = await pool.query(
    `SELECT id, dibuka_pada, dibuka_oleh
     FROM attendance_sessions
     WHERE lokasi_id = ?
       AND aktif = 1
       AND NOW() <= DATE_ADD(dibuka_pada, INTERVAL ? MINUTE)
     LIMIT 1`,
    [lokasiId, durasiMenit]
  );

  if (sessions.length > 0) {
    return { terbuka: true, session: sessions[0], durasiMenit };
  }

  return { terbuka: false, session: null, durasiMenit };
}

/**
 * Determine attendance status (Hadir/Terlambat) based on scan time and shift
 */
function hitungStatus(waktuScan, jamMasuk, toleransiMenit) {
  const scanTime = dayjs(waktuScan);
  const [h, m, s] = jamMasuk.split(':').map(Number);

  // Build the shift start time on the same date as scan
  let shiftStart = scanTime.hour(h).minute(m).second(s || 0);

  // Handle night shift (jam_masuk > 20:00, scan might be after midnight)
  // If scan is very early morning and shift starts late night, adjust
  if (h >= 20 && scanTime.hour() < 12) {
    shiftStart = shiftStart.subtract(1, 'day');
  }

  const batasWaktu = shiftStart.add(toleransiMenit, 'minute');

  if (scanTime.isAfter(batasWaktu)) {
    return 'Terlambat';
  }
  return 'Hadir';
}

module.exports = {
  isPesertaAbsen,
  terjadwal,
  statusHarian,
  sesiTerbuka,
  hitungStatus,
};
