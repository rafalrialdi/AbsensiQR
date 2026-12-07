import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ChartCard } from './ChartCard';
import { useChartInstance } from '../../hooks/useChartInstance';
import {
  baseTooltip,
  chartColors,
  createDrawScheduler,
  registerCharts,
} from './chartTheme';

registerCharts();

const EMPTY_ROWS = [];

const BAR_STAGGER = 0.08;

/**
 * Bar horizontal bertumpuk: Terlambat (amber) + Alpha (merah).
 * Tiap karyawan punya progress sendiri sehingga batang tumbuh berurutan
 * (teratas dulu) dengan stagger 0,08 detik; kedua segmen dalam satu batang
 * tumbuh bersamaan karena memakai progress yang sama.
 */
export function TerlambatAlphaChart({ data, cardRef: cardRefProp, className = '' }) {
  const colors = chartColors();
  const localCardRef = useRef(null);
  const cardRef = cardRefProp || localCardRef;

  const { setChartRef, getChart, ready } = useChartInstance();

  const progressRef = useRef([]);
  const introDoneRef = useRef(false);
  const introSelesaiRef = useRef(false);

  const rows = data || EMPTY_ROWS;
  const adaData = rows.length > 0;

  const labels = useMemo(() => rows.map((r) => r.nama), [rows]);
  const terlambat = useMemo(() => rows.map((r) => r.terlambat || 0), [rows]);
  const alpha = useMemo(() => rows.map((r) => r.alpha || 0), [rows]);

  // Data yang benar-benar dipasang ke Chart.js. Saat refetch, nilai baru baru
  // dipasang setelah tween selesai supaya tidak ada satu frame yang melompat
  // ke nilai akhir sebelum animasi berjalan.
  const [tampil, setTampil] = useState(() => ({ labels, terlambat, alpha }));

  const targetRef = useRef({ labels, terlambat, alpha });
  useEffect(() => {
    targetRef.current = { labels, terlambat, alpha };
  }, [labels, terlambat, alpha]);

  const ariaSummary = useMemo(() => {
    if (!adaData) return 'Grafik Terlambat dan Alpha bulan ini belum memiliki data.';
    const totalT = terlambat.reduce((a, b) => a + b, 0);
    const totalA = alpha.reduce((a, b) => a + b, 0);
    const daftar = rows.map((r) => `${r.nama} ${r.terlambat} terlambat ${r.alpha} alpha`).join(', ');
    return `Grafik Terlambat dan Alpha bulan ini. ${daftar}. Total ${totalT} terlambat dan ${totalA} alpha.`;
  }, [adaData, rows, terlambat, alpha]);

  const chartData = useMemo(
    () => ({
      labels: tampil.labels,
      datasets: [
        {
          label: 'Terlambat',
          data: tampil.terlambat,
          backgroundColor: colors.terlambat,
          // Segmen kiri: sudut kiri membulat, sudut kanan datar bila ada Alpha
          // di sebelahnya supaya sambungan batang tidak terlihat terpisah.
          borderRadius: (ctx) => {
            const i = ctx.dataIndex;
            if (!(tampil.terlambat[i] || 0)) return 0;
            const adaAlpha = (tampil.alpha[i] || 0) > 0;
            return {
              topLeft: 4,
              bottomLeft: 4,
              topRight: adaAlpha ? 0 : 4,
              bottomRight: adaAlpha ? 0 : 4,
            };
          },
          borderSkipped: false,
          maxBarThickness: 22,
          stack: 'total',
        },
        {
          label: 'Alpha',
          data: tampil.alpha,
          backgroundColor: colors.alpha,
          // Segmen kanan: hanya ujung luar yang membulat.
          borderRadius: (ctx) => {
            const i = ctx.dataIndex;
            if (!(tampil.alpha[i] || 0)) return 0;
            const adaTerlambat = (tampil.terlambat[i] || 0) > 0;
            return {
              topRight: 4,
              bottomRight: 4,
              topLeft: adaTerlambat ? 0 : 4,
              bottomLeft: adaTerlambat ? 0 : 4,
            };
          },
          borderSkipped: false,
          maxBarThickness: 22,
          stack: 'total',
        },
      ],
    }),
    [tampil, colors]
  );

  const options = useMemo(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      // indexAxis: 'y' → kategori ada di sumbu y. Tanpa axis: 'y', mode
      // 'index' mencari index di sumbu x (sumbu nilai) sehingga tooltip
      // menampilkan baris yang salah (mis. selalu bar terpanjang).
      interaction: { mode: 'index', intersect: false, axis: 'y' },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...baseTooltip(colors),
          callbacks: {
            title: (items) => labels[items[0]?.dataIndex] || '',
            label: (item) => `${item.dataset.label}: ${item.parsed.x} hari`,
            footer: (items) => {
              const i = items[0]?.dataIndex;
              if (i == null) return '';
              const total = (terlambat[i] || 0) + (alpha[i] || 0);
              return `Total: ${total} hari`;
            },
          },
        },
      },
      scales: {
        x: {
          stacked: true,
          beginAtZero: true,
          grid: { color: colors.grid, drawTicks: false },
          border: { display: false },
          ticks: {
            color: colors.muted,
            font: { family: 'Figtree, system-ui, sans-serif', size: 12 },
            precision: 0,
          },
        },
        y: {
          stacked: true,
          grid: { display: false },
          border: { display: false },
          ticks: {
            color: colors.muted,
            font: { family: 'Figtree, system-ui, sans-serif', size: 12 },
            autoSkip: false,
            callback(value) {
              const label = labels[value];
              return label && label.length > 16 ? `${label.slice(0, 15)}…` : label;
            },
          },
        },
      },
    }),
    [colors, labels, terlambat, alpha]
  );

  const schedule = useMemo(() => createDrawScheduler(getChart), [getChart]);

  // Tulis data tampilan dari data akhir × progress per baris.
  const applyProgress = () => {
    const chart = getChart();
    if (!chart) return;
    const { terlambat: toT, alpha: toA } = targetRef.current;
    const p = progressRef.current;
    chart.data.datasets[0].data = toT.map((v, i) => v * (p[i]?.v ?? 1));
    chart.data.datasets[1].data = toA.map((v, i) => v * (p[i]?.v ?? 1));
    schedule.schedule();
  };

  // Animasi masuk: batang tumbuh berurutan (karyawan teratas dulu).
  useGSAP(
    () => {
      const chart = getChart();
      if (!chart || !adaData) return;

      if (introDoneRef.current) {
        progressRef.current = rows.map(() => ({ v: 1 }));
        introSelesaiRef.current = true;
        applyProgress();
        schedule.flushNow();
        return;
      }
      introDoneRef.current = true;

      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        progressRef.current = rows.map(() => ({ v: 0 }));
        applyProgress();

        const tl = gsap.timeline({
          onComplete: () => {
            introSelesaiRef.current = true;
            setTampil({
              labels: targetRef.current.labels,
              terlambat: targetRef.current.terlambat,
              alpha: targetRef.current.alpha,
            });
            const c = getChart();
            if (!c) return;
            c.data.labels = [...targetRef.current.labels];
            c.data.datasets[0].data = [...targetRef.current.terlambat];
            c.data.datasets[1].data = [...targetRef.current.alpha];
            schedule.flushNow();
          },
        });

        progressRef.current.forEach((progress, i) => {
          tl.to(
            progress,
            { v: 1, duration: 1, ease: 'power3.out', onUpdate: applyProgress },
            i * BAR_STAGGER
          );
        });

        return () => tl.kill();
      });

      mm.add('(prefers-reduced-motion: reduce)', () => {
        progressRef.current = rows.map(() => ({ v: 1 }));
        introSelesaiRef.current = true;
        setTampil({ labels, terlambat, alpha });
        applyProgress();
        schedule.flushNow();
      });

      return () => {
        mm.revert();
        schedule.cancel();
      };
    },
    { scope: cardRef, dependencies: [ready, adaData] }
  );

  // Refetch: tween halus dari nilai sekarang ke nilai baru (0,6 detik).
  useGSAP(
    () => {
      if (!introSelesaiRef.current) return;
      const chart = getChart();
      if (!chart || !adaData) return;

      gsap.killTweensOf(progressRef.current);

      const fromT = [...(chart.data.datasets[0]?.data || [])];
      const fromA = [...(chart.data.datasets[1]?.data || [])];
      const toT = terlambat;
      const toA = alpha;
      const state = { v: 0 };

      const apply = () => {
        const c = getChart();
        if (!c) return;
        c.data.datasets[0].data = toT.map((v, i) => {
          const f = fromT[i] ?? v;
          return f + (v - f) * state.v;
        });
        c.data.datasets[1].data = toA.map((v, i) => {
          const f = fromA[i] ?? v;
          return f + (v - f) * state.v;
        });
        schedule.schedule();
      };

      const tween = gsap.to(state, {
        v: 1,
        duration: 0.6,
        ease: 'power2.out',
        onUpdate: apply,
        onComplete: () => {
          // Baru pasang data final sebagai prop setelah tween selesai.
          setTampil({ labels, terlambat, alpha });
          const c = getChart();
          if (!c) return;
          c.data.datasets[0].data = [...toT];
          c.data.datasets[1].data = [...toA];
          schedule.flushNow();
        },
      });

      return () => {
        tween.kill();
      };
    },
    { dependencies: [terlambat, alpha, labels] }
  );

  return (
    <ChartCard
      rootRef={cardRef}
      title="Terlambat & Alpha"
      subtitle="Bulan ini"
      ariaSummary={ariaSummary}
      className={className}
      data-chart-card="bar"
      legend={
        <div className="flex items-center gap-4 text-[11px] font-bold text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colors.terlambat }} />
            Terlambat
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colors.alpha }} />
            Alpha
          </span>
        </div>
      }
    >
      <div className="h-[300px] w-full min-w-0">
        {adaData ? (
          <Bar
            ref={setChartRef}
            data={chartData}
            options={options}
            aria-label={ariaSummary}
            role="img"
          />
        ) : (
          <div className="h-full grid place-items-center text-sm font-semibold text-ink-muted">
            Belum ada data
          </div>
        )}
      </div>
    </ChartCard>
  );
}
