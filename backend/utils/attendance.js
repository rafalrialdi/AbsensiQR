const pool = require('../config/database');
const { dayjs, DEFAULT_TZ, getToday } = require('./helpers');

let zonaWaktuCache = { value: null, expiresAt: 0 };

function invalidateZonaWaktuCache() {
  zonaWaktuCache = { value: null, expiresAt: 0 };
}

/**
 * Ambil zona waktu aktif dari tabel settings (default Asia/Jakarta).
 * Dicache singkat (10 detik) agar tidak menambah round-trip DB di setiap request;
 * langsung di-invalidate saat admin mengubah pengaturan.
 */
async function getZonaWaktu() {
  const now = Date.now();
  if (zonaWaktuCache.value && now < zonaWaktuCache.expiresAt) {
    return zonaWaktuCache.value;
  }
  try {
    const [rows] = await pool.query(
      "SELECT nilai FROM settings WHERE kunci = 'zona_waktu' LIMIT 1"
    );
    const tz = rows[0]?.nilai || DEFAULT_TZ;
    zonaWaktuCache = { value: tz, expiresAt: now + 10000 };
    return tz;
  } catch {
    return DEFAULT_TZ;
  }
}

/**
 * Check if a user is "peserta absen" (participant in attendance)
 * Must be active, have tanggal_mulai and non-empty hari_kerja filled
 */
function isPesertaAbsen(user) {
  const hariKerja = parseHariKerja(user.hari_kerja);
  return (
    user.aktif === 1 &&
    user.tanggal_mulai !== null &&
    Array.isArray(hariKerja) &&
    hariKerja.length > 0
  );
}

/**
 * Normalisasi nilai tanggal (Date dari mysql2 atau string) menjadi YYYY-MM-DD.
 * Perbandingan tanggal selalu dilakukan sebagai string agar tidak bergantung timezone.
 */
function toDateStr(value) {
  if (!value) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  return dayjs.utc(value).format('YYYY-MM-DD');
}

