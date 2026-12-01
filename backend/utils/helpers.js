const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const isoWeek = require('dayjs/plugin/isoWeek');

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isoWeek);

const DEFAULT_TZ = 'Asia/Jakarta';

/**
 * Get "today" date string in YYYY-MM-DD format in a given timezone
 */
function getToday(tz = DEFAULT_TZ) {
  return dayjs().tz(tz).format('YYYY-MM-DD');
}

/**
 * Get current datetime in a given timezone
 */
function getNow(tz = DEFAULT_TZ) {
  return dayjs().tz(tz);
}

/**
 * Calculate Haversine distance between two GPS coordinates (in meters)
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Generate random string using crypto
 */
function generateRandomCode(length = 24) {
  const crypto = require('crypto');
  return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
}

/**
 * Generate random password (readable)
 */
function generateRandomPassword(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  const crypto = require('crypto');
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    result += chars[bytes[i] % chars.length];
  }
  return result;
}

/**
 * Format date to Indonesian locale string
 */
function formatDateID(dateStr) {
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const d = dayjs(dateStr);
  return `${d.date()} ${months[d.month()]} ${d.year()}`;
}

module.exports = {
  dayjs,
  DEFAULT_TZ,
  getToday,
  getNow,
  haversineDistance,
  generateRandomCode,
  generateRandomPassword,
  formatDateID,
};
