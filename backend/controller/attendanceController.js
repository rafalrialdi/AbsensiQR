const sharp = require('sharp');
const pool = require('../config/database');
const { sendSuccess, sendError } = require('../utils/response');
const { dayjs, getToday, getNow, haversineDistance } = require('../utils/helpers');
const { isPesertaAbsen, terjadwal, statusHarian, sesiTerbuka, hitungStatus } = require('../utils/attendance');
const { uploadFile, getSignedUrl } = require('../utils/storage');
const { validateImageFile } = require('../utils/fileValidation');

/**
 * GET /api/attendance/day?tanggal=YYYY-MM-DD
 * Get attendance status for a specific day
 */
const getDay = async (req, res) => {
  try {
    const user = req.user;
    const tanggal = req.query.tanggal || getToday();

    // Build user object for statusHarian
    const userObj = {
      id: user.id,
      aktif: user.aktif,
      tanggal_mulai: user.tanggal_mulai,
      tanggal_berhenti: user.tanggal_berhenti,
      hari_kerja: user.hari_kerja,
      shift_default_id: user.shift_default_id,
    };

    const status = await statusHarian(userObj, tanggal);

    // Fetch full attendance record if exists
    let record = null;
    const [records] = await pool.query(
      `SELECT a.*, s.nama AS shift_nama, s.jam_masuk, s.jam_pulang, s.toleransi_menit,
              l.nama AS lokasi_nama
       FROM attendances a
       LEFT JOIN shifts s ON a.shift_id = s.id
       LEFT JOIN locations l ON a.lokasi_id = l.id
       WHERE a.user_id = ? AND a.tanggal = ?
       LIMIT 1`,
      [user.id, tanggal]
    );

    if (records.length > 0) {
      record = records[0];

      // Generate signed URL for foto_lokasi
      if (record.foto_lokasi) {
        record.foto_lokasi_url = await getSignedUrl(record.foto_lokasi);
      }

      // Generate signed URL for lampiran
      if (record.lampiran) {
        record.lampiran_url = await getSignedUrl(record.lampiran);
      }
    }

    // Determine shift info
    let shift = null;
    if (user.shift_default_id) {
      const [shifts] = await pool.query(
        'SELECT id, nama, jam_masuk, jam_pulang, toleransi_menit FROM shifts WHERE id = ?',
        [user.shift_default_id]
      );
      if (shifts.length > 0) {
        shift = shifts[0];
      }
    }

    // Check session status for today
    let sessionInfo = null;
    if (tanggal === getToday()) {
      // Get all active locations to find open sessions
      const [locations] = await pool.query(
        'SELECT id, nama FROM locations WHERE aktif = 1'
      );

      for (const loc of locations) {
        const sesi = await sesiTerbuka(loc.id);
        if (sesi.terbuka) {
          sessionInfo = {
            lokasi_id: loc.id,
            lokasi_nama: loc.nama,
            terbuka: true,
            session_id: sesi.session.id,
            dibuka_pada: sesi.session.dibuka_pada,
          };
          break;
        }
      }
    }

    // Determine frontend condition
    let condition = 'libur'; // default
    const today = getToday();

    if (status.status === 'Libur') {
      condition = 'libur';
    } else if (status.status === 'Alpha') {
      condition = 'alpha';
    } else if (status.status === 'Belum absen') {
      condition = 'form';
    } else if (record) {
      condition = 'card';
    } else if (status.status === null && status.reason === 'future') {
      condition = 'future';
    } else if (status.status === null && status.reason === 'before_start') {
      condition = 'before_start';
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
    const bulan = req.query.bulan || dayjs().format('YYYY-MM');

    // Parse month start and end
    const monthStart = dayjs(bulan + '-01');
    if (!monthStart.isValid()) {
      return sendError(res, 'Format bulan tidak valid (YYYY-MM)', 400);
    }

    const daysInMonth = monthStart.daysInMonth();
    const monthEnd = monthStart.endOf('month').format('YYYY-MM-DD');
    const startDate = monthStart.format('YYYY-MM-DD');

    // Fetch all attendance records for the month in one query
    const [records] = await pool.query(
      'SELECT tanggal, status FROM attendances WHERE user_id = ? AND tanggal >= ? AND tanggal <= ?',
      [user.id, startDate, monthEnd]
    );

    // Index records by tanggal
    const recordMap = {};
    records.forEach((r) => {
      const tgl = dayjs(r.tanggal).format('YYYY-MM-DD');
      recordMap[tgl] = r.status;
    });

    // Build user object for statusHarian
    const userObj = {
      id: user.id,
      aktif: user.aktif,
      tanggal_mulai: user.tanggal_mulai,
      tanggal_berhenti: user.tanggal_berhenti,
      hari_kerja: user.hari_kerja,
      shift_default_id: user.shift_default_id,
    };

    const days = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const tanggal = monthStart.date(d).format('YYYY-MM-DD');
      const result = await statusHarian(userObj, tanggal);
      days.push({
        tanggal,
        status: result.status,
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
 * POST /api/attendance
 * Submit attendance (multipart: foto + fields)
 */
const submitAttendance = async (req, res) => {
  try {
    const user = req.user;
    const { kode_qr, shift_id, latitude, longitude, accuracy } = req.body;
    const foto = req.file;
    const tanggal = getToday();
    const now = getNow();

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

    // 2. Date = today (server determines, already set)

    // 3. kode_qr matches an active location
    const [locations] = await pool.query(
      'SELECT id, nama, latitude, longitude, radius_meter FROM locations WHERE kode_qr = ? AND aktif = 1',
      [kode_qr]
    );

    if (locations.length === 0) {
      return sendError(res, 'Kode QR tidak valid atau lokasi tidak aktif', 400);
    }

    const lokasi = locations[0];

    // 4. Session is open for that location
    const sesi = await sesiTerbuka(lokasi.id);
    if (!sesi.terbuka) {
      return sendError(res, 'Sesi absensi belum dibuka atau sudah berakhir untuk lokasi ini', 400);
    }

    // 5. User is scheduled today
    const hariKerja = typeof user.hari_kerja === 'string'
      ? JSON.parse(user.hari_kerja)
      : user.hari_kerja;

    const jadwal = await terjadwal(user.id, tanggal, hariKerja, user.shift_default_id);
    if (!jadwal.terjadwal) {
      return sendError(res, 'Anda tidak dijadwalkan untuk absen hari ini', 400);
    }

    // 6. GPS validation
    // Get max accuracy setting
    const [accuracySettings] = await pool.query(
      "SELECT nilai FROM settings WHERE kunci = 'gps_accuracy_max_m'"
    );
    const maxAccuracy = accuracySettings.length > 0
      ? parseFloat(accuracySettings[0].nilai)
      : 100;

    const userLat = parseFloat(latitude);
    const userLon = parseFloat(longitude);
    const userAccuracy = parseFloat(accuracy);

    if (userAccuracy > maxAccuracy) {
      return sendError(
        res,
        `Akurasi GPS terlalu rendah (${userAccuracy.toFixed(0)}m). Maksimal ${maxAccuracy}m. Pastikan GPS aktif dan berada di area terbuka.`,
        400
      );
    }

    const jarak = haversineDistance(userLat, userLon, lokasi.latitude, lokasi.longitude);
    const jarakBulat = Math.round(jarak);

    if (jarak > lokasi.radius_meter) {
      return sendError(
        res,
        `Anda berada di luar radius lokasi (${jarakBulat}m dari titik, radius ${lokasi.radius_meter}m)`,
        400
      );
    }

    // 7. No existing record today
    const [existingRecords] = await pool.query(
      'SELECT id FROM attendances WHERE user_id = ? AND tanggal = ?',
      [user.id, tanggal]
    );

    if (existingRecords.length > 0) {
      return sendError(res, 'Anda sudah melakukan absensi hari ini', 409);
    }

    // 8. Process & upload photo
    if (!foto) {
      return sendError(res, 'Foto wajib diupload', 400);
    }

    // Validate image
    const imageValidation = await validateImageFile(foto.buffer, foto.mimetype);
    if (!imageValidation.valid) {
      return sendError(res, imageValidation.message, 400);
    }

    // Process with sharp: resize max 1200px wide, strip EXIF
    const processedBuffer = await sharp(foto.buffer)
      .resize(1200, null, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .rotate() // auto-rotate based on EXIF then strip
      .jpeg({ quality: 85 })
      .toBuffer();

    // Upload to Supabase
    const year = now.format('YYYY');
    const month = now.format('MM');
    const folder = `foto-absen/${year}/${month}`;
    const uploadResult = await uploadFile(processedBuffer, folder, foto.originalname, 'image/jpeg');

    if (uploadResult.error) {
      return sendError(res, 'Gagal mengupload foto', 500);
    }

    // Compute status (Hadir/Terlambat)
    const shiftId = shift_id || jadwal.shiftId;

    // Fetch shift for time comparison
    const [shifts] = await pool.query(
      'SELECT jam_masuk, toleransi_menit FROM shifts WHERE id = ?',
      [shiftId]
    );

    let status = 'Hadir';
    if (shifts.length > 0) {
      status = hitungStatus(
        now.format('YYYY-MM-DD HH:mm:ss'),
        shifts[0].jam_masuk,
        shifts[0].toleransi_menit
      );
    }

    // Save record
    const waktuScan = now.format('YYYY-MM-DD HH:mm:ss');
    const [result] = await pool.query(
      `INSERT INTO attendances
       (user_id, tanggal, shift_id, lokasi_id, waktu_scan, status, foto_lokasi,
        latitude, longitude, accuracy, jarak_meter, sumber, dibuat_oleh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scan', ?)`,
      [
        user.id, tanggal, shiftId, lokasi.id, waktuScan, status,
        uploadResult.path, userLat, userLon, userAccuracy, jarakBulat,
        user.id,
      ]
    );

    // Fetch created record
    const [createdRecord] = await pool.query(
      `SELECT a.*, s.nama AS shift_nama, l.nama AS lokasi_nama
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

    return sendSuccess(res, 'Absensi berhasil dicatat', { record }, 201);
  } catch (error) {
    console.error('Submit attendance error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

module.exports = {
  getDay,
  getMonth,
  submitAttendance,
};
