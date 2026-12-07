import React, { useMemo, useRef } from 'react';
import { Line } from 'react-chartjs-2';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ChartCard } from './ChartCard';
import { useChartInstance } from '../../hooks/useChartInstance';
import {
  baseTooltip,
  chartColors,
  hexToRgba,
  redrawChart,
  registerCharts,
  tanggalPanjang,
  tanggalSingkat,
} from './chartTheme';

registerCharts();

const POINT_RADIUS = 3;
const LAST_POINT_RADIUS = 5;
const MIN_MAX_TERLAMBAT = 5;

/**
 * Plugin kecil: mengungkap garis dari kiri ke kanan dengan clip pada area chart.
 * Progress di-tween GSAP (0 → 1); nilai data tidak diubah sehingga celah
 * hari libur (null) tetap berupa celah, bukan turun ke 0.
 */
const revealPlugin = {
  id: 'gsapReveal',
  beforeDatasetsDraw(chart, _args, opts) {
    const progress = opts?.progress;
    if (progress == null || progress >= 1) return;
    const { ctx, chartArea } = chart;
    if (!chartArea) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(chartArea.left, chartArea.top, chartArea.width * progress, chartArea.height);
    ctx.clip();
    chart.$revealClipActive = true;
  },
  afterDatasetsDraw(chart) {
    if (!chart.$revealClipActive) return;
    chart.$revealClipActive = false;
    chart.ctx.restore();
  },
};

/**
 * Penanda hari libur: pita latar tipis selebar satu hari di area grafik, dengan
 * teks kecil "Libur" di bagian atas pita. Sengaja tidak di bawah sumbu X supaya
 * tidak menumpuk label tanggal.
 */
const liburBandPlugin = {
  id: 'liburBand',
  beforeDatasetsDraw(chart, _args, opts) {
    const flags = opts?.libur;
    if (!Array.isArray(flags) || !flags.some(Boolean)) return;
    const { ctx, chartArea, scales } = chart;
    if (!chartArea || !scales?.x) return;

    const jumlah = flags.length;
    // Lebar pita = jarak antar tick (aman untuk skala offset maupun tidak).
    const jarakTick =
      jumlah > 1
        ? Math.abs(scales.x.getPixelForValue(1) - scales.x.getPixelForValue(0))
        : chartArea.width;
    const lebarSatuHari = jarakTick || chartArea.width;

    ctx.save();
    ctx.fillStyle = opts.bandColor || 'rgba(95, 108, 146, 0.08)';
    flags.forEach((isLibur, i) => {
      if (!isLibur) return;
      const x = scales.x.getPixelForValue(i);
      if (!Number.isFinite(x)) return;
      const kiri = Math.max(chartArea.left, x - lebarSatuHari / 2);
      const kanan = Math.min(chartArea.right, x + lebarSatuHari / 2);
      if (kanan <= kiri) return;
      ctx.fillRect(kiri, chartArea.top, kanan - kiri, chartArea.height);
    });
    ctx.restore();
  },
  afterDatasetsDraw(chart, _args, opts) {
    const flags = opts?.libur;
    if (!Array.isArray(flags) || !flags.some(Boolean)) return;
    const { ctx, chartArea, scales } = chart;
    if (!chartArea || !scales?.x) return;

    ctx.save();
    ctx.font = '700 9px Figtree, system-ui, sans-serif';
    ctx.fillStyle = opts.textColor || 'rgba(95, 108, 146, 0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    flags.forEach((isLibur, i) => {
      if (!isLibur) return;
      const x = scales.x.getPixelForValue(i);
      if (!Number.isFinite(x) || x < chartArea.left - 1 || x > chartArea.right + 1) return;
      ctx.fillText('Libur', x, chartArea.top + 6);
    });

    ctx.restore();
  },
};

/**
 * Radius per titik: 0 untuk nilai null (celah), 3 untuk nilai yang ada, dan
 * lebih besar untuk titik terakhir yang bernilai (penekanan).
 */
function buildRadii(jumlah, values, lastScale = 1) {
  let indexTerakhir = -1;
  for (let i = values.length - 1; i >= 0; i--) {
    if (values[i] != null) {
      indexTerakhir = i;
      break;
    }
  }

  return Array.from({ length: jumlah }, (_, i) => {
    if (values[i] == null) return 0;
    if (i === indexTerakhir) return LAST_POINT_RADIUS * lastScale;
    return POINT_RADIUS;
  });
}

