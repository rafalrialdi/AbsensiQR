const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { getToday, dayjs } = require('../../utils/helpers');
const {
  getZonaWaktu,
  isPesertaAbsen,
  toDateStr,
  parseHariKerja,
} = require('../../utils/attendance');
const { getSignedUrls } = require('../../utils/storage');
const { logAudit } = require('../../utils/audit');
const ExcelJS = require('exceljs');
const { stringify } = require('csv-stringify');

const BULAN_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function neutralizeFormula(value) {
  if (typeof value !== 'string') return value;
  if (/^[\s]*[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

function stringifyCsv(rows) {
  return new Promise((resolve, reject) => {
    stringify(rows, { delimiter: ',' }, (err, output) => {
      if (err) reject(err);
      else resolve(output);
    });
  });
}

async function computeRingkasanBulanan(bulan, tz) {
  const startDate = `${bulan}-01`;
  const endOfMonth = dayjs(startDate).endOf('month').format('YYYY-MM-DD');
  const today = getToday(tz);
  const yesterday = dayjs(today).subtract(1, 'day').format('YYYY-MM-DD');
  const countUpTo = yesterday < endOfMonth ? yesterday : endOfMonth;

  const [[users], [attendances], [holidays], [exceptions]] = await Promise.all([
    pool.query(
      `SELECT id, nama, nip_email, aktif, tanggal_mulai, tanggal_berhenti, hari_kerja, shift_default_id
       FROM users WHERE aktif = 1 AND tanggal_mulai IS NOT NULL AND hari_kerja IS NOT NULL
       ORDER BY nama`
    ),
    pool.query(
      'SELECT user_id, tanggal, status FROM attendances WHERE tanggal >= ? AND tanggal <= ?',
      [startDate, endOfMonth]
    ),
    pool.query(
      'SELECT tanggal FROM holidays WHERE tanggal >= ? AND tanggal <= ?',
      [startDate, endOfMonth]
    ),
    pool.query(
      'SELECT user_id, tanggal, tipe FROM schedule_exceptions WHERE tanggal >= ? AND tanggal <= ?',
      [startDate, endOfMonth]
    ),
  ]);

  const attMap = {};
  for (const att of attendances) {
    const key = `${att.user_id}_${toDateStr(att.tanggal)}`;
    attMap[key] = att.status;
  }

  const holidaySet = new Set(holidays.map((h) => toDateStr(h.tanggal)));

  const excMap = {};
  for (const exc of exceptions) {
    excMap[`${exc.user_id}_${toDateStr(exc.tanggal)}`] = exc.tipe;
  }

  const result = [];

  for (const user of users) {
    if (!isPesertaAbsen(user)) continue;

    const hariKerja = parseHariKerja(user.hari_kerja) || [];
    const mulaiStr = toDateStr(user.tanggal_mulai);
    const berhentiStr = toDateStr(user.tanggal_berhenti);

    let hariTerjadwal = 0;
    let hadir = 0;
    let terlambat = 0;
    let izin = 0;
    let sakit = 0;
    let alpha = 0;

    let d = dayjs(startDate);
    while (d.format('YYYY-MM-DD') <= endOfMonth) {
      const dateStr = d.format('YYYY-MM-DD');

      if (mulaiStr && dateStr < mulaiStr) {
        d = d.add(1, 'day');
        continue;
      }
      if (berhentiStr && dateStr > berhentiStr) {
        d = d.add(1, 'day');
        continue;
      }

      const attKey = `${user.id}_${dateStr}`;
      const hasRecord = attMap[attKey];

      let scheduled = false;
      if (excMap[attKey]) {
        scheduled = excMap[attKey] === 'masuk';
      } else if (holidaySet.has(dateStr)) {
        scheduled = false;
      } else {
        scheduled = hariKerja.includes(d.isoWeekday());
      }

      // Days with records always count as scheduled (PRD 5.6)
      if (hasRecord) {
        scheduled = true;
      }

      if (scheduled) {
        if (hasRecord) {
          hariTerjadwal++;
          if (hasRecord === 'Hadir') hadir++;
          else if (hasRecord === 'Terlambat') terlambat++;
          else if (hasRecord === 'Izin') izin++;
          else if (hasRecord === 'Sakit') sakit++;
        } else if (dateStr <= countUpTo) {
          hariTerjadwal++;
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

  const isCurrentMonth = bulan === dayjs(today).format('YYYY-MM');
  return {
    data: result,
    keterangan: isCurrentMonth ? `Data per tanggal ${yesterday}` : null,
  };
}

async function getRekapDetail(req, res) {
  try {
    const { start_date, end_date, user_id, shift_id, status, page: pageStr, limit: limitStr } = req.query;
    const page = Math.max(1, parseInt(pageStr, 10) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(limitStr, 10) || 20));
    const offset = (page - 1) * limit;

    if (start_date && !DATE_RE.test(start_date)) {
      return sendError(res, 'Format start_date tidak valid (YYYY-MM-DD)', 422);
    }
    if (end_date && !DATE_RE.test(end_date)) {
      return sendError(res, 'Format end_date tidak valid (YYYY-MM-DD)', 422);
    }

    let parsedUserId = null;
    if (user_id) {
      parsedUserId = parseInt(user_id, 10);
      if (!Number.isInteger(parsedUserId) || parsedUserId < 1) {
        return sendError(res, 'Parameter user_id tidak valid', 422);
      }
    }

    let parsedShiftId = null;
    if (shift_id) {
      parsedShiftId = parseInt(shift_id, 10);
      if (!Number.isInteger(parsedShiftId) || parsedShiftId < 1) {
        return sendError(res, 'Parameter shift_id tidak valid', 422);
      }
    }

    let query = `
      SELECT a.*, u.nama, u.nip_email, u.jabatan, u.foto_profil,
             s.nama as shift_nama, s.jam_masuk as shift_jam_masuk, s.jam_pulang as shift_jam_pulang,
             l.nama as lokasi_nama,
             creator.nama as dibuat_oleh_nama
      FROM attendances a
      JOIN users u ON a.user_id = u.id
      JOIN shifts s ON a.shift_id = s.id
      LEFT JOIN locations l ON a.lokasi_id = l.id
      LEFT JOIN users creator ON a.dibuat_oleh = creator.id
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
    if (parsedUserId !== null) {
      query += ' AND a.user_id = ?';
      countQuery += ' AND a.user_id = ?';
      params.push(parsedUserId);
      countParams.push(parsedUserId);
    }
    if (parsedShiftId !== null) {
      query += ' AND a.shift_id = ?';
      countQuery += ' AND a.shift_id = ?';
      params.push(parsedShiftId);
      countParams.push(parsedShiftId);
    }
    if (status) {
      query += ' AND a.status = ?';
      countQuery += ' AND a.status = ?';
      params.push(status);
      countParams.push(status);
    }

    query += ' ORDER BY a.tanggal DESC, a.dibuat_pada DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const [[records], [countResult]] = await Promise.all([
      pool.query(query, params),
      pool.query(countQuery, countParams),
    ]);
    const total = countResult[0].total;

    const paths = [];
    for (const r of records) {
      if (r.foto_lokasi) paths.push(r.foto_lokasi);
      if (r.lampiran) paths.push(r.lampiran);
      if (r.foto_profil) paths.push(r.foto_profil);
    }
    const signedUrls = await getSignedUrls(paths);

    const data = records.map((r) => ({
      id: r.id,
      tanggal: toDateStr(r.tanggal),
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
      dibuat_oleh_nama: r.sumber === 'manual' ? (r.dibuat_oleh_nama || null) : null,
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
    const { bulan } = req.query;
    if (!bulan || !BULAN_RE.test(bulan)) {
      return sendError(res, 'Parameter bulan wajib diisi dengan format YYYY-MM', 422);
    }

    const tz = await getZonaWaktu();
    const { data, keterangan } = await computeRingkasanBulanan(bulan, tz);

    return sendSuccess(res, 'Ringkasan berhasil dimuat', {
      bulan,
      keterangan,
      data,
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
    if (start_date && !DATE_RE.test(start_date)) {
      return sendError(res, 'Format start_date tidak valid (YYYY-MM-DD)', 422);
    }
    if (end_date && !DATE_RE.test(end_date)) {
      return sendError(res, 'Format end_date tidak valid (YYYY-MM-DD)', 422);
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
    if (user_id) {
      const parsedUserId = parseInt(user_id, 10);
      if (!Number.isInteger(parsedUserId) || parsedUserId < 1) {
        return sendError(res, 'Parameter user_id tidak valid', 422);
      }
      query += ' AND a.user_id = ?';
      params.push(parsedUserId);
    }
    if (shift_id) {
      const parsedShiftId = parseInt(shift_id, 10);
      if (!Number.isInteger(parsedShiftId) || parsedShiftId < 1) {
        return sendError(res, 'Parameter shift_id tidak valid', 422);
      }
      query += ' AND a.shift_id = ?';
      params.push(parsedShiftId);
    }
    if (status) { query += ' AND a.status = ?'; params.push(status); }

    query += ' ORDER BY a.tanggal DESC, u.nama ASC';

    const [records] = await pool.query(query, params);

    if (records.length === 0) {
      return sendError(res, 'Tidak ada data untuk diekspor', 404);
    }

    const tz = await getZonaWaktu();
    const columns = ['Tanggal', 'Nama', 'NIP/Email', 'Shift', 'Waktu Absen', 'Status', 'Jarak (m)', 'Sumber'];
    const rows = records.map((r) => [
      toDateStr(r.tanggal),
      neutralizeFormula(r.nama),
      neutralizeFormula(r.nip_email),
      neutralizeFormula(r.shift_nama),
      r.waktu_scan ? dayjs(r.waktu_scan).tz(tz).format('HH:mm:ss') : '-',
      neutralizeFormula(r.status),
      r.jarak_meter != null ? parseFloat(r.jarak_meter).toFixed(1) : '-',
      neutralizeFormula(r.sumber),
    ]);

    await logAudit(req.user.id, 'EXPORT_REKAP_DETAIL', 'attendances', null, null, {
      format,
      start_date: start_date || null,
      end_date: end_date || null,
      row_count: rows.length,
    });

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Rekap Absensi');

      sheet.addRow(columns);
      sheet.getRow(1).font = { bold: true };
      rows.forEach((row) => sheet.addRow(row));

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

    const csvOutput = await stringifyCsv([columns, ...rows]);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=rekap-absensi.csv');
    return res.send(`\uFEFF${csvOutput}`);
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

    if (!bulan || !BULAN_RE.test(bulan)) {
      return sendError(res, 'Parameter bulan wajib diisi dengan format YYYY-MM', 422);
    }

    const tz = await getZonaWaktu();
    const { data: result } = await computeRingkasanBulanan(bulan, tz);

    if (result.length === 0) {
      return sendError(res, 'Tidak ada data untuk diekspor', 404);
    }

    const columns = ['Nama', 'NIP/Email', 'Hari Terjadwal', 'Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpha'];
    const rows = result.map((r) => [
      neutralizeFormula(r.nama),
      neutralizeFormula(r.nip_email),
      r.hari_terjadwal,
      r.hadir,
      r.terlambat,
      r.izin,
      r.sakit,
      r.alpha,
    ]);

    await logAudit(req.user.id, 'EXPORT_REKAP_RINGKASAN', 'attendances', null, null, {
      format,
      bulan,
      row_count: rows.length,
    });

    if (format === 'xlsx') {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Ringkasan Bulanan');

      sheet.addRow(columns);
      sheet.getRow(1).font = { bold: true };
      rows.forEach((row) => sheet.addRow(row));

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

    const csvOutput = await stringifyCsv([columns, ...rows]);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=ringkasan-${bulan}.csv`);
    return res.send(`\uFEFF${csvOutput}`);
  } catch (error) {
    console.error('exportRekapRingkasan error:', error);
    return sendError(res, 'Gagal mengekspor ringkasan', 500);
  }
}

module.exports = { getRekapDetail, getRekapRingkasan, exportRekapDetail, exportRekapRingkasan };
