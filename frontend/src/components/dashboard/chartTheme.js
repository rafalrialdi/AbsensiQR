import {
  Chart,
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';

/**
 * Registrasi Chart.js dilakukan sekali (tree-shaking friendly):
 * hanya controller, elemen, skala, dan plugin yang benar-benar dipakai.
 */
let registered = false;

export function registerCharts() {
  if (registered) return;
  Chart.register(
    LineController,
    BarController,
    DoughnutController,
    LineElement,
    PointElement,
    BarElement,
    ArcElement,
    CategoryScale,
    LinearScale,
    Tooltip,
    Legend
  );

  Chart.defaults.font.family = 'Figtree, system-ui, sans-serif';
  Chart.defaults.font.size = 12;
  Chart.defaults.color = '#5F6C92';
  registered = true;
}

/** Baca token warna dari CSS variable Tailwind; fallback ke nilai hex token. */
function readVar(name, fallback) {
  if (typeof window === 'undefined' || !document?.documentElement) return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

let cachedColors = null;

/** Warna diambil dari token status yang sama dengan StatusBadge. */
export function chartColors() {
  if (cachedColors) return cachedColors;
  cachedColors = {
    hadir: readVar('--color-mint', '#21B573'),
    terlambat: readVar('--color-saffron', '#FFB020'),
    izin: readVar('--color-sky', '#4A90F0'),
    sakit: readVar('--color-lilac', '#B8A6FF'),
    belumAbsen: readVar('--color-mist', '#B9C4E8'),
    alpha: readVar('--color-tomato', '#FF5A4E'),
    ink: readVar('--color-ink', '#0E1A44'),
    inkSoft: readVar('--color-ink-soft', '#3D4A7A'),
    muted: readVar('--color-ink-muted', '#5F6C92'),
    grid: '#EDF1FB',
    surface: readVar('--color-surface', '#FFFFFF'),
  };
  return cachedColors;
}

/** Ubah hex (#RRGGBB) menjadi rgba dengan alpha tertentu. */
export function hexToRgba(hex, alpha) {
  const clean = String(hex).replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(num)) return `rgba(95, 108, 146, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const NAMA_BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

/** "2026-11-24" -> "24 November 2026" (untuk tooltip). */
export function tanggalPanjang(iso) {
  if (!iso) return '';
  const [tahun, bulan, hari] = iso.split('-').map(Number);
  if (!tahun || !bulan || !hari) return iso;
  return `${hari} ${NAMA_BULAN[bulan - 1]} ${tahun}`;
}

/** Label sumbu X: tanggal singkat ("11", "12"). */
export function tanggalSingkat(iso) {
  if (!iso) return '';
  return String(Number(iso.slice(8, 10)));
}

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * react-chartjs-2 v5+ mengembalikan instance Chart langsung, versi lama
 * mengembalikan objek { chart }. Helper ini menerima keduanya.
 */
export function resolveChart(instance) {
  if (!instance) return null;
  if (typeof instance.update === 'function') return instance;
  if (instance.chart && typeof instance.chart.update === 'function') return instance.chart;
  return null;
}

/** Redraw murah tanpa recompute layout (dipakai saat plugin progress berubah). */
export function redrawChart(chart) {
  if (!chart) return;
  if (typeof chart.draw === 'function') chart.draw();
  else chart.update('none');
}

/**
 * Scheduler redraw: banyak tween GSAP dalam satu frame tetap menghasilkan
 * satu `chart.update('none')` per frame, bukan satu per tween.
 */
export function createDrawScheduler(getChart) {
  let queued = false;
  let rafId = 0;

  const run = () => {
    queued = false;
    rafId = 0;
    const chart = getChart();
    if (chart) chart.update('none');
  };

  return {
    schedule() {
      if (queued) return;
      queued = true;
      rafId = requestAnimationFrame(run);
    },
    flushNow() {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      queued = false;
      const chart = getChart();
      if (chart) chart.update('none');
    },
    cancel() {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      queued = false;
    },
  };
}

/** Tooltip dasar yang konsisten di ketiga grafik. */
export function baseTooltip(colors) {
  return {
    backgroundColor: colors.ink,
    titleColor: '#FFFFFF',
    bodyColor: '#E7EBF7',
    titleFont: { family: 'Figtree, system-ui, sans-serif', size: 12, weight: '700' },
    bodyFont: { family: 'Figtree, system-ui, sans-serif', size: 12 },
    padding: 10,
    cornerRadius: 10,
    boxPadding: 4,
    displayColors: true,
    usePointStyle: true,
  };
}
