const crypto = require('crypto');
const QRCode = require('qrcode');
const pool = require('../../config/database');
const { sendSuccess, sendError } = require('../../utils/response');
const { generateRandomCode } = require('../../utils/helpers');
const { logAudit } = require('../../utils/audit');

/**
 * GET /api/admin/locations
 * List all locations
 */
const getLocations = async (req, res) => {
  try {
    const [locations] = await pool.query(
      `SELECT id, nama, latitude, longitude, radius_meter, kode_qr, aktif, dibuat_pada
       FROM locations
       ORDER BY aktif DESC, nama ASC`
    );

    return sendSuccess(res, 'Daftar lokasi berhasil diambil', { locations });
  } catch (error) {
    console.error('Get locations error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * PUT /api/admin/locations/:id
 * Update location
 */
const updateLocation = async (req, res) => {
  try {
    const { id } = req.params;
    const { nama, latitude, longitude, radius_meter } = req.body;

    // Check location exists
    const [existing] = await pool.query(
      'SELECT * FROM locations WHERE id = ? LIMIT 1',
      [id]
    );
    if (existing.length === 0) {
      return sendError(res, 'Lokasi tidak ditemukan', 404);
    }

    const oldLocation = existing[0];

    const updatedNama = nama !== undefined ? nama : oldLocation.nama;
    const updatedLat = latitude !== undefined ? latitude : oldLocation.latitude;
    const updatedLng = longitude !== undefined ? longitude : oldLocation.longitude;
    const updatedRadius = radius_meter !== undefined ? radius_meter : oldLocation.radius_meter;

    await pool.query(
      `UPDATE locations SET nama = ?, latitude = ?, longitude = ?, radius_meter = ?
       WHERE id = ?`,
      [updatedNama, updatedLat, updatedLng, updatedRadius, id]
    );

    await logAudit(req.user.id, 'UPDATE_LOCATION', 'locations', id,
      { nama: oldLocation.nama, latitude: oldLocation.latitude, longitude: oldLocation.longitude, radius_meter: oldLocation.radius_meter },
      { nama: updatedNama, latitude: updatedLat, longitude: updatedLng, radius_meter: updatedRadius }
    );

    return sendSuccess(res, 'Lokasi berhasil diperbarui');
  } catch (error) {
    console.error('Update location error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * GET /api/admin/locations/:id/qr
 * Generate QR code image (base64 PNG) from kode_qr
 */
const getQRCode = async (req, res) => {
  try {
    const { id } = req.params;

    const [locations] = await pool.query(
      'SELECT id, nama, kode_qr FROM locations WHERE id = ? LIMIT 1',
      [id]
    );
    if (locations.length === 0) {
      return sendError(res, 'Lokasi tidak ditemukan', 404);
    }

    const location = locations[0];

    // Generate QR code as base64 PNG
    const qrDataUrl = await QRCode.toDataURL(location.kode_qr, {
      width: 400,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });

    await logAudit(req.user.id, 'GET_QR_CODE', 'locations', id, null, {
      lokasi_nama: location.nama,
    });

    return sendSuccess(res, 'QR code berhasil dibuat', {
      lokasi_id: location.id,
      nama: location.nama,
      kode_qr: location.kode_qr,
      qr_image: qrDataUrl,
    });
  } catch (error) {
    console.error('Get QR code error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

/**
 * POST /api/admin/locations/:id/regenerate
 * Regenerate kode_qr with a new random code
 */
const regenerateQR = async (req, res) => {
  try {
    const { id } = req.params;

    // Check location exists
    const [locations] = await pool.query(
      'SELECT id, nama, kode_qr FROM locations WHERE id = ? LIMIT 1',
      [id]
    );
    if (locations.length === 0) {
      return sendError(res, 'Lokasi tidak ditemukan', 404);
    }

    const location = locations[0];
    const oldKodeQR = location.kode_qr;

    // Generate new random code
    const newKodeQR = generateRandomCode(24);

    await pool.query(
      'UPDATE locations SET kode_qr = ? WHERE id = ?',
      [newKodeQR, id]
    );

    const oldPrefix = crypto.createHash('sha256').update(String(oldKodeQR)).digest('hex').slice(0, 12);
    const newPrefix = crypto.createHash('sha256').update(String(newKodeQR)).digest('hex').slice(0, 12);

    await logAudit(req.user.id, 'REGENERATE_QR', 'locations', id,
      { kode_qr_sha256_prefix: oldPrefix },
      { kode_qr_sha256_prefix: newPrefix }
    );

    // Generate new QR image
    const qrDataUrl = await QRCode.toDataURL(newKodeQR, {
      width: 400,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    });

    return sendSuccess(res, 'Kode QR berhasil dibuat ulang', {
      lokasi_id: location.id,
      nama: location.nama,
      kode_qr: newKodeQR,
      qr_image: qrDataUrl,
    });
  } catch (error) {
    console.error('Regenerate QR error:', error);
    return sendError(res, 'Terjadi kesalahan pada server', 500);
  }
};

module.exports = {
  getLocations,
  updateLocation,
  getQRCode,
  regenerateQR,
};
