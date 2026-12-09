const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { getToday, dayjs } = require('../../utils/helpers');
const {
  getZonaWaktu,
  isPesertaAbsen,
  toDateStr,
  buildJadwalContext,
  resolveStatusHarian,
  jadwalUntuk,
  loadJadwalContext,
} = require('../../utils/attendance');
const { getSignedUrls } = require('../../utils/storage');

const TREN_HARI = 14;
const BULAN_INI_TOPN = 5;

async function getDashboard(req, res) {
  try {
    const tz = await getZonaWaktu();
    const today = getToday(tz);
    const { page: pageStr, limit: limitStr } = req.query;
    const page = Math.max(1, parseInt(pageStr, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(limitStr, 10) || 10));
    const offset = (page - 1) * limit;

    // Jalankan query utama secara paralel untuk mengurangi latensi round-trip DB
    const [[allUsers], context, [todayAttendances], [locations], [durasiRows]] = await Promise.all([
      pool.query(
        `SELECT id, nama, nip_email, role, aktif, foto_profil,
                tanggal_mulai, tanggal_berhenti, hari_kerja, shift_default_id
         FROM users
         WHERE aktif = 1
           AND tanggal_mulai IS NOT NULL
           AND hari_kerja IS NOT NULL`
      ),
      loadJadwalContext({ start: today, end: today }),
      pool.query(
        `SELECT a.*, u.nama, u.nip_email, u.foto_profil, s.nama as shift_nama
         FROM attendances a
         JOIN users u ON a.user_id = u.id
         JOIN shifts s ON a.shift_id = s.id
         WHERE a.tanggal = ?
         ORDER BY a.dibuat_pada DESC`,
        [today]
      ),
      pool.query('SELECT id, nama FROM locations WHERE aktif = 1'),
      pool.query("SELECT nilai FROM settings WHERE kunci = 'durasi_sesi_menit' LIMIT 1"),
    ]);

    // Filter: only users scheduled today & participant set
    const pesertaIds = new Set();
    const scheduledUsers = [];
    for (const user of allUsers) {
      if (!isPesertaAbsen(user)) continue;
      pesertaIds.add(user.id);
      const mulai = toDateStr(user.tanggal_mulai);
      const berhenti = toDateStr(user.tanggal_berhenti);
      if (mulai && today < mulai) continue;
      if (berhenti && today > berhenti) continue;

      const jadwal = jadwalUntuk(user.id, today, user.hari_kerja, user.shift_default_id, context);
      if (jadwal.terjadwal) {
        scheduledUsers.push(user);
      }
    }

    const totalScheduled = scheduledUsers.length;
    const participantTodayAttendances = todayAttendances.filter((att) => pesertaIds.has(att.user_id));

    // Count by status (participants only, consistent with totalScheduled)
    let hadir = 0, terlambat = 0, izinSakit = 0;
    const attendedUserIds = new Set();
    for (const att of participantTodayAttendances) {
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

    // Get signed URLs & active sessions in parallel
    const fotoPaths = [
      ...todayAttendances.filter((a) => a.foto_profil).map((a) => a.foto_profil),
      ...todayAttendances.filter((a) => a.foto_lokasi).map((a) => a.foto_lokasi),
      ...paginatedBelumAbsen.filter((u) => u.foto_profil).map((u) => u.foto_profil),
    ];
    const durasiMenit = durasiRows.length > 0 ? parseInt(durasiRows[0].nilai, 10) : 180;
    const locIds = locations.map((l) => l.id);

    const [signedUrls, openSessions] = await Promise.all([
      getSignedUrls(fotoPaths),
      locIds.length > 0
        ? pool
            .query(
              `SELECT id, lokasi_id, dibuka_pada, dibuka_oleh
               FROM attendance_sessions
               WHERE lokasi_id IN (${locIds.map(() => '?').join(',')})
                 AND aktif = 1
                 AND NOW() <= DATE_ADD(dibuka_pada, INTERVAL ? MINUTE)`,
              [...locIds, durasiMenit]
            )
            .then(([rows]) => rows)
        : Promise.resolve([]),
    ]);

    const sessionByLoc = new Map(openSessions.map((s) => [s.lokasi_id, s]));
    const sessionStatus = locations.map((loc) => {
      const s = sessionByLoc.get(loc.id) || null;
      return {
        lokasi_id: loc.id,
        lokasi_nama: loc.nama,
        terbuka: Boolean(s),
        session: s,
        durasiMenit,
      };
    });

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

/**
 * GET /api/admin/dashboard/grafik
 * Data untuk tiga grafik dashboard: tren 14 hari, status hari ini, dan
 * pelanggaran (Terlambat + Alpha) bulan berjalan.
 *
 * Semua data diambil lewat query besar per tabel lalu dikelompokkan di Node
 * (tanpa query per hari / per karyawan). Penentuan status memakai helper murni
 * `resolveStatusHarian`/`jadwalUntuk` yang sama dengan `statusHarian`/`terjadwal`
 * sehingga angkanya konsisten dengan kartu angka dan Rekap.
 */
async function getDashboardGrafik(req, res) {
  try {
    const tz = await getZonaWaktu();
    const today = getToday(tz);
    const yesterday = dayjs(today).subtract(1, 'day').format('YYYY-MM-DD');

    const tanggalTren = [];
    for (let i = TREN_HARI - 1; i >= 0; i--) {
      tanggalTren.push(dayjs(yesterday).subtract(i, 'day').format('YYYY-MM-DD'));
    }

    const awalBulan = dayjs(today).startOf('month').format('YYYY-MM-DD');
    // Rentang "bulan ini" disamakan dengan Rekap Ringkasan: seluruh bulan
    // berjalan. Rekap menghitung record apa pun yang ada di bulan itu, jadi
    // batasnya harus sama supaya angka kedua halaman identik.
    const akhirBulanIni = dayjs(today).endOf('month').format('YYYY-MM-DD');

    // Satu rentang besar untuk semua kebutuhan (tren + bulan ini + hari ini).
    const rangeStart = awalBulan < tanggalTren[0] ? awalBulan : tanggalTren[0];
    const rangeEnd = today;

    // 1) & 2) Jalankan query besar secara paralel (users, attendances, holidays, exceptions)
    const [[users], [attendances], [holidays], [exceptions]] = await Promise.all([
      pool.query(
        `SELECT id, nama, aktif, tanggal_mulai, tanggal_berhenti, hari_kerja, shift_default_id
         FROM users
         WHERE aktif = 1
           AND tanggal_mulai IS NOT NULL
           AND hari_kerja IS NOT NULL
         ORDER BY nama`
      ),
      pool.query(
        'SELECT user_id, tanggal, status FROM attendances WHERE tanggal >= ? AND tanggal <= ?',
        [rangeStart, rangeEnd]
      ),
      pool.query(
        'SELECT tanggal FROM holidays WHERE tanggal >= ? AND tanggal <= ?',
        [rangeStart, rangeEnd]
      ),
      pool.query(
        'SELECT user_id, tanggal, tipe, shift_id FROM schedule_exceptions WHERE tanggal >= ? AND tanggal <= ?',
        [rangeStart, rangeEnd]
      ),
    ]);
    const peserta = users.filter(isPesertaAbsen);

    const context = buildJadwalContext({ attendances, holidays, exceptions });

    // Index record per tanggal (hanya peserta) agar hitungan harian O(1).
    const pesertaIds = new Set(peserta.map((u) => u.id));
    const recordPerTanggal = new Map();
    for (const row of attendances) {
      if (!pesertaIds.has(row.user_id)) continue;
      const tgl = toDateStr(row.tanggal);
      if (!recordPerTanggal.has(tgl)) recordPerTanggal.set(tgl, []);
      recordPerTanggal.get(tgl).push(row);
    }

    // Helper: apakah user berada dalam rentang kerja pada tanggal tertentu.
    const dalamRentang = (user, tanggal) => {
      const mulai = toDateStr(user.tanggal_mulai);
      const berhenti = toDateStr(user.tanggal_berhenti);
      if (mulai && tanggal < mulai) return false;
      if (berhenti && tanggal > berhenti) return false;
      return true;
    };

    // Helper: daftar user yang terjadwal pada tanggal tertentu (in-memory).
    const userTerjadwal = (tanggal) =>
      peserta.filter(
        (user) =>
          dalamRentang(user, tanggal) &&
          jadwalUntuk(user.id, tanggal, user.hari_kerja, user.shift_default_id, context).terjadwal
      );

    // === Tren 14 hari terakhir sampai kemarin ===
    const tren = {
      tanggal: tanggalTren,
      persen_hadir: [],
      terlambat: [],
      libur: [],
    };

    for (const tanggal of tanggalTren) {
      const jadwalHariItu = userTerjadwal(tanggal);
      const rows = recordPerTanggal.get(tanggal) || [];
      // Hari yang punya record ikut dihitung terjadwal (PRD 5.6) agar persen tidak melebihi 100%
      const scheduledIds = new Set(jadwalHariItu.map((u) => u.id));
      for (const r of rows) scheduledIds.add(r.user_id);
      const jumlahTerjadwal = scheduledIds.size;

      const hadir = rows.filter((r) => r.status === 'Hadir').length;
      const terlambat = rows.filter((r) => r.status === 'Terlambat').length;

      if (jumlahTerjadwal === 0) {
        // Hari libur: kirim null (bukan 0) supaya garis putus, bukan turun ke nol.
        tren.persen_hadir.push(null);
        tren.terlambat.push(null);
        tren.libur.push(true);
        continue;
      }

      const persen = Math.min(100, Math.round(((hadir + terlambat) / jumlahTerjadwal) * 100));
      tren.persen_hadir.push(persen);
      tren.terlambat.push(terlambat);
      tren.libur.push(false);
    }

    // === Status hari ini ===
    // Dihitung dengan aturan yang sama seperti getDashboard agar donut
    // persis sama dengan lima kartu angka: record hari ini dihitung apa adanya,
    // sedangkan "terjadwal" hanya dari peserta absen.
    const terjadwalHariIni = userTerjadwal(today);
    const pesertaIdSet = new Set(peserta.map((p) => p.id));
    const recordHariIni = attendances.filter(
      (row) => toDateStr(row.tanggal) === today && pesertaIdSet.has(row.user_id)
    );
    const userIdSudahAbsen = new Set(recordHariIni.map((r) => r.user_id));

    const statusHariIni = {
      hadir: 0,
      terlambat: 0,
      izin: 0,
      sakit: 0,
      belum_absen: 0,
      terjadwal: terjadwalHariIni.length,
    };
    for (const row of recordHariIni) {
      if (row.status === 'Hadir') statusHariIni.hadir++;
      else if (row.status === 'Terlambat') statusHariIni.terlambat++;
      else if (row.status === 'Izin') statusHariIni.izin++;
      else if (row.status === 'Sakit') statusHariIni.sakit++;
    }
    statusHariIni.belum_absen = terjadwalHariIni.filter(
      (user) => !userIdSudahAbsen.has(user.id)
    ).length;

    // === Bulan berjalan: Terlambat + Alpha per karyawan ===
    const tanggalBulanIni = [];
    for (
      let d = dayjs(awalBulan);
      d.format('YYYY-MM-DD') <= akhirBulanIni;
      d = d.add(1, 'day')
    ) {
      tanggalBulanIni.push(d.format('YYYY-MM-DD'));
    }

    const bulanIni = [];
    for (const user of peserta) {
      let terlambat = 0;
      let alpha = 0;
      for (const tanggal of tanggalBulanIni) {
        const { status } = resolveStatusHarian(user, tanggal, context, today);
        if (status === 'Terlambat') terlambat++;
        else if (status === 'Alpha') alpha++;
      }
      const total = terlambat + alpha;
      if (total > 0) bulanIni.push({ nama: user.nama, terlambat, alpha, total });
    }

    bulanIni.sort((a, b) => b.total - a.total || a.nama.localeCompare(b.nama));
    const topBulanIni = bulanIni
      .slice(0, BULAN_INI_TOPN)
      .map(({ nama, terlambat, alpha }) => ({ nama, terlambat, alpha }));

    return sendSuccess(res, 'Grafik dashboard berhasil dimuat', {
      tren,
      status_hari_ini: statusHariIni,
      bulan_ini: topBulanIni,
    });
  } catch (error) {
    console.error('getDashboardGrafik error:', error);
    return sendError(res, 'Gagal memuat grafik dashboard', 500);
  }
}

module.exports = { getDashboard, getDashboardGrafik };