function parseHariKerja(hariKerja) {
  if (Array.isArray(hariKerja)) return hariKerja;
  if (typeof hariKerja === 'string') {
    try {
      const parsed = JSON.parse(hariKerja);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Context jadwal untuk banyak tanggal sekaligus.
 * Semua data diambil lewat query besar di luar, lalu di-index di sini
 * supaya penentuan status tidak perlu query per hari / per karyawan.
 */
function buildJadwalContext({ attendances = [], holidays = [], exceptions = [] } = {}) {
  const attendanceMap = new Map();
  for (const row of attendances) {
    attendanceMap.set(`${row.user_id}_${toDateStr(row.tanggal)}`, row.status);
  }

  const holidaySet = new Set(holidays.map((row) => toDateStr(row.tanggal)));

  const exceptionMap = new Map();
  for (const row of exceptions) {
    exceptionMap.set(`${row.user_id}_${toDateStr(row.tanggal)}`, row);
  }

  return { attendanceMap, holidaySet, exceptionMap };
}

/**
 * Versi murni dari `terjadwal` — menerima context yang sudah dimuat.
 * Priority: schedule_exceptions > holidays > users.hari_kerja
 * Returns: { terjadwal: boolean, shiftId: number|null, reason: string }
 */
function jadwalUntuk(userId, tanggal, userHariKerja, shiftDefaultId, context) {
  const date = toDateStr(tanggal);

  // 1. Check schedule_exceptions
  const exception = context.exceptionMap.get(`${userId}_${date}`);
  if (exception) {
    if (exception.tipe === 'masuk') {
      return {
        terjadwal: true,
        shiftId: exception.shift_id || shiftDefaultId || null,
        reason: 'exception_masuk',
      };
    }
    return { terjadwal: false, shiftId: null, reason: 'exception_libur' };
  }

  // 2. Check holidays
  if (context.holidaySet.has(date)) {
    return { terjadwal: false, shiftId: null, reason: 'holiday' };
  }

  // 3. Check hari_kerja pattern
  const hariKerja = parseHariKerja(userHariKerja);
  if (!Array.isArray(hariKerja)) {
    return { terjadwal: false, shiftId: null, reason: 'no_schedule' };
  }

  const dayOfWeek = dayjs(date).isoWeekday(); // 1=Monday...7=Sunday
  if (hariKerja.includes(dayOfWeek)) {
    return { terjadwal: true, shiftId: shiftDefaultId || null, reason: 'hari_kerja' };
  }

  return { terjadwal: false, shiftId: null, reason: 'not_workday' };
}

/**
 * Versi murni dari `statusHarian` — menerima context yang sudah dimuat.
 * Returns: { status: 'Hadir'|'Terlambat'|'Izin'|'Sakit'|'Alpha'|'Belum absen'|'Libur'|null, reason }
 */
function resolveStatusHarian(user, tanggal, context, today = getToday()) {
  const date = toDateStr(tanggal);
  const tanggalMulai = toDateStr(user.tanggal_mulai);
  const tanggalBerhenti = toDateStr(user.tanggal_berhenti);

  // Before tanggal_mulai
  if (tanggalMulai && date < tanggalMulai) {
    return { status: null, reason: 'before_start' };
  }

  // After tanggal_berhenti
  if (tanggalBerhenti && date > tanggalBerhenti) {
    return { status: null, reason: 'after_end' };
  }

  // Check if attendance record exists
  const record = context.attendanceMap.get(`${user.id}_${date}`);
  if (record) {
    return { status: record, reason: 'record' };
  }

  // Check if scheduled
  const jadwal = jadwalUntuk(user.id, date, user.hari_kerja, user.shift_default_id, context);

  if (!jadwal.terjadwal) {
    if (jadwal.reason === 'no_schedule') {
      return { status: null, reason: 'no_schedule' };
    }
    return { status: 'Libur', reason: jadwal.reason };
  }

  // Scheduled but no record
  if (date === today) {
    return { status: 'Belum absen', reason: 'today_no_record' };
  }

  if (date < today) {
    return { status: 'Alpha', reason: 'past_no_record' };
  }

  // Future date
  return { status: null, reason: 'future' };
}

/**
 * Muat data jadwal untuk satu rentang tanggal (dipakai statusHarian/terjadwal).
 */
async function loadJadwalContext({ userIds = null, start, end }) {
  const userFilter = Array.isArray(userIds) && userIds.length > 0
    ? ` AND user_id IN (${userIds.map(() => '?').join(',')})`
    : '';
  const userParams = Array.isArray(userIds) && userIds.length > 0 ? userIds : [];

  const [[attendances], [holidays], [exceptions]] = await Promise.all([
    pool.query(
      `SELECT user_id, tanggal, status FROM attendances WHERE tanggal >= ? AND tanggal <= ?${userFilter}`,
      [start, end, ...userParams]
    ),
    pool.query(
      'SELECT tanggal FROM holidays WHERE tanggal >= ? AND tanggal <= ?',
      [start, end]
    ),
    pool.query(
      `SELECT user_id, tanggal, tipe, shift_id FROM schedule_exceptions WHERE tanggal >= ? AND tanggal <= ?${userFilter}`,
      [start, end, ...userParams]
    ),
  ]);

  return buildJadwalContext({ attendances, holidays, exceptions });
}

/**
 * Check if a user is scheduled on a given date
 * Priority: schedule_exceptions > holidays > users.hari_kerja
 * Returns: { terjadwal: boolean, shiftId: number|null, reason: string }
 */
async function terjadwal(userId, tanggal, userHariKerja, shiftDefaultId) {
  const date = toDateStr(tanggal);
  const context = await loadJadwalContext({ userIds: [userId], start: date, end: date });
  return jadwalUntuk(userId, date, userHariKerja, shiftDefaultId, context);
}

/**
 * Determine status for a user on a given date
 * Returns: 'Hadir' | 'Terlambat' | 'Izin' | 'Sakit' | 'Alpha' | 'Belum absen' | 'Libur' | null
 */
async function statusHarian(user, tanggal, tz = DEFAULT_TZ) {
  const date = toDateStr(tanggal);
  const today = getToday(tz);
  const context = await loadJadwalContext({ userIds: [user.id], start: date, end: date });
  return resolveStatusHarian(user, date, context, today);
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
  getZonaWaktu,
  invalidateZonaWaktuCache,
  isPesertaAbsen,
  terjadwal,
  statusHarian,
  sesiTerbuka,
  hitungStatus,
  // Versi murni + helper context, dipakai endpoint grafik dashboard
  toDateStr,
  parseHariKerja,
  buildJadwalContext,
  jadwalUntuk,
  resolveStatusHarian,
  loadJadwalContext,
};