export function TrenKehadiranChart({ data, cardRef: cardRefProp, className = '' }) {
  const colors = chartColors();
  const localCardRef = useRef(null);
  const cardRef = cardRefProp || localCardRef;

  const { setChartRef, getChart, ready } = useChartInstance();

  const progressRef = useRef({ v: 1 });
  const lastPointRef = useRef({ v: 1 });
  const introDoneRef = useRef(false);
  // True setelah animasi masuk selesai; effect refetch menunggu ini supaya
  // tidak memotong reveal saat mount pertama.
  const introSelesaiRef = useRef(false);

  const tanggal = data?.tanggal || [];
  const persen = data?.persen_hadir || [];
  const terlambat = data?.terlambat || [];
  const libur = data?.libur || [];

  // Kosong bila tidak ada satu pun nilai nyata (semua null / tanpa tanggal).
  const adaData = useMemo(
    () =>
      tanggal.length > 0 &&
      (persen.some((v) => v != null) || terlambat.some((v) => v != null)),
    [tanggal.length, persen, terlambat]
  );

  // Sumbu kanan: mulai 0, kelipatan 1, maksimum dari data (minimal 5) supaya
  // satu orang terlambat tidak terlihat sebagai garis penuh.
  const maxTerlambat = useMemo(() => {
    const nilai = terlambat.filter((v) => v != null);
    const tertinggi = nilai.length ? Math.max(...nilai) : 0;
    return Math.max(MIN_MAX_TERLAMBAT, Math.ceil(tertinggi));
  }, [terlambat]);

  const ariaSummary = useMemo(() => {
    if (!adaData) return 'Grafik tren kehadiran belum ada data kehadiran.';
    const nilai = persen.filter((v) => v != null);
    const rata = nilai.length ? Math.round(nilai.reduce((a, b) => a + b, 0) / nilai.length) : 0;
    const totalTerlambat = terlambat.reduce((a, b) => a + (b || 0), 0);
    const jumlahLibur = libur.filter(Boolean).length;
    return `Grafik tren kehadiran ${tanggal.length} hari terakhir sampai kemarin. Rata-rata kehadiran ${rata} persen, total ${totalTerlambat} keterlambatan, ${jumlahLibur} hari libur.`;
  }, [adaData, tanggal.length, persen, terlambat, libur]);

  const chartData = useMemo(() => {
    const labels = tanggal.map(tanggalSingkat);
    // Titik hover tak terlihat pada hari libur: supaya tooltip tetap muncul
    // ("Libur" tanpa angka) walau kedua dataset bernilai null.
    const tengahTerlambat = maxTerlambat / 2;

    return {
      labels,
      datasets: [
        {
          label: '% hadir',
          data: persen,
          yAxisID: 'y',
          borderColor: colors.hadir,
          backgroundColor: colors.hadir,
          borderWidth: 2.5,
          // tension 0: nilai 0 yang sah tidak melengkung turun di sekitar celah.
          tension: 0,
          spanGaps: false,
          fill: false,
          pointRadius: buildRadii(tanggal.length, persen),
          pointHoverRadius: 5,
          pointBackgroundColor: colors.surface,
          pointBorderColor: colors.hadir,
          pointBorderWidth: 2,
          // Beri ruang 6px di tepi area gambar supaya titik di 100% tidak terpotong.
          clip: { top: 6, left: 6, right: 6, bottom: 0 },
          order: 1,
        },
        {
          label: 'Terlambat (orang)',
          data: terlambat,
          yAxisID: 'y1',
          borderColor: colors.terlambat,
          backgroundColor: colors.terlambat,
          borderWidth: 2,
          borderDash: [5, 4],
          tension: 0,
          spanGaps: false,
          fill: false,
          pointRadius: buildRadii(tanggal.length, terlambat),
          pointHoverRadius: 5,
          pointBackgroundColor: colors.surface,
          pointBorderColor: colors.terlambat,
          pointBorderWidth: 2,
          clip: { top: 6, left: 6, right: 6, bottom: 0 },
          order: 0,
        },
        {
          label: 'Libur',
          data: libur.map((isLibur) => (isLibur ? tengahTerlambat : null)),
          yAxisID: 'y1',
          borderColor: colors.ink,
          backgroundColor: colors.ink,
          borderWidth: 0,
          showLine: false,
          pointRadius: 0,
          pointHoverRadius: 0,
          pointHitRadius: 0,
          order: 3,
        },
      ],
    };
  }, [tanggal, persen, terlambat, libur, maxTerlambat, colors]);

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      layout: { padding: { top: 4 } },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        gsapReveal: { progress: 1 },
        liburBand: {
          libur,
          bandColor: hexToRgba(colors.muted, 0.09),
          textColor: hexToRgba(colors.muted, 0.9),
        },
        tooltip: {
          ...baseTooltip(colors),
          callbacks: {
            title: (items) => tanggalPanjang(tanggal[items[0]?.dataIndex]),
            label: (item) => {
              if (item.dataset.label === 'Libur') return 'Libur';
              if (item.raw == null) return null;
              if (item.dataset.yAxisID === 'y') return `Hadir: ${item.parsed.y}%`;
              return `Terlambat: ${item.parsed.y} orang`;
            },
            // Item "Libur" tidak punya warna seri, jadi kotak warnanya disembunyikan.
            labelColor: (item) =>
              item.dataset.label === 'Libur'
                ? { borderColor: 'transparent', backgroundColor: 'transparent' }
                : {
                    borderColor: item.dataset.borderColor,
                    backgroundColor: item.dataset.borderColor,
                  },
          },
          filter: (item) => item.raw != null,
        },
      },
      scales: {
        x: {
          // offset: titik pertama/terakhir punya ruang setengah pita sehingga
          // tidak terpotong tepi area grafik dan tidak menempel label sumbu kanan.
          offset: true,
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: colors.muted,
            font: { family: 'Figtree, system-ui, sans-serif', size: 12 },
            maxRotation: 0,
            // autoSkip: di desktop semua 14 label muat; di layar sempit label
            // yang berdesakan dilewati otomatis supaya tidak saling menimpa.
            autoSkip: true,
          },
        },
        y: {
          position: 'left',
          min: 0,
          max: 100,
          grid: { color: colors.grid, drawTicks: false },
          border: { display: false },
          ticks: {
            color: colors.muted,
            font: { family: 'Figtree, system-ui, sans-serif', size: 12 },
            padding: 6,
            stepSize: 25,
            callback: (v) => `${v}%`,
          },
        },
        y1: {
          position: 'right',
          min: 0,
          max: maxTerlambat,
          grid: { display: false, drawTicks: false },
          border: { display: false },
          ticks: {
            color: colors.terlambat,
            font: { family: 'Figtree, system-ui, sans-serif', size: 12 },
            // Padding lebih besar dari radius titik terakhir supaya label tick
            // tidak menempel pada titik di ujung kanan garis.
            padding: 12,
            stepSize: 1,
            precision: 0,
          },
        },
      },
    }),
    [colors, libur, tanggal, maxTerlambat]
  );

  const applyReveal = () => {
    const chart = getChart();
    if (!chart) return;
    chart.options.plugins.gsapReveal.progress = progressRef.current.v;
    redrawChart(chart);
  };

  const applyLastPoint = () => {
    const chart = getChart();
    if (!chart) return;
    const skala = lastPointRef.current.v;
    chart.data.datasets[0].pointRadius = buildRadii(tanggal.length, persen, skala);
    chart.data.datasets[1].pointRadius = buildRadii(tanggal.length, terlambat, skala);
    chart.data.datasets[2].pointRadius = 0;
    redrawChart(chart);
  };

  // Animasi masuk: reveal kiri→kanan, titik terakhir muncul dengan scale kecil.
  // Hanya progress clip & radius titik yang di-tween; nilai data tidak disentuh
  // sehingga null tidak pernah digambar sebagai 0.
  useGSAP(
    () => {
      const chart = getChart();
      if (!chart || !adaData) return;

      if (introDoneRef.current) {
        progressRef.current.v = 1;
        lastPointRef.current.v = 1;
        introSelesaiRef.current = true;
        applyReveal();
        applyLastPoint();
        return;
      }
      introDoneRef.current = true;

      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        progressRef.current.v = 0;
        lastPointRef.current.v = 0;
        applyReveal();
        applyLastPoint();

        const tl = gsap.timeline({
          onComplete: () => {
            progressRef.current.v = 1;
            lastPointRef.current.v = 1;
            introSelesaiRef.current = true;
            applyReveal();
            applyLastPoint();
          },
        });

        tl.to(
          progressRef.current,
          { v: 1, duration: 1.2, ease: 'power3.out', onUpdate: applyReveal },
          0
        );

        tl.to(
          lastPointRef.current,
          { v: 1, duration: 0.45, ease: 'power2.out', onUpdate: applyLastPoint },
          0.85
        );

        return () => tl.kill();
      });

      mm.add('(prefers-reduced-motion: reduce)', () => {
        progressRef.current.v = 1;
        lastPointRef.current.v = 1;
        introSelesaiRef.current = true;
        applyReveal();
        applyLastPoint();
      });

      return () => mm.revert();
    },
    { scope: cardRef, dependencies: [ready, adaData] }
  );

  // Refetch: cukup pastikan garis tampil penuh (tanpa reveal ulang).
  useGSAP(
    () => {
      if (!introSelesaiRef.current) return;
      const chart = getChart();
      if (!chart) return;
      chart.options.plugins.gsapReveal.progress = 1;
      redrawChart(chart);
    },
    { dependencies: [ready, data] }
  );

  return (
    <ChartCard
      rootRef={cardRef}
      title="Tren Kehadiran"
      subtitle="14 hari terakhir sampai kemarin"
      ariaSummary={ariaSummary}
      className={className}
      data-chart-card="tren"
      legend={
        <div className="flex items-center gap-4 text-[11px] font-bold text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colors.hadir }} />
            % hadir
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colors.terlambat }} />
            Terlambat
          </span>
        </div>
      }
    >
      <div className="h-[300px] w-full min-w-0">
        {adaData ? (
          <Line
            ref={setChartRef}
            data={chartData}
            options={options}
            plugins={[revealPlugin, liburBandPlugin]}
            aria-label={ariaSummary}
            role="img"
          />
        ) : (
          <div className="h-full grid place-items-center text-center text-sm font-semibold text-ink-muted">
            Belum ada data kehadiran
          </div>
        )}
      </div>
    </ChartCard>
  );
}
