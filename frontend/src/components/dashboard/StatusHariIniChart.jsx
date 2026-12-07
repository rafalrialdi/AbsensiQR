import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Doughnut } from 'react-chartjs-2';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ChartCard } from './ChartCard';
import { useChartInstance } from '../../hooks/useChartInstance';
import {
  baseTooltip,
  chartColors,
  createDrawScheduler,
  hexToRgba,
  registerCharts,
} from './chartTheme';

registerCharts();

/**
 * Plugin pusat donut: menulis angka "terjadwal" di tengah.
 * Nilai yang digambar berasal dari objek count-up (GSAP), bukan langsung dari
 * data API, supaya bisa dianimasikan 0 → total.
 */
const centerTextPlugin = {
  id: 'centerText',
  afterDraw(chart, _args, opts) {
    const { ctx, chartArea } = chart;
    if (!chartArea) return;
    const value = opts?.value;
    if (value == null) return;

    const cx = (chartArea.left + chartArea.right) / 2;
    const cy = (chartArea.top + chartArea.bottom) / 2;
    const theme = opts.colors || {};

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = theme.ink || '#0E1A44';
    ctx.font = '800 30px "Bricolage Grotesque", Figtree, system-ui, sans-serif';
    ctx.fillText(String(Math.round(value)), cx, cy - 6);

    ctx.fillStyle = theme.muted || '#5F6C92';
    ctx.font = '700 10px Figtree, system-ui, sans-serif';
    ctx.fillText('TERJADWAL', cx, cy + 16);

    ctx.restore();
  },
};

const SEGMEN = [
  { key: 'hadir', label: 'Hadir', colorKey: 'hadir' },
  { key: 'terlambat', label: 'Terlambat', colorKey: 'terlambat' },
  { key: 'izin', label: 'Izin', colorKey: 'izin' },
  { key: 'sakit', label: 'Sakit', colorKey: 'sakit' },
  { key: 'belum_absen', label: 'Belum absen', colorKey: 'belumAbsen' },
];

