/**
 * Helper format tanggal & waktu Bahasa Indonesia.
 * Semua tanggal "harian" diperlakukan sebagai string YYYY-MM-DD agar tidak
 * bergeser satu hari karena konversi timezone.
 */

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Date lokal -> 'YYYY-MM-DD' (tanpa konversi UTC). */
export function toDateKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * Terima 'YYYY-MM-DD' maupun ISO datetime dari API ('2026-01-01T00:00:00.000Z').
 * Bagian tanggal diambil apa adanya: kolom DATE MySQL dikirim sebagai tengah
 * malam UTC, sehingga memotong 10 karakter pertama menghindari geser hari.
 */
export function toDateKeyString(value) {
  if (!value) return '';
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
    return '';
  }
  if (value instanceof Date) return toDateKey(value);
  return '';
}

/** 'YYYY-MM-DD' / ISO datetime -> Date lokal (jam 12 siang agar aman dari DST). */
export function fromDateKey(key) {
  const key10 = toDateKeyString(key);
  if (!key10) return null;
  const [y, m, d] = key10.split('-').map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d, 12, 0, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function todayKey() {
  return toDateKey(new Date());
}

export function monthKeyOf(dateKey) {
  return String(dateKey || '').slice(0, 7);
}

export function addDaysKey(dateKey, amount) {
  const base = fromDateKey(dateKey);
  if (!base) return dateKey;
  base.setDate(base.getDate() + amount);
  return toDateKey(base);
}

/** 'Senin, 24 November 2026' */
export function formatFullDate(dateKey) {
  const d = fromDateKey(dateKey);
  if (!d) return '-';
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

/** '24 Nov 2026' */
export function formatShortDate(dateKey) {
  const d = fromDateKey(dateKey);
  if (!d) return '-';
  return `${d.getDate()} ${BULAN[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
}

/** 'November 2026' */
export function formatMonthLabel(monthKey) {
  const [y, m] = String(monthKey || '').split('-').map(Number);
  if (!y || !m) return '-';
  return `${BULAN[m - 1]} ${y}`;
}

/** 'Senin' */
export function formatWeekday(dateKey) {
  const d = fromDateKey(dateKey);
  return d ? HARI[d.getDay()] : '-';
}

/** Jam dari DATETIME MySQL / ISO -> 'HH:mm'. */
export function formatClock(value) {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{2}:\d{2}/.test(value)) return value.slice(0, 5);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** 'HH:mm' dari kolom TIME MySQL. */
export function formatTimeOnly(value) {
  if (!value) return '';
  return String(value).slice(0, 5);
}

export function formatDateTime(value) {
  if (!value) return '-';
  const d = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return '-';
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()} · ${pad2(
    d.getHours()
  )}:${pad2(d.getMinutes())}`;
}

/** Label relatif untuk pemisah hari di chat. */
export function formatDayDivider(value) {
  if (!value) return '';
  const d = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const same = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (same(d, now)) return 'HARI INI';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (same(d, yesterday)) return 'KEMARIN';
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`.toUpperCase();
}

/** Daftar hari kerja ISO (1=Senin ... 7=Minggu) -> 'Senin - Sabtu (6 hari)'. */
export function formatHariKerja(hariKerja) {
  let list = hariKerja;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list);
    } catch {
      list = null;
    }
  }
  if (!Array.isArray(list) || list.length === 0) return '-';
  const iso = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
  const sorted = [...new Set(list.map(Number))].filter((n) => n >= 1 && n <= 7).sort((a, b) => a - b);
  if (sorted.length === 0) return '-';
  if (sorted.length === 7) return 'Setiap hari (7 hari)';
  const names = sorted.map((n) => iso[n - 1]);
  const isConsecutive = sorted.every((n, i) => i === 0 || n === sorted[i - 1] + 1);
  const label = isConsecutive && sorted.length > 2 ? `${names[0]} - ${names[names.length - 1]}` : names.join(', ');
  return `${label} (${sorted.length} hari)`;
}

export function formatFileSize(bytes) {
  const n = Number(bytes);
  if (!n || Number.isNaN(n)) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function initialsOf(name) {
  return (name || '?')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/** Nilai kosong selalu tampil sebagai '-'. */
export function orDash(value) {
  if (value === null || value === undefined) return '-';
  const text = String(value).trim();
  return text === '' ? '-' : text;
}