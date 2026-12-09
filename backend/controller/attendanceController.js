const sharp = require('sharp');
const pool = require('../config/database');
const { sendSuccess, sendError } = require('../utils/response');
const { dayjs, getToday, getNow, haversineDistance } = require('../utils/helpers');
const {
  getZonaWaktu,
  isPesertaAbsen,
  terjadwal,
  sesiTerbuka,
  hitungStatus,
  toDateStr,
  parseHariKerja,
  loadJadwalContext,
  jadwalUntuk,
  resolveStatusHarian,
} = require('../utils/attendance');
const { uploadFile, deleteFile, getSignedUrl } = require('../utils/storage');
const { validateImageFile } = require('../utils/fileValidation');
const { logAudit } = require('../utils/audit');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const BULAN_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * GET /api/attendance/day?tanggal=YYYY-MM-DD
 * Get attendance status for a specific day
 */
const getDay = async (req, res) => {
  try {
    const user = req.user;
    const tz = await getZonaWaktu();
    const today = getToday(tz);
    const tanggal = req.query.tanggal || today;

    if (!DATE_RE.test(tanggal) || !dayjs(tanggal).isValid()) {
      return sendError(res, 'Format tanggal tidak valid (YYYY-MM-DD)', 400);
    }

    const userObj = {
      id: user.id,
      aktif: user.aktif,
      tanggal_mulai: user.tanggal_mulai,
      tanggal_berhenti: user.tanggal_berhenti,
      hari_kerja: user.hari_kerja,
      shift_default_id: user.shift_default_id,
    };

    // Jalankan seluruh query independen secara paralel agar tidak menumpuk round-trip DB
    const isToday = tanggal === today;
    const [context, [records], todaySessionData] = await Promise.all([
      loadJadwalContext({ userIds: [user.id], start: tanggal, end: tanggal }),
      pool.query(
        `SELECT a.*, s.nama AS shift_nama, s.jam_masuk, s.jam_pulang, s.toleransi_menit,
                l.nama AS lokasi_nama
         FROM attendances a
         LEFT JOIN shifts s ON a.shift_id = s.id
         LEFT JOIN locations l ON a.lokasi_id = l.id
         WHERE a.user_id = ? AND a.tanggal = ?
         LIMIT 1`,
        [user.id, tanggal]
      ),
      isToday
        ? Promise.all([
            pool.query('SELECT id, nama FROM locations WHERE aktif = 1'),
            pool.query("SELECT nilai FROM settings WHERE kunci = 'durasi_sesi_menit' LIMIT 1"),
          ]).then(async ([[locations], [durasiRows]]) => {
            const durasiMenit = durasiRows.length > 0 ? parseInt(durasiRows[0].nilai, 10) : 180;
            if (!locations.length) return null;
            const locIds = locations.map((l) => l.id);
            const [openSessions] = await pool.query(
              `SELECT id, lokasi_id, dibuka_pada, dibuka_oleh
               FROM attendance_sessions
               WHERE lokasi_id IN (${locIds.map(() => '?').join(',')})
                 AND aktif = 1
                 AND NOW() <= DATE_ADD(dibuka_pada, INTERVAL ? MINUTE)`,
              [...locIds, durasiMenit]
            );
            if (!openSessions.length) return null;
            const sessionByLoc = new Map(openSessions.map((s) => [s.lokasi_id, s]));
            for (const loc of locations) {
              const s = sessionByLoc.get(loc.id);
              if (s) {
                return {
                  lokasi_id: loc.id,
                  lokasi_nama: loc.nama,
                  terbuka: true,
                  session_id: s.id,
                  dibuka_pada: s.dibuka_pada,
                };
              }
            }
            return null;
          })
        : Promise.resolve(null),
    ]);

    const status = resolveStatusHarian(userObj, tanggal, context, today);
    const jadwalDay = jadwalUntuk(user.id, tanggal, user.hari_kerja, user.shift_default_id, context);
    const effectiveShiftId = jadwalDay.shiftId || user.shift_default_id;

    let record = records.length > 0 ? records[0] : null;
    const [fotoLokasiUrl, lampiranUrl, shiftRows] = await Promise.all([
      record?.foto_lokasi ? getSignedUrl(record.foto_lokasi) : Promise.resolve(null),
      record?.lampiran ? getSignedUrl(record.lampiran) : Promise.resolve(null),
      effectiveShiftId
        ? pool
            .query(
              'SELECT id, nama, jam_masuk, jam_pulang, toleransi_menit FROM shifts WHERE id = ?',
              [effectiveShiftId]
            )
            .then(([rows]) => rows)
        : Promise.resolve([]),
    ]);

    if (record) {
      if (record.foto_lokasi) record.foto_lokasi_url = fotoLokasiUrl;
      if (record.lampiran) record.lampiran_url = lampiranUrl;
    }

    const shift = shiftRows.length > 0 ? shiftRows[0] : null;
    const sessionInfo = todaySessionData;

    // Determine frontend condition
    let condition = 'libur';

    if (record) {
      condition = 'card';
    } else if (status.reason === 'no_schedule') {
      condition = 'no_schedule';
    } else if (status.status === 'Libur') {
      condition = 'libur';
    } else if (status.status === 'Alpha') {
      condition = 'alpha';
    } else if (status.status === 'Belum absen') {
      condition = 'form';
    } else if (status.status === null && status.reason === 'future') {
      condition = 'future';
    } else if (status.status === null && status.reason === 'before_start') {
      condition = 'before_start';
    } else if (status.status === null && status.reason === 'after_end') {
      condition = 'after_end';
    }

    return sendSuccess(res, 'Status harian berhasil diambil', {
      tanggal,
      status: status.status,
      reason: status.reason,
      condition,
      record,
      shift,
      session: sessionInfo,
    });
  } catch (error) {
    console.error('Get day attendance error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * GET /api/attendance/month?bulan=YYYY-MM
 * Get status for every day of the month
 */
const getMonth = async (req, res) => {
  try {
    const user = req.user;
    const tz = await getZonaWaktu();
    const today = getToday(tz);
    const bulan = req.query.bulan || today.slice(0, 7);

    if (!BULAN_RE.test(bulan)) {
      return sendError(res, 'Format bulan tidak valid (YYYY-MM)', 400);
    }

    const monthStart = dayjs(`${bulan}-01`);
    const daysInMonth = monthStart.daysInMonth();
    const monthEnd = monthStart.endOf('month').format('YYYY-MM-DD');
    const startDate = monthStart.format('YYYY-MM-DD');

    const [records] = await pool.query(
      'SELECT tanggal, status, waktu_scan, sumber FROM attendances WHERE user_id = ? AND tanggal >= ? AND tanggal <= ?',
      [user.id, startDate, monthEnd]
    );

    const recordMap = {};
    records.forEach((r) => {
      const tgl = toDateStr(r.tanggal);
      recordMap[tgl] = r;
    });

    const userObj = {
      id: user.id,
      aktif: user.aktif,
      tanggal_mulai: user.tanggal_mulai,
      tanggal_berhenti: user.tanggal_berhenti,
      hari_kerja: user.hari_kerja,
      shift_default_id: user.shift_default_id,
    };

    const context = await loadJadwalContext({
      userIds: [user.id],
      start: startDate,
      end: monthEnd,
    });

    const days = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const tanggal = monthStart.date(d).format('YYYY-MM-DD');
      const result = resolveStatusHarian(userObj, tanggal, context, today);
      const rec = recordMap[tanggal];
      days.push({
        tanggal,
        status: result.status,
        ...(rec ? { waktu_scan: rec.waktu_scan, sumber: rec.sumber } : {}),
      });
    }

    return sendSuccess(res, 'Rekap bulanan berhasil diambil', {
      bulan,
      days,
    });
  } catch (error) {
    console.error('Get month attendance error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * GET /api/attendance/shifts
 * Daftar shift aktif untuk dropdown form absen (user & admin yang ikut absen).
 */
const getActiveShifts = async (req, res) => {
  try {
    const [shifts] = await pool.query(
      `SELECT id, nama, jam_masuk, jam_pulang, toleransi_menit
       FROM shifts
       WHERE aktif = 1
       ORDER BY nama ASC`
    );

    return sendSuccess(res, 'Daftar shift berhasil diambil', { shifts });
  } catch (error) {
    console.error('Get active shifts error:', error);
    return sendError(res, 'Gagal memuat daftar shift', 500);
  }
};

/**
 * POST /api/attendance
 * Submit attendance (multipart: foto + fields)
 */
const submitAttendance = async (req, res) => {
  let uploadedPath = null;
  try {
    const user = req.user;
    const { kode_qr, shift_id, latitude, longitude, accuracy } = req.body;
    const foto = req.file;
    const tz = await getZonaWaktu();
    const now = getNow(tz);

    // 1. User is active and has schedule (peserta absen)
    const userObj = {
      id: user.id,
      aktif: user.aktif,
      tanggal_mulai: user.tanggal_mulai,
      tanggal_berhenti: user.tanggal_berhenti,
      hari_kerja: user.hari_kerja,
      shift_default_id: user.shift_default_id,
    };

    if (!isPesertaAbsen(userObj)) {
      return sendError(res, 'Anda tidak terdaftar sebagai peserta absensi', 403);
    }

    // 2. Validate kode_qr presence & match active location
    const kodeQrClean = typeof kode_qr === 'string' ? kode_qr.trim() : '';
    if (!kodeQrClean) {
      return sendError(res, 'Kode QR wajib diisi', 400);
    }

    const [locations] = await pool.query(
      'SELECT id, nama, latitude, longitude, radius_meter FROM locations WHERE kode_qr = ? AND aktif = 1',
      [kodeQrClean]
    );

    if (locations.length === 0) {
      return sendError(res, 'Kode QR tidak valid atau lokasi tidak aktif', 400);
    }

    const lokasi = locations[0];

    // 3. Session is open for that location
    const sesi = await sesiTerbuka(lokasi.id);
    if (!sesi.terbuka) {
      return sendError(res, 'Sesi absensi belum dibuka atau sudah berakhir untuk lokasi ini', 400);
    }

    // 4. Validate GPS inputs before anything else (prevent NaN / empty-string Number('')===0 bypass)
    const NUMERIC_RE = /^-?\d+(\.\d+)?$/;
    const latStr = typeof latitude === 'string' || typeof latitude === 'number' ? String(latitude).trim() : '';
    const lonStr = typeof longitude === 'string' || typeof longitude === 'number' ? String(longitude).trim() : '';
    const accStr = typeof accuracy === 'string' || typeof accuracy === 'number' ? String(accuracy).trim() : '';

    const userLat = NUMERIC_RE.test(latStr) ? Number(latStr) : NaN;
    const userLon = NUMERIC_RE.test(lonStr) ? Number(lonStr) : NaN;
    const userAccuracy = NUMERIC_RE.test(accStr) ? Number(accStr) : NaN;

    if (
      !Number.isFinite(userLat) || userLat < -90 || userLat > 90 ||
      !Number.isFinite(userLon) || userLon < -180 || userLon > 180 ||
      !Number.isFinite(userAccuracy) || userAccuracy <= 0
    ) {
      return sendError(res, 'Koordinat atau akurasi GPS tidak valid. Aktifkan GPS lalu coba lagi.', 400);
    }

    // Read settings for GPS max accuracy & max photo size
    const [settingRows] = await pool.query(
      "SELECT kunci, nilai FROM settings WHERE kunci IN ('gps_accuracy_max_m', 'foto_maks_mb')"
    );
    const settingMap = {};
    settingRows.forEach((row) => { settingMap[row.kunci] = row.nilai; });

    const maxAccuracy = Number.isFinite(parseFloat(settingMap.gps_accuracy_max_m))
      ? parseFloat(settingMap.gps_accuracy_max_m)
      : 100;
    const maxFotoMb = Number.isFinite(parseFloat(settingMap.foto_maks_mb))
      ? parseFloat(settingMap.foto_maks_mb)
      : 5;

    if (userAccuracy > maxAccuracy) {
      return sendError(
        res,
        `Akurasi GPS terlalu rendah (${userAccuracy.toFixed(0)}m). Maksimal ${maxAccuracy}m. Pastikan GPS aktif dan berada di area terbuka.`,
        400
      );
    }

    const jarak = haversineDistance(userLat, userLon, Number(lokasi.latitude), Number(lokasi.longitude));
    const jarakBulat = Math.round(jarak);

    if (jarak > lokasi.radius_meter) {
      return sendError(
        res,
        `Anda berada di luar radius lokasi (${jarakBulat}m dari titik, radius ${lokasi.radius_meter}m)`,
        400
      );
    }

    // 5. Resolve shift and effective attendance date (handle night shift across midnight per PRD 5.6)
    const hariKerja = parseHariKerja(user.hari_kerja) || [];
    let tanggal = now.format('YYYY-MM-DD');

    const requestedShiftId = shift_id ? parseInt(shift_id, 10) : null;
    if (shift_id && (!Number.isInteger(requestedShiftId) || requestedShiftId < 1)) {
      return sendError(res, 'Shift yang dipilih tidak valid', 400);
    }

    let shiftRow = null;
    if (requestedShiftId) {
      const [shifts] = await pool.query(
        'SELECT id, nama, jam_masuk, jam_pulang, toleransi_menit FROM shifts WHERE id = ? AND aktif = 1',
        [requestedShiftId]
      );
      if (shifts.length === 0) {
        return sendError(res, 'Shift tidak ditemukan atau sudah dinonaktifkan', 400);
      }
      shiftRow = shifts[0];

      // Night shift: only roll back to yesterday if server-resolved schedule for yesterday
      // actually uses an overnight shift AND current time is before that shift's jam_pulang.
      const [jamMasukHour] = String(shiftRow.jam_masuk).split(':').map(Number);
      if (jamMasukHour >= 20 && now.hour() < 12) {
        const yesterdayStr = now.subtract(1, 'day').format('YYYY-MM-DD');
        const yesterdayJadwal = await terjadwal(user.id, yesterdayStr, hariKerja, user.shift_default_id);
        const yesterdayShiftId = yesterdayJadwal.terjadwal ? (yesterdayJadwal.shiftId || user.shift_default_id) : null;
        if (yesterdayShiftId) {
          const [yShifts] = await pool.query(
            'SELECT id, jam_masuk, jam_pulang FROM shifts WHERE id = ? AND aktif = 1',
            [yesterdayShiftId]
          );
          if (yShifts.length > 0) {
            const [yMasukH] = String(yShifts[0].jam_masuk).split(':').map(Number);
            const [yPulangH, yPulangM] = String(yShifts[0].jam_pulang).split(':').map(Number);
            const yEndTime = now.clone().hour(yPulangH).minute(yPulangM || 0).second(0);
            if (yMasukH >= 20 && !now.isAfter(yEndTime)) {
              tanggal = yesterdayStr;
            }
          }
        }
      }
    }

    // Check employment period bounds (tanggal_mulai / tanggal_berhenti)
    const mulaiStr = toDateStr(user.tanggal_mulai);
    const berhentiStr = toDateStr(user.tanggal_berhenti);
    if (mulaiStr && tanggal < mulaiStr) {
      return sendError(res, 'Anda belum memasuki masa kerja untuk absensi hari ini', 400);
    }
    if (berhentiStr && tanggal > berhentiStr) {
      return sendError(res, 'Masa kerja Anda telah berakhir', 400);
    }

    // 6. Check user is scheduled on effective tanggal
    const jadwal = await terjadwal(user.id, tanggal, hariKerja, user.shift_default_id);
    if (!jadwal.terjadwal) {
      return sendError(res, 'Anda tidak dijadwalkan untuk absen hari ini', 400);
    }

    if (!shiftRow) {
      const fallbackShiftId = jadwal.shiftId || user.shift_default_id;
      if (!fallbackShiftId) {
        return sendError(res, 'Shift kerja wajib dipilih', 400);
      }
      const [shifts] = await pool.query(
        'SELECT id, nama, jam_masuk, jam_pulang, toleransi_menit FROM shifts WHERE id = ? AND aktif = 1',
        [fallbackShiftId]
      );
      if (shifts.length === 0) {
        return sendError(res, 'Shift tidak ditemukan atau sudah dinonaktifkan', 400);
      }
      shiftRow = shifts[0];
    }

    // 7. No existing record on effective tanggal
    const [existingRecords] = await pool.query(
      'SELECT id FROM attendances WHERE user_id = ? AND tanggal = ?',
      [user.id, tanggal]
    );

    if (existingRecords.length > 0) {
      return sendError(res, 'Anda sudah melakukan absensi hari ini', 409);
    }

    // 8. Validate, process & upload photo
    if (!foto) {
      return sendError(res, 'Foto wajib diupload', 400);
    }

    const imageValidation = await validateImageFile(foto.buffer, foto.mimetype, maxFotoMb);
    if (!imageValidation.valid) {
      return sendError(res, imageValidation.message, 400);
    }

    const processedBuffer = await sharp(foto.buffer)
      .rotate()
      .resize(1200, null, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 85 })
      .toBuffer();

    const year = now.format('YYYY');
    const month = now.format('MM');
    const folder = `foto-absen/${year}/${month}`;
    const uploadResult = await uploadFile(processedBuffer, folder, 'foto.jpg', 'image/jpeg');

    if (uploadResult.error) {
      return sendError(res, 'Gagal mengupload foto', 500);
    }
    uploadedPath = uploadResult.path;

    // 9. Compute status (Hadir/Terlambat) in local timezone, store waktu_scan in UTC
    const status = hitungStatus(
      now.format('YYYY-MM-DD HH:mm:ss'),
      shiftRow.jam_masuk,
      shiftRow.toleransi_menit
    );

    // Re-verify session is still open after sharp/Supabase I/O (TOCTOU guard)
    const sesiNow = await sesiTerbuka(lokasi.id);
    if (!sesiNow.terbuka) {
      if (uploadedPath) {
        await deleteFile(uploadedPath);
        uploadedPath = null;
      }
      return sendError(res, 'Sesi absensi sudah ditutup untuk lokasi ini', 400);
    }

    const waktuScanUtc = now.utc().format('YYYY-MM-DD HH:mm:ss');
    let result;
    try {
      [result] = await pool.query(
        `INSERT INTO attendances
         (user_id, tanggal, shift_id, lokasi_id, waktu_scan, status, foto_lokasi,
          latitude, longitude, accuracy, jarak_meter, sumber, dibuat_oleh)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scan', NULL)`,
        [
          user.id, tanggal, shiftRow.id, lokasi.id, waktuScanUtc, status,
          uploadedPath, userLat, userLon, userAccuracy, jarakBulat,
        ]
      );
    } catch (insertErr) {
      if (uploadedPath) {
        await deleteFile(uploadedPath);
        uploadedPath = null;
      }
      if (insertErr.code === 'ER_DUP_ENTRY') {
        return sendError(res, 'Anda sudah melakukan absensi hari ini', 409);
      }
      throw insertErr;
    }

    await logAudit(user.id, 'SUBMIT_ATTENDANCE', 'attendances', result.insertId, null, {
      tanggal,
      shift_id: shiftRow.id,
      lokasi_id: lokasi.id,
      status,
      jarak_meter: jarakBulat,
    });

    const [createdRecord] = await pool.query(
      `SELECT a.*, s.nama AS shift_nama, s.jam_masuk, s.jam_pulang, s.toleransi_menit,
              l.nama AS lokasi_nama
       FROM attendances a
       LEFT JOIN shifts s ON a.shift_id = s.id
       LEFT JOIN locations l ON a.lokasi_id = l.id
       WHERE a.id = ?`,
      [result.insertId]
    );

    const record = createdRecord[0];
    if (record.foto_lokasi) {
      record.foto_lokasi_url = await getSignedUrl(record.foto_lokasi);
    }

    // Broadcast realtime attendance update to admins (PRD 5.7 & 7.2)
    const io = req.app.get('io');
    if (io) {
      io.to('admins').emit('attendance:new', {
        id: record.id,
        user_id: user.id,
        nama: user.nama,
        tanggal,
        shift_nama: record.shift_nama,
        waktu_scan: record.waktu_scan,
        status: record.status,
        sumber: 'scan',
      });
    }

    return sendSuccess(res, 'Absensi berhasil dicatat', { record }, 201);
  } catch (error) {
    if (uploadedPath) {
      await deleteFile(uploadedPath).catch(() => {});
    }
    console.error('Submit attendance error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

module.exports = {
  getDay,
  getMonth,
  getActiveShifts,
  submitAttendance,
};