export function StatusHariIniChart({ data, cardRef: cardRefProp, className = '' }) {
  const colors = chartColors();
  const localCardRef = useRef(null);
  const cardRef = cardRefProp || localCardRef;

  const { setChartRef, getChart, ready } = useChartInstance();

  const sweepRef = useRef({ v: 1 });
  const countRef = useRef({ val: 0 });
  const legendCountsRef = useRef([0, 0, 0, 0, 0]);
  const legendRef = useRef(null);
  const introDoneRef = useRef(false);
  const introSelesaiRef = useRef(false);
  const [hoverIndex, setHoverIndex] = useState(null);

  const status = data || {};
  const nilaiAkhir = useMemo(() => SEGMEN.map((s) => Number(status[s.key] || 0)), [status]);
  const total = Number(status.terjadwal || 0);
  const adaData = total > 0 || nilaiAkhir.some((v) => v > 0);

  // Data yang dipasang ke Chart.js. Saat refetch, nilai baru dipasang setelah
  // tween selesai agar tidak ada frame yang melompat ke angka akhir.
  const [tampil, setTampil] = useState(() => nilaiAkhir);

  const nilaiAkhirRef = useRef(nilaiAkhir);
  const totalRef = useRef(total);
  useEffect(() => {
    nilaiAkhirRef.current = nilaiAkhir;
    totalRef.current = total;
  }, [nilaiAkhir, total]);

  const ariaSummary = useMemo(() => {
    const bagian = SEGMEN.map((s) => `${s.label} ${Number(status[s.key] || 0)}`).join(', ');
    return `Status kehadiran hari ini. ${bagian}. Terjadwal ${total} karyawan.`;
  }, [status, total]);

  const chartData = useMemo(
    () => ({
      labels: SEGMEN.map((s) => s.label),
      datasets: [
        {
          data: [...tampil],
          backgroundColor: SEGMEN.map((s) => colors[s.colorKey]),
          borderColor: colors.surface,
          borderWidth: 2,
          hoverOffset: 6,
          offset: 0,
        },
      ],
    }),
    [tampil, colors]
  );

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      cutout: '68%',
      layout: { padding: 6 },
      plugins: {
        legend: { display: false },
        centerText: { value: 0, colors },
        tooltip: {
          ...baseTooltip(colors),
          callbacks: {
            label: (item) => `${item.label}: ${item.parsed} orang`,
          },
        },
      },
    }),
    [colors]
  );

  const schedule = useMemo(() => createDrawScheduler(getChart), [getChart]);

  const applySweep = () => {
    const chart = getChart();
    if (!chart) return;
    const p = sweepRef.current.v;
    chart.data.datasets[0].data = nilaiAkhirRef.current.map((v) => v * p);
    schedule.schedule();
  };

  const applyCenter = () => {
    const chart = getChart();
    if (!chart) return;
    chart.options.plugins.centerText.value = countRef.current.val;
    schedule.schedule();
  };

  const syncLegendNumbers = () => {
    if (!legendRef.current) return;
    const spans = legendRef.current.querySelectorAll('[data-legend-count]');
    spans.forEach((el, i) => {
      el.textContent = String(Math.round(legendCountsRef.current[i] || 0));
    });
  };

  const settle = () => {
    sweepRef.current.v = 1;
    countRef.current.val = totalRef.current;
    legendCountsRef.current = [...nilaiAkhirRef.current];
    introSelesaiRef.current = true;
    // Pasang data final sebagai prop hanya setelah animasi selesai.
    setTampil([...nilaiAkhirRef.current]);
    applySweep();
    applyCenter();
    syncLegendNumbers();
    schedule.flushNow();
  };

  // Animasi masuk: donut menyapu + count-up angka tengah & legenda.
  useGSAP(
    () => {
      const chart = getChart();
      if (!chart || !adaData) return;

      if (introDoneRef.current) {
        settle();
        return;
      }
      introDoneRef.current = true;

      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        sweepRef.current.v = 0;
        countRef.current.val = 0;
        legendCountsRef.current = nilaiAkhirRef.current.map(() => 0);
        applySweep();
        applyCenter();
        syncLegendNumbers();

        const tl = gsap.timeline({ onComplete: settle });

        tl.to(
          sweepRef.current,
          { v: 1, duration: 1.2, ease: 'power3.out', onUpdate: applySweep },
          0
        );

        tl.to(
          countRef.current,
          {
            val: totalRef.current,
            duration: 1.2,
            ease: 'power3.out',
            snap: { val: 1 },
            onUpdate: applyCenter,
          },
          0
        );

        if (legendRef.current) {
          const baris = legendRef.current.querySelectorAll('[data-legend-row]');
          if (baris.length) {
            tl.fromTo(
              baris,
              { opacity: 0, x: -6 },
              { opacity: 1, x: 0, duration: 0.35, stagger: 0.06, ease: 'power2.out' },
              0.15
            );
          }
        }

        const targets = nilaiAkhirRef.current.map(() => ({ val: 0 }));
        targets.forEach((obj, i) => {
          tl.to(
            obj,
            {
              val: nilaiAkhirRef.current[i],
              duration: 1.2,
              ease: 'power3.out',
              snap: { val: 1 },
              onUpdate: () => {
                legendCountsRef.current[i] = obj.val;
                syncLegendNumbers();
              },
            },
            0
          );
        });

        return () => tl.kill();
      });

      mm.add('(prefers-reduced-motion: reduce)', settle);

      return () => {
        mm.revert();
        schedule.cancel();
      };
    },
    { scope: cardRef, dependencies: [ready, adaData] }
  );

  // Refetch (termasuk realtime attendance:new): tween 0,6 detik dari nilai sekarang.
  useGSAP(
    () => {
      if (!introSelesaiRef.current) return;
      const chart = getChart();
      if (!chart || !adaData) return;

      gsap.killTweensOf(sweepRef.current);
      gsap.killTweensOf(countRef.current);

      const from = [...(chart.data.datasets[0]?.data || [])].map((v) => Number(v) || 0);
      const to = nilaiAkhir;
      const fromTotal = countRef.current.val;
      const toTotal = total;
      const fromLegend = [...legendCountsRef.current];
      const state = { v: 0 };

      const apply = () => {
        const c = getChart();
        if (!c) return;
        c.data.datasets[0].data = to.map((v, i) => {
          const f = from[i] ?? v;
          return f + (v - f) * state.v;
        });
        c.options.plugins.centerText.value = fromTotal + (toTotal - fromTotal) * state.v;
        legendCountsRef.current = to.map((v, i) => {
          const f = fromLegend[i] ?? v;
          return f + (v - f) * state.v;
        });
        syncLegendNumbers();
        schedule.schedule();
      };

      const tween = gsap.to(state, {
        v: 1,
        duration: 0.6,
        ease: 'power2.out',
        onUpdate: apply,
        onComplete: settle,
      });

      return () => {
        tween.kill();
      };
    },
    { dependencies: [nilaiAkhir, total] }
  );

  // Hover legenda → tonjolkan segmen terkait, redupkan sisanya.
  useGSAP(
    () => {
      const chart = getChart();
      if (!chart || !adaData) return;

      const dataset = chart.data.datasets[0];
      const offsets = SEGMEN.map((_, i) => (i === hoverIndex ? 10 : 0));
      // Alpha per segmen: Chart.js tidak punya alpha per arc, jadi warna
      // di-set ulang dengan alpha 0,5 untuk segmen yang tidak disorot.
      dataset.backgroundColor = SEGMEN.map((s, i) => {
        const base = colors[s.colorKey];
        if (hoverIndex == null || i === hoverIndex) return base;
        return hexToRgba(base, 0.5);
      });

      // Tween nilai offset per segmen (jangan tween array langsung: GSAP akan
      // memperlakukan array sebagai target bertingkat dan menghasilkan NaN).
      const state = { v: 0 };
      const from = SEGMEN.map((_, i) => Number(dataset.offset?.[i]) || 0);
      const tween = gsap.to(state, {
        v: 1,
        duration: 0.2,
        ease: 'power2.out',
        onUpdate: () => {
          const c = getChart();
          if (!c) return;
          c.data.datasets[0].offset = from.map((f, i) => f + (offsets[i] - f) * state.v);
          schedule.schedule();
        },
        onComplete: () => {
          const c = getChart();
          if (!c) return;
          c.data.datasets[0].offset = [...offsets];
          schedule.flushNow();
        },
      });

      return () => {
        tween.kill();
      };
    },
    { dependencies: [ready, hoverIndex, adaData] }
  );

  return (
    <ChartCard
      rootRef={cardRef}
      title="Status Hari Ini"
      subtitle="Rekap kehadiran hari berjalan"
      ariaSummary={ariaSummary}
      className={className}
      data-chart-card="donut"
    >
      <div className="flex flex-col sm:flex-row items-center gap-4 h-auto sm:h-[300px]">
        <div className="relative h-[210px] w-[210px] shrink-0">
          {adaData ? (
            <Doughnut
              ref={setChartRef}
              data={chartData}
              options={options}
              plugins={[centerTextPlugin]}
              aria-label={ariaSummary}
              role="img"
            />
          ) : (
            <div className="h-full grid place-items-center text-center text-sm font-semibold text-ink-muted">
              Belum ada data
            </div>
          )}
        </div>

        <ul ref={legendRef} className="flex-1 min-w-0 w-full flex flex-col gap-1.5">
          {SEGMEN.map((s, i) => (
            <li
              key={s.key}
              data-legend-row
              onMouseEnter={() => setHoverIndex(i)}
              onMouseLeave={() => setHoverIndex(null)}
              className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 transition-colors cursor-default ${
                hoverIndex === i ? 'bg-surface-subtle' : ''
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: colors[s.colorKey] }}
                />
                <span className="text-xs font-semibold text-ink-soft truncate">{s.label}</span>
              </span>
              <span data-legend-count className="font-mono text-xs font-bold text-ink tabular-nums">
                0
              </span>
            </li>
          ))}
        </ul>
      </div>
    </ChartCard>
  );
}
