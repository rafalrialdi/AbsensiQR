import React, { useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

/**
 * Kartu pembungkus grafik. Gaya visualnya mengikuti kartu lain di Dashboard
 * (`bg-surface rounded-3xl p-6 shadow-(--shadow-card)`), dengan tambahan:
 * - animasi hover: naik 2px + bayangan lebih tegas (0,2 detik),
 * - ringkasan teks untuk pembaca layar.
 *
 * `rootRef` dipakai bersama oleh komponen grafik supaya animasi masuk
 * (GSAP) memakai scope elemen kartu ini.
 */
export function ChartCard({
  rootRef,
  title,
  subtitle,
  legend,
  ariaSummary,
  children,
  bodyClassName = '',
  className = '',
  'data-chart-card': dataChartCard,
}) {
  const localRef = useRef(null);
  const ref = rootRef || localRef;

  useGSAP(
    () => {
      const el = ref.current;
      if (!el) return;

      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const onEnter = () => {
          gsap.to(el, {
            y: -2,
            boxShadow: '0 14px 0 rgba(14, 26, 68, 0.12)',
            duration: 0.2,
            ease: 'power2.out',
            overwrite: 'auto',
          });
        };
        const onLeave = () => {
          gsap.to(el, {
            y: 0,
            boxShadow: '0 8px 0 rgba(14, 26, 68, 0.10)',
            duration: 0.2,
            ease: 'power2.out',
            overwrite: 'auto',
          });
        };

        el.addEventListener('mouseenter', onEnter);
        el.addEventListener('mouseleave', onLeave);
        el.addEventListener('focusin', onEnter);
        el.addEventListener('focusout', onLeave);

        return () => {
          el.removeEventListener('mouseenter', onEnter);
          el.removeEventListener('mouseleave', onLeave);
          el.removeEventListener('focusin', onEnter);
          el.removeEventListener('focusout', onLeave);
        };
      });

      return () => mm.revert();
    },
    { scope: ref }
  );

  return (
    <div
      ref={ref}
      data-chart-card={dataChartCard}
      className={`bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-4 min-w-0 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display font-extrabold text-xl text-ink tracking-tight">{title}</h2>
          {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
        </div>
        {legend}
      </div>

      {/* Teks ringkas untuk pembaca layar. Sengaja tidak memakai `sr-only`
          (position:absolute) supaya tidak memicu overflow horizontal seperti
          yang pernah terjadi di tabel Rekap. */}
      <p className="h-px w-px overflow-hidden whitespace-nowrap text-transparent select-none">
        {ariaSummary}
      </p>

      <div className={`relative w-full min-w-0 ${bodyClassName}`}>{children}</div>
    </div>
  );
}
