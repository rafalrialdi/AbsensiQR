const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { logAudit } = require('../../utils/audit');

async function getHolidays(req, res) {
  try {
    const { year } = req.query;
    let query =
      "SELECT id, DATE_FORMAT(tanggal, '%Y-%m-%d') AS tanggal, nama, catatan, dibuat_pada FROM holidays";
    const params = [];

    if (year !== undefined && year !== '') {
      const yearNumber = Number(year);
      if (!Number.isInteger(yearNumber) || yearNumber < 1900 || yearNumber > 2999) {
        return sendError(res, 'Parameter tahun tidak valid', 422);
      }
      query += ' WHERE YEAR(tanggal) = ?';
      params.push(yearNumber);
    }

    query += ' ORDER BY tanggal ASC';
    const [holidays] = await pool.query(query, params);
    return sendSuccess(res, 'Daftar hari libur berhasil dimuat', holidays);
  } catch (error) {
    console.error('getHolidays error:', error);
    return sendError(res, 'Gagal memuat hari libur', 500);
  }
}

// MySQL DATE dikembalikan sebagai Date; simpan & bandingkan sebagai YYYY-MM-DD agar
// tidak bergeser satu hari karena konversi zona waktu.
function toDateOnly(value) {
  if (typeof value === 'string') return value.slice(0, 10);
  return value;
}

// Dipakai form Hari Libur untuk menampilkan peringatan sebelum menyimpan:
// "Tanggal ini sudah punya absen karyawan (N absen tercatat)".
async function getHolidayImpact(req, res) {
  try {
    const tanggal = toDateOnly(req.query.tanggal);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(tanggal || ''))) {
      return sendError(res, 'Tanggal harus format YYYY-MM-DD', 422);
    }

    const [attendances] = await pool.query(
      'SELECT COUNT(*) AS count FROM attendances WHERE tanggal = ?',
      [tanggal]
    );
    const [existing] = await pool.query('SELECT id FROM holidays WHERE tanggal = ?', [tanggal]);

    return sendSuccess(res, 'Dampak tanggal berhasil diperiksa', {
      tanggal,
      jumlah_absen_ada: attendances[0].count,
      sudah_terdaftar: existing.length > 0,
    });
  } catch (error) {
    console.error('getHolidayImpact error:', error);
    return sendError(res, 'Gagal memeriksa tanggal', 500);
  }
}

async function createHoliday(req, res) {
  try {
    const tanggal = toDateOnly(req.body.tanggal);
    const nama = String(req.body.nama || '').trim();
    const catatan = String(req.body.catatan || '').trim();

    if (!nama) {
      return sendError(res, 'Nama hari libur wajib diisi', 422);
    }

    // Check duplicate
    const [existing] = await pool.query('SELECT id FROM holidays WHERE tanggal = ?', [tanggal]);
    if (existing.length > 0) {
      return sendError(res, 'Tanggal ini sudah terdaftar sebagai hari libur', 409);
    }

    // Check if any attendance exists on this date
    const [attendances] = await pool.query(
      'SELECT COUNT(*) as count FROM attendances WHERE tanggal = ?', [tanggal]
    );

    const [result] = await pool.query(
      'INSERT INTO holidays (tanggal, nama, catatan) VALUES (?, ?, ?)',
      [tanggal, nama, catatan || null]
    );

    await logAudit(req.user.id, 'tambah_hari_libur', 'holidays', result.insertId, null, {
      tanggal,
      nama,
      catatan: catatan || null,
    });

    return sendSuccess(res, 'Hari libur berhasil ditambahkan', {
      id: result.insertId,
      tanggal,
      nama,
      catatan: catatan || null,
      jumlah_absen_ada: attendances[0].count,
    }, 201);
  } catch (error) {
    console.error('createHoliday error:', error);
    return sendError(res, 'Gagal menambahkan hari libur', 500);
  }
}

async function updateHoliday(req, res) {
  try {
    const { id } = req.params;
    const tanggal = toDateOnly(req.body.tanggal);
    const nama = String(req.body.nama || '').trim();
    const catatan = String(req.body.catatan || '').trim();

    if (!nama) {
      return sendError(res, 'Nama hari libur wajib diisi', 422);
    }

    const [existing] = await pool.query('SELECT * FROM holidays WHERE id = ?', [id]);
    if (existing.length === 0) {
      return sendError(res, 'Hari libur tidak ditemukan', 404);
    }

    // Check duplicate tanggal (excluding current)
    const [dup] = await pool.query('SELECT id FROM holidays WHERE tanggal = ? AND id != ?', [tanggal, id]);
    if (dup.length > 0) {
      return sendError(res, 'Tanggal ini sudah terdaftar sebagai hari libur lain', 409);
    }

    await pool.query(
      'UPDATE holidays SET tanggal = ?, nama = ?, catatan = ? WHERE id = ?',
      [tanggal, nama, catatan || null, id]
    );

    await logAudit(req.user.id, 'ubah_hari_libur', 'holidays', id, existing[0], {
      tanggal,
      nama,
      catatan: catatan || null,
    });

    return sendSuccess(res, 'Hari libur berhasil diubah', {
      id: Number(id),
      tanggal,
      nama,
      catatan: catatan || null,
    });
  } catch (error) {
    console.error('updateHoliday error:', error);
    return sendError(res, 'Gagal mengubah hari libur', 500);
  }
}

async function deleteHoliday(req, res) {
  try {
    const { id } = req.params;

    const [existing] = await pool.query('SELECT * FROM holidays WHERE id = ?', [id]);
    if (existing.length === 0) {
      return sendError(res, 'Hari libur tidak ditemukan', 404);
    }

    await pool.query('DELETE FROM holidays WHERE id = ?', [id]);

    await logAudit(req.user.id, 'hapus_hari_libur', 'holidays', id, existing[0], null);

    return sendSuccess(res, 'Hari libur berhasil dihapus');
  } catch (error) {
    console.error('deleteHoliday error:', error);
    return sendError(res, 'Gagal menghapus hari libur', 500);
  }
}

module.exports = { getHolidays, getHolidayImpact, createHoliday, updateHoliday, deleteHoliday };
