const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { logAudit } = require('../../utils/audit');

async function getHolidays(req, res) {
  try {
    const { year } = req.query;
    let query = 'SELECT * FROM holidays';
    const params = [];

    if (year) {
      query += ' WHERE YEAR(tanggal) = ?';
      params.push(parseInt(year, 10));
    }

    query += ' ORDER BY tanggal ASC';
    const [holidays] = await pool.query(query, params);
    return sendSuccess(res, 'Daftar hari libur berhasil dimuat', holidays);
  } catch (error) {
    console.error('getHolidays error:', error);
    return sendError(res, 'Gagal memuat hari libur', 500);
  }
}

async function createHoliday(req, res) {
  try {
    const { tanggal, nama, catatan } = req.body;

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

    await logAudit(req.user.id, 'tambah_hari_libur', 'holidays', result.insertId, null, { tanggal, nama });

    return sendSuccess(res, 'Hari libur berhasil ditambahkan', {
      id: result.insertId,
      tanggal,
      nama,
      catatan,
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
    const { tanggal, nama, catatan } = req.body;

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

    await logAudit(req.user.id, 'ubah_hari_libur', 'holidays', id, existing[0], { tanggal, nama, catatan });

    return sendSuccess(res, 'Hari libur berhasil diubah');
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

module.exports = { getHolidays, createHoliday, updateHoliday, deleteHoliday };
