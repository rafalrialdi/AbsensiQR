const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { getToday, dayjs, DEFAULT_TZ } = require('../../utils/helpers');
const { terjadwal, isPesertaAbsen } = require('../../utils/attendance');
const { getSignedUrls } = require('../../utils/storage');
const ExcelJS = require('exceljs');
const { stringify } = require('csv-stringify');

async function getRekapDetail(req, res) {
  try {
    const { start_date, end_date, user_id, shift_id, status, page: pageStr, limit: limitStr } = req.query;
    const page = parseInt(pageStr, 10) || 1;
    const limit = parseInt(limitStr, 10) || 20;
    const offset = (page - 1) * limit;

    let query = `
      SELECT a.*, u.nama, u.nip_email, u.jabatan, u.foto_profil,
             s.nama as shift_nama, s.jam_masuk as shift_jam_masuk, s.jam_pulang as shift_jam_pulang,
             l.nama as lokasi_nama
      FROM attendances a
      JOIN users u ON a.user_id = u.id
      JOIN shifts s ON a.shift_id = s.id
      LEFT JOIN locations l ON a.lokasi_id = l.id
      WHERE 1=1
    `;
    let countQuery = `SELECT COUNT(*) as total FROM attendances a JOIN users u ON a.user_id = u.id WHERE 1=1`;
    const params = [];
    const countParams = [];

    if (start_date) {
      query += ' AND a.tanggal >= ?';
      countQuery += ' AND a.tanggal >= ?';
      params.push(start_date);
      countParams.push(start_date);
    }
    if (end_date) {
      query += ' AND a.tanggal <= ?';
      countQuery += ' AND a.tanggal <= ?';
      params.push(end_date);
      countParams.push(end_date);
    }
    if (user_id) {
      query += ' AND a.user_id = ?';
      countQuery += ' AND a.user_id = ?';
      params.push(parseInt(user_id, 10));
      countParams.push(parseInt(user_id, 10));
    }
    if (shift_id) {
      query += ' AND a.shift_id = ?';
      countQuery += ' AND a.shift_id = ?';
      params.push(parseInt(shift_id, 10));
      countParams.push(parseInt(shift_id, 10));
    }
    if (status) {
      query += ' AND a.status = ?';
      countQuery += ' AND a.status = ?';
      params.push(status);
      countParams.push(status);
    }

    query += ' ORDER BY a.tanggal DESC, a.dibuat_pada DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const [records] = await pool.query(query, params);
    const [countResult] = await pool.query(countQuery, countParams);
    const total = countResult[0].total;

    // Signed URLs for foto_lokasi, lampiran, and foto_profil
    const paths = [];
    for (const r of records) {
      if (r.foto_lokasi) paths.push(r.foto_lokasi);
      if (r.lampiran) paths.push(r.lampiran);
      if (r.foto_profil) paths.push(r.foto_profil);
    }
    const signedUrls = await getSignedUrls(paths);

    const data = records.map((r) => ({
      id: r.id,
      tanggal: r.tanggal,
      nama: r.nama,
      nip_email: r.nip_email,
      jabatan: r.jabatan || null,
      foto_profil: r.foto_profil ? (signedUrls[r.foto_profil] || null) : null,
      shift_nama: r.shift_nama,
      shift_jam_masuk: r.shift_jam_masuk ? String(r.shift_jam_masuk).slice(0, 5) : null,
      shift_jam_pulang: r.shift_jam_pulang ? String(r.shift_jam_pulang).slice(0, 5) : null,
      lokasi_nama: r.lokasi_nama,
      waktu_scan: r.waktu_scan,
      status: r.status,
      jarak_meter: r.jarak_meter,
      accuracy: r.accuracy,
      latitude: r.latitude,
      longitude: r.longitude,
      sumber: r.sumber,
      foto_lokasi: r.foto_lokasi ? (signedUrls[r.foto_lokasi] || null) : null,
      lampiran: r.lampiran ? (signedUrls[r.lampiran] || null) : null,
      lampiran_nama: r.lampiran_nama || null,
      catatan: r.catatan,
      dibuat_pada: r.dibuat_pada,
    }));

    return sendSuccess(res, 'Rekap berhasil dimuat', {
      data,
      total,
      page,
      limit,
      total_pages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error('getRekapDetail error:', error);
    return sendError(res, 'Gagal memuat rekap', 500);
  }
}

async function getRekapRingkasan(req, res) {
  try {
    const { bulan } = req.query; // YYYY-MM
    if (!bulan) {
      return sendError(res, 'Parameter bulan (YYYY-MM) wajib diisi', 422);
    }

    const [year, month] = bulan.split('-').map(Number);
    const startDate = `${bulan}-01`;
    const endOfMonth = dayjs(startDate).endOf('month').format('YYYY-MM-DD');
    const today = getToday();
    const yesterday = dayjs(today).subtract(1, 'day').format('YYYY-MM-DD');
    const countUpTo = yesterday < endOfMonth ? yesterday : endOfMonth;

    // Get all peserta absen
    const [users] = await pool.query(
      `SELECT id, nama, nip_email, aktif, tanggal_mulai, tanggal_berhenti, hari_kerja, shift_default_id
       FROM users WHERE aktif = 1 AND tanggal_mulai IS NOT NULL AND hari_kerja IS NOT NULL
       ORDER BY nama`
    );

    // Get all attendance records for the month
    const [attendances] = await pool.query(
      'SELECT user_id, tanggal, status FROM attendances WHERE tanggal >= ? AND tanggal <= ?',
      [startDate, endOfMonth]
    );

    // Build attendance map
    const attMap = {};
    for (const att of attendances) {
      const key = `${att.user_id}_${dayjs(att.tanggal).format('YYYY-MM-DD')}`;
      attMap[key] = att.status;
    }

    // Get holidays and exceptions for the month
    const [holidays] = await pool.query(
      'SELECT tanggal FROM holidays WHERE tanggal >= ? AND tanggal <= ?',
      [startDate, endOfMonth]
    );
    const holidaySet = new Set(holidays.map((h) => dayjs(h.tanggal).format('YYYY-MM-DD')));

    const [exceptions] = await pool.query(
      'SELECT user_id, tanggal, tipe FROM schedule_exceptions WHERE tanggal >= ? AND tanggal <= ?',
      [startDate, endOfMonth]
    );
    const excMap = {};
    for (const exc of exceptions) {
      const key = `${exc.user_id}_${dayjs(exc.tanggal).format('YYYY-MM-DD')}`;
      excMap[key] = exc.tipe;
    }

    const result = [];

    for (const user of users) {
      if (!isPesertaAbsen(user)) continue;

      const hariKerja = typeof user.hari_kerja === 'string' ? JSON.parse(user.hari_kerja) : user.hari_kerja;

      let hariTerjadwal = 0, hadir = 0, terlambat = 0, izin = 0, sakit = 0, alpha = 0;

      let d = dayjs(startDate);
      while (d.format('YYYY-MM-DD') <= endOfMonth) {
        const dateStr = d.format('YYYY-MM-DD');

        // Skip if before user start or after user end
        if (user.tanggal_mulai && dateStr < user.tanggal_mulai) { d = d.add(1, 'day'); continue; }
        if (user.tanggal_berhenti && dateStr > user.tanggal_berhenti) { d = d.add(1, 'day'); continue; }

        const attKey = `${user.id}_${dateStr}`;
        const excKey = `${user.id}_${dateStr}`;
        const hasRecord = attMap[attKey];

        // Determine if scheduled
        let scheduled = false;
        if (excMap[excKey]) {
          scheduled = excMap[excKey] === 'masuk';
        } else if (holidaySet.has(dateStr)) {
          scheduled = false;
        } else {
          const dow = d.isoWeekday();
          scheduled = hariKerja.includes(dow);
        }

        // Days with records count as scheduled (per PRD 5.6)
        if (hasRecord) {
          scheduled = true;
        }

        if (scheduled) {
          hariTerjadwal++;
          if (hasRecord) {
            if (hasRecord === 'Hadir') hadir++;
            else if (hasRecord === 'Terlambat') terlambat++;
            else if (hasRecord === 'Izin') izin++;
            else if (hasRecord === 'Sakit') sakit++;
          } else if (dateStr <= countUpTo) {
            alpha++;
          }
        }

        d = d.add(1, 'day');
      }

      result.push({
        user_id: user.id,
        nama: user.nama,
        nip_email: user.nip_email,
        hari_terjadwal: hariTerjadwal,
        hadir,
        terlambat,
        izin,
        sakit,
        alpha,
      });
    }

    return sendSuccess(res, 'Ringkasan berhasil dimuat', {
      bulan,
      keterangan: bulan === dayjs(today).format('YYYY-MM') ? `Data per tanggal ${yesterday}` : null,
      data: result,
    });
  } catch (error) {
    console.error('getRekapRingkasan error:', error);
    return sendError(res, 'Gagal memuat ringkasan', 500);
  }
}

async function exportRekapDetail(req, res) {
  try {
    const { format, start_date, end_date, user_id, shift_id, status } = req.query;

    if (!['xlsx', 'csv'].includes(format)) {
      return sendError(res, 'Format harus xlsx atau csv', 422);
    }

    let query = `
      SELECT a.tanggal, u.nama, u.nip_email, s.nama as shift_nama,
             a.waktu_scan, a.status, a.jarak_meter, a.sumber
      FROM attendances a
      JOIN users u ON a.user_id = u.id
      JOIN shifts s ON a.shift_id = s.id
      WHERE 1=1
    `;
    const params = [];

    if (start_date) { query += ' AND a.tanggal >= ?'; params.push(start_date); }
    if (end_date) { query += ' AND a.tanggal <= ?'; params.push(end_date); }
    if (user_id) { query += ' AND a.user_id = ?'; params.push(parseInt(user_id, 10)); }
    if (shift_id) { query += ' AND a.shift_id = ?'; params.push(parseInt(shift_id, 10)); }
    if (status) { query += ' AND a.status = ?'; params.push(status); }

    query += ' ORDER BY a.tanggal DESC, u.nama ASC';

    const [records] = await pool.query(query, params);

    if (records.length === 0) {
      return sendError(res, 'Tidak ada data untuk diekspor', 404);
    }

    const columns = ['Tanggal', 'Nama', 'NIP/Email', 'Shift', 'Waktu Absen', 'Status', 'Jarak (m)', 'Sumber'];

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Rekap Absensi');

      sheet.addRow(columns);
      // Style header
      sheet.getRow(1).font = { bold: true };

      records.forEach((r) => {
        sheet.addRow([
          dayjs(r.tanggal).format('YYYY-MM-DD'),
          r.nama,
          r.nip_email,
          r.shift_nama,
          r.waktu_scan ? dayjs(r.waktu_scan).format('HH:mm:ss') : '-',
          r.status,
          r.jarak_meter != null ? parseFloat(r.jarak_meter).toFixed(1) : '-',
          r.sumber,
        ]);
      });

      // Auto-width columns
      sheet.columns.forEach((col) => {
        let maxLen = 10;
        col.eachCell((cell) => {
          const len = cell.value ? cell.value.toString().length : 0;
          if (len > maxLen) maxLen = len;
        });
        col.width = maxLen + 2;
      });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename=rekap-absensi.xlsx');

      await workbook.xlsx.write(res);
      return res.end();
    }

    // CSV
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=rekap-absensi.csv');

    // UTF-8 BOM
    res.write('\uFEFF');

    const rows = records.map((r) => [
      dayjs(r.tanggal).format('YYYY-MM-DD'),
      r.nama,
      r.nip_email,
      r.shift_nama,
      r.waktu_scan ? dayjs(r.waktu_scan).format('HH:mm:ss') : '-',
      r.status,
      r.jarak_meter != null ? parseFloat(r.jarak_meter).toFixed(1) : '-',
      r.sumber,
    ]);

    stringify([columns, ...rows], { delimiter: ',' }, (err, output) => {
      if (err) {
        return sendError(res, 'Gagal membuat CSV', 500);
      }
      res.write(output);
      res.end();
    });
  } catch (error) {
    console.error('exportRekapDetail error:', error);
    return sendError(res, 'Gagal mengekspor rekap', 500);
  }
}

async function exportRekapRingkasan(req, res) {
  try {
    const { format, bulan } = req.query;

    if (!['xlsx', 'csv'].includes(format)) {
      return sendError(res, 'Format harus xlsx atau csv', 422);
    }

    if (!bulan) {
      return sendError(res, 'Parameter bulan wajib diisi', 422);
    }

    // Reuse the ringkasan logic - create a mock req/res
    const mockReq = { query: { bulan }, user: req.user };
    let ringkasanData = null;

    const mockRes = {
      status: () => mockRes,
      json: (data) => { ringkasanData = data; },
    };

    // Actually let's just duplicate the core logic to avoid complexity
    const [year2, month2] = bulan.split('-').map(Number);
    const startDate = `${bulan}-01`;
    const endOfMonth = dayjs(startDate).endOf('month').format('YYYY-MM-DD');
    const today = getToday();
    const yesterday = dayjs(today).subtract(1, 'day').format('YYYY-MM-DD');
    const countUpTo = yesterday < endOfMonth ? yesterday : endOfMonth;

    const [users2] = await pool.query(
      `SELECT id, nama, nip_email, aktif, tanggal_mulai, tanggal_berhenti, hari_kerja, shift_default_id
       FROM users WHERE aktif = 1 AND tanggal_mulai IS NOT NULL AND hari_kerja IS NOT NULL
       ORDER BY nama`
    );

    const [attendances2] = await pool.query(
      'SELECT user_id, tanggal, status FROM attendances WHERE tanggal >= ? AND tanggal <= ?',
      [startDate, endOfMonth]
    );

    const attMap2 = {};
    for (const att of attendances2) {
      const key = `${att.user_id}_${dayjs(att.tanggal).format('YYYY-MM-DD')}`;
      attMap2[key] = att.status;
    }

    const [holidays2] = await pool.query(
      'SELECT tanggal FROM holidays WHERE tanggal >= ? AND tanggal <= ?', [startDate, endOfMonth]
    );
    const holidaySet2 = new Set(holidays2.map((h) => dayjs(h.tanggal).format('YYYY-MM-DD')));

    const [exceptions2] = await pool.query(
      'SELECT user_id, tanggal, tipe FROM schedule_exceptions WHERE tanggal >= ? AND tanggal <= ?', [startDate, endOfMonth]
    );
    const excMap2 = {};
    for (const exc of exceptions2) {
      excMap2[`${exc.user_id}_${dayjs(exc.tanggal).format('YYYY-MM-DD')}`] = exc.tipe;
    }

    const result2 = [];

    for (const user of users2) {
      if (!isPesertaAbsen(user)) continue;
      const hariKerja = typeof user.hari_kerja === 'string' ? JSON.parse(user.hari_kerja) : user.hari_kerja;
      let ht = 0, h = 0, t = 0, i = 0, s = 0, a = 0;

      let d = dayjs(startDate);
      while (d.format('YYYY-MM-DD') <= endOfMonth) {
        const ds = d.format('YYYY-MM-DD');
        if (user.tanggal_mulai && ds < user.tanggal_mulai) { d = d.add(1, 'day'); continue; }
        if (user.tanggal_berhenti && ds > user.tanggal_berhenti) { d = d.add(1, 'day'); continue; }

        const ak = `${user.id}_${ds}`;
        const rec = attMap2[ak];
        let sched = false;

        if (excMap2[ak]) { sched = excMap2[ak] === 'masuk'; }
        else if (holidaySet2.has(ds)) { sched = false; }
        else { sched = hariKerja.includes(d.isoWeekday()); }

        if (rec) sched = true;

        if (sched) {
          ht++;
          if (rec === 'Hadir') h++;
          else if (rec === 'Terlambat') t++;
          else if (rec === 'Izin') i++;
          else if (rec === 'Sakit') s++;
          else if (!rec && ds <= countUpTo) a++;
        }
        d = d.add(1, 'day');
      }

      result2.push({ nama: user.nama, nip_email: user.nip_email, hari_terjadwal: ht, hadir: h, terlambat: t, izin: i, sakit: s, alpha: a });
    }

    if (result2.length === 0) {
      return sendError(res, 'Tidak ada data untuk diekspor', 404);
    }

    const columns = ['Nama', 'NIP/Email', 'Hari Terjadwal', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpha'];

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Ringkasan Bulanan');

      sheet.addRow(columns);
      sheet.getRow(1).font = { bold: true };

      result2.forEach((r) => {
        sheet.addRow([r.nama, r.nip_email, r.hari_terjadwal, r.hadir, r.terlambat, r.izin, r.sakit, r.alpha]);
      });

      sheet.columns.forEach((col) => {
        let maxLen = 10;
        col.eachCell((cell) => {
          const len = cell.value ? cell.value.toString().length : 0;
          if (len > maxLen) maxLen = len;
        });
        col.width = maxLen + 2;
      });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=ringkasan-${bulan}.xlsx`);

      await workbook.xlsx.write(res);
      return res.end();
    }

    // CSV
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=ringkasan-${bulan}.csv`);
    res.write('\uFEFF');

    const rows = result2.map((r) => [r.nama, r.nip_email, r.hari_terjadwal, r.hadir, r.terlambat, r.izin, r.sakit, r.alpha]);
    stringify([columns, ...rows], { delimiter: ',' }, (err, output) => {
      if (err) return sendError(res, 'Gagal membuat CSV', 500);
      res.write(output);
      res.end();
    });
  } catch (error) {
    console.error('exportRekapRingkasan error:', error);
    return sendError(res, 'Gagal mengekspor ringkasan', 500);
  }
}

module.exports = { getRekapDetail, getRekapRingkasan, exportRekapDetail, exportRekapRingkasan };
