const pool = require('../config/database');

/**
 * Log admin action to audit_logs table
 * @param {number} adminId 
 * @param {string} aksi - e.g., 'reset_password', 'ubah_role', 'absen_manual'
 * @param {string|null} targetTabel 
 * @param {string|number|null} targetId 
 * @param {object|null} nilaiLama 
 * @param {object|null} nilaiBaru 
 */
async function logAudit(adminId, aksi, targetTabel = null, targetId = null, nilaiLama = null, nilaiBaru = null) {
  try {
    await pool.query(
      `INSERT INTO audit_logs (admin_id, aksi, target_tabel, target_id, nilai_lama, nilai_baru)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        adminId,
        aksi,
        targetTabel,
        targetId ? String(targetId) : null,
        nilaiLama ? JSON.stringify(nilaiLama) : null,
        nilaiBaru ? JSON.stringify(nilaiBaru) : null,
      ]
    );
  } catch (error) {
    console.error('Audit log error:', error.message);
  }
}

module.exports = { logAudit };
