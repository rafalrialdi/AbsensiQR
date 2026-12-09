const pool = require('../config/database');

const SENSITIVE_KEYS_RE = /^(kode_qr|password|password_hash|temporary_password|token|secret)$/i;

function redactSecrets(value) {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(redactSecrets);
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = SENSITIVE_KEYS_RE.test(k) ? '[REDACTED]' : redactSecrets(v);
  }
  return out;
}

/**
 * Log admin/security action to audit_logs table
 * @param {number} adminId
 * @param {string} aksi - e.g., 'reset_password', 'ubah_role', 'absen_manual'
 * @param {string|null} targetTabel
 * @param {string|number|null} targetId
 * @param {object|null} nilaiLama
 * @param {object|null} nilaiBaru
 * @param {{ strict?: boolean }} [options]
 */
async function logAudit(
  adminId,
  aksi,
  targetTabel = null,
  targetId = null,
  nilaiLama = null,
  nilaiBaru = null,
  options = {}
) {
  const safeLama = nilaiLama ? JSON.stringify(redactSecrets(nilaiLama)) : null;
  const safeBaru = nilaiBaru ? JSON.stringify(redactSecrets(nilaiBaru)) : null;

  try {
    await pool.query(
      `INSERT INTO audit_logs (admin_id, aksi, target_tabel, target_id, nilai_lama, nilai_baru)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        adminId,
        aksi,
        targetTabel,
        targetId != null ? String(targetId) : null,
        safeLama,
        safeBaru,
      ]
    );
  } catch (error) {
    console.error('[AUDIT_FAILURE]', {
      aksi,
      adminId,
      targetTabel,
      targetId: targetId != null ? String(targetId) : null,
      error: error.message,
    });
    if (options.strict) {
      throw error;
    }
  }
}

module.exports = { logAudit, redactSecrets };
