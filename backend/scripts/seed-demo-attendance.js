/**
 * Seed data absensi demo yang saling berkaitan.
 *
 * Data ditulis ke tabel `attendances` (bukan data khusus dashboard), sehingga
 * angka di Dashboard, grafik, Rekap, dan detail karyawan berasal dari sumber
 * yang sama dan konsisten.
 *
 * Aturan:
 * - Hanya untuk peserta absen (aktif + tanggal_mulai + hari_kerja).
 * - Menghormati hari kerja, hari libur (tabel holidays), dan schedule_exceptions.
 * - Record yang sudah ada TIDAK ditimpa (idempoten, aman dijalankan berulang).
 * - Nilai deterministik dari hash(user, tanggal) supaya hasilnya stabil.
 *
 * Jalankan: npm run seed:attendance
 */
const pool = require('../config/database');
const { dayjs } = require('../utils/helpers');
const {
  isPesertaAbsen,
  buildJadwalContext,
  jadwalUntuk,
  toDateStr,
  parseHariKerja,
} = require('../utils/attendance');

const HARI_KE_BELAKANG = 15; // 14 hari tren + hari ini

/** Hash deterministik sederhana (FNV-1a) → 0..99. */
function hashPersen(teks) {
  let h = 0x811c9dc5;
  for (let i = 0; i < teks.length; i++) {
    h ^= teks.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 100;
}

/** Status hari ini dibuat eksplisit supaya donut menampilkan kelima segmen
 *  dan akun demo (id 2 Andi & id 7 Rani) tetap berstatus "Belum absen" untuk demo scan. */
const STATUS_HARI_INI = {
  8: 'Hadir',
  9: 'Hadir',
  10: 'Hadir',
  11: 'Hadir',
  12: 'Hadir',
  13: 'Hadir',
  14: 'Terlambat',
  15: 'Terlambat',
  16: 'Izin',
  17: 'Sakit',
  // id 2, 7, 18, 23 sengaja tanpa record → "Belum absen"
};

function statusUntuk(userId, tanggal, isToday) {
  if (isToday) return STATUS_HARI_INI[userId] || null;
  if (tanggal === '2026-12-05' && (userId === 2 || userId === 7)) return null; // Alpha demo tgl 5

  const r = hashPersen(`${userId}_${tanggal}`);
  if (r < 78) return 'Hadir';
  if (r < 90) return 'Terlambat';
  if (r < 93) return 'Izin';
  if (r < 95) return 'Sakit';
  return null; // Alpha: terjadwal tanpa record
}

/** Waktu scan realistis terhadap jam masuk shift (disimpan sebagai UTC). */
function waktuScanUntuk(tanggal, shift, status, userId) {
  if (!shift || (status !== 'Hadir' && status !== 'Terlambat')) return null;

  const [jam, menit] = String(shift.jam_masuk).split(':').map(Number);
  const toleransi = Number(shift.toleransi_menit) || 0;
  const acak = hashPersen(`${userId}_${tanggal}_scan`);

  // Hadir: sekitar jam masuk (boleh sedikit sebelum / setelah, masih dalam toleransi).
  // Terlambat: melewati batas toleransi.
  const geser =
    status === 'Hadir' ? (acak % Math.max(1, toleransi + 6)) - 12 : toleransi + 5 + (acak % 35);

  return dayjs
    .tz(`${tanggal} 00:00:00`, 'Asia/Jakarta')
    .hour(jam)
    .minute(menit)
    .second(0)
    .add(geser, 'minute')
    .utc()
    .format('YYYY-MM-DD HH:mm:ss');
}

async function seed() {
  const [todayRow] = await pool.query('SELECT CURDATE() d');
  const today = dayjs(todayRow[0].d).format('YYYY-MM-DD');

  const tanggalList = [];
  for (let i = HARI_KE_BELAKANG - 1; i >= 0; i--) {
    tanggalList.push(dayjs(today).subtract(i, 'day').format('YYYY-MM-DD'));
  }
  const awal = tanggalList[0];

  // 1) Peserta absen
  const [users] = await pool.query(
    `SELECT id, nama, aktif, tanggal_mulai, tanggal_berhenti, hari_kerja, shift_default_id
     FROM users
     WHERE aktif = 1 AND tanggal_mulai IS NOT NULL AND hari_kerja IS NOT NULL
     ORDER BY id`
  );
  const peserta = users.filter(isPesertaAbsen);

  // 2) Shift
  const [shifts] = await pool.query('SELECT id, nama, jam_masuk, toleransi_menit FROM shifts');
  const shiftMap = new Map(shifts.map((s) => [s.id, s]));

  // 3) Lokasi untuk kolom lokasi_id (opsional, dipakai tampilan Rekap)
  const [lokasi] = await pool.query('SELECT id FROM locations ORDER BY id LIMIT 1');
  const lokasiId = lokasi[0]?.id ?? null;

  // 4) Konteks jadwal + record yang sudah ada
  const [attendances] = await pool.query(
    'SELECT user_id, tanggal, status FROM attendances WHERE tanggal >= ? AND tanggal <= ?',
    [awal, today]
  );
  const [holidays] = await pool.query(
    'SELECT tanggal FROM holidays WHERE tanggal >= ? AND tanggal <= ?',
    [awal, today]
  );
  const [exceptions] = await pool.query(
    'SELECT user_id, tanggal, tipe, shift_id FROM schedule_exceptions WHERE tanggal >= ? AND tanggal <= ?',
    [awal, today]
  );
  const context = buildJadwalContext({ attendances, holidays, exceptions });

  const sudahAda = new Set(
    attendances.map((row) => `${row.user_id}_${toDateStr(row.tanggal)}`)
  );

  // 5) Susun baris yang akan dimasukkan
  const baris = [];
  const rekapHarian = [];

  for (const tanggal of tanggalList) {
    const isToday = tanggal === today;
    let terjadwal = 0;
    let hadir = 0;
    let terlambat = 0;
    let izin = 0;
    let sakit = 0;
    let alpha = 0;

    for (const user of peserta) {
      const mulai = toDateStr(user.tanggal_mulai);
      const berhenti = toDateStr(user.tanggal_berhenti);
      if (mulai && tanggal < mulai) continue;
      if (berhenti && tanggal > berhenti) continue;

      const hariKerja = parseHariKerja(user.hari_kerja);
      const jadwal = jadwalUntuk(
        user.id,
        tanggal,
        hariKerja,
        user.shift_default_id,
        context
      );
      if (!jadwal.terjadwal) continue;
      terjadwal++;

      const kunci = `${user.id}_${tanggal}`;
      if (sudahAda.has(kunci)) {
        // Hitung ulang statistik dari record yang sudah ada.
        const status = context.attendanceMap.get(kunci);
        if (status === 'Hadir') hadir++;
        else if (status === 'Terlambat') terlambat++;
        else if (status === 'Izin') izin++;
        else if (status === 'Sakit') sakit++;
        else if (!isToday) alpha++;
        continue;
      }

      const status = statusUntuk(user.id, tanggal, isToday);
      if (!status) {
        // Alpha (hari lampau) / belum absen (hari ini): tidak ada record.
        if (!isToday) alpha++;
        continue;
      }

      const shiftId = jadwal.shiftId || user.shift_default_id || shifts[0]?.id || 1;
      const shift = shiftMap.get(shiftId);

      baris.push([
        user.id,
        tanggal,
        shiftId,
        status,
        lokasiId,
        waktuScanUntuk(tanggal, shift, status, user.id),
        status === 'Hadir' || status === 'Terlambat' ? 'scan' : 'manual',
        status === 'Izin' || status === 'Sakit' ? 'Keterangan karyawan (demo)' : null,
      ]);

      if (status === 'Hadir') hadir++;
      else if (status === 'Terlambat') terlambat++;
      else if (status === 'Izin') izin++;
      else if (status === 'Sakit') sakit++;
    }

    rekapHarian.push({ tanggal, terjadwal, hadir, terlambat, izin, sakit, alpha });
  }

  // 6) Insert sekaligus (abaikan bila sudah ada karena unique user_id+tanggal)
  if (baris.length > 0) {
    await pool.query(
      `INSERT IGNORE INTO attendances
         (user_id, tanggal, shift_id, status, lokasi_id, waktu_scan, sumber, catatan)
       VALUES ?`,
      [baris]
    );
  }

  console.log(`Peserta absen : ${peserta.length}`);
  console.log(`Rentang       : ${awal} .. ${today}`);
  console.log(`Baris baru    : ${baris.length}`);
  console.log('');
  console.log('tanggal     terjadwal  hadir  terlambat  izin  sakit  alpha  %hadir');
  for (const r of rekapHarian) {
    const persen = r.terjadwal
      ? Math.round(((r.hadir + r.terlambat) / r.terjadwal) * 100)
      : 0;
    console.log(
      `${r.tanggal}  ${String(r.terjadwal).padStart(9)}  ${String(r.hadir).padStart(5)}  ` +
        `${String(r.terlambat).padStart(9)}  ${String(r.izin).padStart(4)}  ` +
        `${String(r.sakit).padStart(5)}  ${String(r.alpha).padStart(5)}  ${String(persen).padStart(5)}%`
    );
  }
}

seed()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('seed attendance gagal:', error);
    process.exit(1);
  });
