const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');

/**
 * GET /api/admin/audit-logs
 * Paginated audit log viewer for administrators
 */
async function getAuditLogs(req, res) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
    const offset = (page - 1) * limit;
    const aksi = typeof req.query.aksi === 'string' && req.query.aksi.trim() ? req.query.aksi.trim() : null;

    const where = aksi ? 'WHERE a.aksi = ?' : '';
    const params = aksi ? [aksi] : [];

    const [[countRows], [rows]] = await Promise.all([
      pool.query(`SELECT COUNT(*) AS total FROM audit_logs a ${where}`, params),
      pool.query(
        `SELECT a.id, a.admin_id, u.nama AS actor_nama, u.nip_email AS actor_nip_email,
                a.aksi, a.target_tabel, a.target_id, a.nilai_lama, a.nilai_baru, a.dibuat_pada
         FROM audit_logs a
         LEFT JOIN users u ON a.admin_id = u.id
         ${where}
         ORDER BY a.id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      ),
    ]);

    return sendSuccess(res, 'Data audit log berhasil diambil', {
      logs: rows,
      pagination: {
        page,
        limit,
        total: countRows[0].total,
        total_pages: Math.ceil(countRows[0].total / limit),
      },
    });
  } catch (error) {
    console.error('Get audit logs error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
}

module.exports = { getAuditLogs };
