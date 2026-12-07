import React, { useRef } from 'react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { useDashboardGrafik } from '../../hooks/useDashboardGrafik';
import { DashboardGrafikSkeleton } from './DashboardGrafikSkeleton';
import { TrenKehadiranChart } from './TrenKehadiranChart';
import { TerlambatAlphaChart } from './TerlambatAlphaChart';
import { StatusHariIniChart } from './StatusHariIniChart';

/**
 * Tiga kartu grafik Dashboard.
 * Tata letak: baris 1 = garis selebar penuh, baris 2 = bar + donut (50/50),
 * mobile semua bertumpuk satu kolom.
 */
export function DashboardGrafikSection() {
  const { grafik, isLoading, isError, error, refetch, isFetching } = useDashboardGrafik();

  const sectionRef = useRef(null);

  const siap = Boolean(grafik);

  // Animasi masuk kartu: fade + naik 16px, stagger 0,12 detik (garis → bar → donut).
  // Tanpa guard ref: useGSAP sudah menangani cleanup/re-run StrictMode dengan benar,
  // sedangkan refetch tidak mengubah `siap` sehingga animasi tidak diputar ulang.
  useGSAP(
    () => {
      if (!siap) return;

      const cards = sectionRef.current
        ? Array.from(sectionRef.current.querySelectorAll('[data-chart-card]'))
        : [];
      if (cards.length === 0) return;

      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tween = gsap.fromTo(
          cards,
          { opacity: 0, y: 16 },
          {
            opacity: 1,
            y: 0,
            duration: 0.5,
            stagger: 0.12,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          }
        );
        return () => tween.kill();
      });

      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set(cards, { opacity: 1, y: 0 });
      });

      return () => mm.revert();
    },
    { scope: sectionRef, dependencies: [siap] }
  );

  if (isLoading) {
    return (
      <section ref={sectionRef} aria-label="Grafik dashboard">
        <DashboardGrafikSkeleton />
      </section>
    );
  }

  if (isError) {
    return (
      <section ref={sectionRef} aria-label="Grafik dashboard">
        <div className="bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col items-center gap-3 text-center">
          <AlertCircle className="w-8 h-8 text-status-alpha-text" />
          <p className="text-sm font-bold text-ink">Gagal memuat grafik dashboard</p>
          <p className="text-xs text-ink-muted max-w-md">
            {error?.message || 'Terjadi kesalahan saat mengambil data grafik.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-ink text-white text-xs font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft active:translate-y-[2px] transition-all cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Coba lagi</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section ref={sectionRef} aria-label="Grafik dashboard" className="flex flex-col gap-6">
      <TrenKehadiranChart data={grafik?.tren} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <TerlambatAlphaChart data={grafik?.bulan_ini} className="h-full" />
        <StatusHariIniChart data={grafik?.status_hari_ini} className="h-full" />
      </div>
    </section>
  );
}
