import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Loader2, ArrowRight, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { clearAuthSession, getAuthToken, getAuthUser, setAuthSession } from '../lib/auth';
import { Logo } from '../components/Logo';
import { AnimatedHeading } from '../components/AnimatedHeading';

const loginSchema = z.object({
  nip_email: z.string().trim().min(1, 'NIP atau Email wajib diisi'),
  password: z.string().min(1, 'Kata sandi wajib diisi'),
});

export default function LoginPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');

  // Cek token & role saat halaman login dimuat
  useEffect(() => {
    const token = getAuthToken();
    const user = getAuthUser();
    if (token && user?.role) {
      if (user.role === 'admin') {
        navigate('/admin', { replace: true });
      } else {
        navigate('/absensi', { replace: true });
      }
    }
  }, [navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      nip_email: '',
      password: '',
    },
  });

  const loginMutation = useMutation({
    mutationFn: (payload) =>
      api('/auth/login', {
        method: 'POST',
        body: payload,
      }),
    onSuccess: (res) => {
      const { token, user } = res.data || {};
      if (token && user) {
        clearAuthSession();
        queryClient.clear();
        setAuthSession(token, user);
        if (user.role === 'admin') {
          navigate('/admin', { replace: true });
        } else {
          navigate('/absensi', { replace: true });
        }
      }
    },
    onError: (err) => {
      setServerError(err?.message || 'NIP/email atau kata sandi salah');
    },
  });

  const onSubmit = useCallback(
    (values) => {
      if (loginMutation.isPending) return;
      setServerError('');
      loginMutation.mutate(values);
    },
    [loginMutation]
  );

  return (
    <div className="min-h-screen flex flex-col justify-between bg-paper text-ink relative overflow-x-hidden selection:bg-butter selection:text-ink">
      {/* Header */}
      <header className="w-full px-6 lg:px-16 py-6 flex items-center justify-between relative z-20">
        <Logo variant="light" />
      </header>

      {/* Main Content Area */}
      <main className="w-full flex-grow flex items-center justify-center px-4 py-8 relative z-10">
        {/* Background Canvas Doodles */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none select-none max-w-7xl mx-auto overflow-hidden hidden md:block"
        >
          {/* Left Abstract Composition: Yellow Polka Column + QR/Graph Block */}
          <div className="absolute left-8 lg:left-16 top-1/2 -translate-y-1/2 w-64 h-96 flex items-end gap-3 opacity-90">
            {/* Polkadot Pillar */}
            <div className="w-20 h-52 bg-butter border-2 border-ink rounded-2xl bg-polka relative overflow-hidden shadow-sm">
              <div className="absolute top-2 right-2 w-3 h-3 bg-white border border-ink rounded-full" />
            </div>

            {/* QR / Metric Square Block */}
            <div className="w-24 h-36 bg-white border-2 border-ink rounded-2xl p-3 flex flex-col justify-between shadow-sm">
              <div className="w-8 h-8 rounded-lg bg-border/60 border border-ink/40 flex items-center justify-center">
                <svg
                  className="w-4 h-4 text-ink"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path
                    d="M4.5 19.5l15-15m0 0H8.25m11.25 0v11.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div className="space-y-1.5">
                <div className="h-1.5 bg-ink/20 rounded-full w-full" />
                <div className="h-1.5 bg-mint rounded-full w-3/4" />
              </div>
            </div>

            {/* Floating Doodles Left */}
            <svg
              className="absolute -top-12 left-4 w-28 h-16 text-ink/70"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              viewBox="0 0 100 50"
            >
              <path d="M5,40 C20,10 40,45 60,20 C75,5 90,30 95,25" />
              <circle cx="85" cy="8" fill="none" r="2.5" stroke="currentColor" strokeWidth="1.5" />
            </svg>

            {/* Floating GPS Badge */}
            <div className="absolute -top-6 right-0 bg-white border-2 border-ink rounded-xl px-2.5 py-1 text-[11px] font-bold text-ink shadow-sm flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-mint" />
              <span>GPS Aktif</span>
            </div>
          </div>

          {/* Right Abstract Composition: Office Presence Doodle & Polka Column */}
          <div className="absolute right-8 lg:right-16 top-1/2 -translate-y-1/2 w-80 h-96 flex items-end justify-end gap-3 opacity-90">
            {/* Floating Squiggle Top Right */}
            <svg
              className="absolute -top-10 right-12 w-32 h-20 text-ink/70"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              viewBox="0 0 120 60"
            >
              <path d="M10,35 C35,5 60,50 85,20 C100,5 110,40 115,25" />
              <circle cx="108" cy="12" fill="none" r="3" stroke="currentColor" strokeWidth="1.5" />
            </svg>

            {/* Seated Worker Minimalist Line Figure on Pedestal */}
            <div className="relative w-44 h-80 flex flex-col items-center justify-end">
              <svg
                className="w-36 h-48 -mb-1 relative z-10 text-ink"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
                viewBox="0 0 160 210"
              >
                <path
                  d="M98,42 C98,34 92,26 82,26 C72,26 66,33 66,42 C66,50 72,56 80,56 C90,56 98,50 98,42 Z"
                  fill="#0E1A44"
                />
                <path d="M80,42 C85,42 88,45 88,50 C88,55 83,58 78,58" fill="#FFF7EA" />
                <path d="M72,58 L62,110 L108,110 L98,58 Z" fill="#0E1A44" />
                <path d="M68,75 L45,102 L65,105 L80,90" fill="#FFF7EA" />
                <path d="M38,98 L68,102 L70,88" fill="none" stroke="#FFE45C" strokeWidth="3.5" />
                <path
                  d="M66,110 L50,150 L20,158 L16,170 L34,170 L58,154 L78,138"
                  fill="#FFFFFF"
                />
                <path
                  d="M78,110 L94,146 L108,180 L122,180 L112,146 L92,110"
                  fill="#FFFFFF"
                />
                <path d="M14,170 L34,170 L28,178 L12,176 Z" fill="#0E1A44" />
                <path d="M106,180 L124,180 L128,188 L104,188 Z" fill="#0E1A44" />
              </svg>

              {/* Pedestal White Box */}
              <div className="w-36 h-36 bg-white border-2 border-ink rounded-2xl relative shadow-sm z-0 flex flex-col justify-center items-center p-3 text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Presensi Masuk
                </span>
                <span className="font-display font-bold text-lg text-ink tabular-nums">
                  08:00 WIB
                </span>
                <span className="text-[10px] font-semibold text-mint bg-mint/15 px-2 py-0.5 rounded-full mt-1">
                  Tepat Waktu
                </span>
              </div>
            </div>

            {/* Right Yellow Polka Pillar */}
            <div className="w-16 h-40 bg-butter border-2 border-ink rounded-2xl bg-polka relative overflow-hidden shadow-sm">
              <div className="absolute bottom-2 left-2 w-2.5 h-2.5 bg-white border border-ink rounded-full" />
            </div>
          </div>
        </div>

        {/* Login Card */}
        <div className="w-full max-w-[460px] bg-white rounded-[28px] border-[1.5px] border-border p-8 sm:p-10 shadow-(--shadow-card-physical) relative z-20 backdrop-blur-sm">
          {/* 2x2 Grid Brand Mark */}
          <div className="text-center mb-2">
            <div className="inline-flex items-center justify-center gap-2.5 mb-2">
              <div className="grid grid-cols-2 gap-1 w-7 h-7 p-0.5">
                <span className="w-3 h-3 rounded-sm bg-ink" />
                <span className="w-3 h-3 rounded-sm bg-sky" />
                <span className="w-3 h-3 rounded-sm bg-sky" />
                <span className="w-3 h-3 rounded-sm bg-ink" />
              </div>
            </div>
          </div>

          {/* Card Title & Subtitle */}
          <div className="text-center mb-8">
            <AnimatedHeading
              text="Masuk Akun"
              as="h1"
              className="font-display font-extrabold text-[28px] text-ink tracking-tight mb-2"
            />
            <p className="text-ink-muted text-sm leading-relaxed">
              Masukkan NIP atau email Anda untuk memulai absensi hari ini.
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mb-5 text-status-alpha-text text-sm font-semibold flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          {/* Form Inputs */}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {/* Field 1: NIP / Email */}
            <div>
              <label
                htmlFor="nip_email"
                className="block text-xs font-bold text-ink uppercase tracking-wider mb-2"
              >
                NIP / EMAIL
              </label>
              <div className="relative">
                <input
                  id="nip_email"
                  type="text"
                  autoComplete="username"
                  placeholder="Contoh: KRY-2024 atau nama@kantor.com"
                  {...register('nip_email')}
                  className="w-full h-[52px] px-4 pr-11 text-sm font-medium text-ink bg-white border-2 border-border rounded-2xl placeholder:text-ink-muted/50 focus:border-ink focus:shadow-[0_0_0_3px_rgba(14,26,68,0.1)] transition-all outline-none"
                />
                <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-ink-muted">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    viewBox="0 0 24 24"
                  >
                    <rect height="16" rx="3" width="18" x="3" y="4" />
                    <circle cx="9" cy="10" r="2.5" />
                    <path d="M15 8h2M15 12h2M7 16h10" />
                  </svg>
                </div>
              </div>
              {errors.nip_email && (
                <p className="mt-1.5 text-xs font-semibold text-status-alpha-text">
                  {errors.nip_email.message}
                </p>
              )}
            </div>

            {/* Field 2: Kata Sandi */}
            <div>
              <label
                htmlFor="password"
                className="block text-xs font-bold text-ink uppercase tracking-wider mb-2"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  {...register('password')}
                  className="w-full h-[52px] px-4 pr-12 text-sm font-medium text-ink bg-white border-2 border-border rounded-2xl placeholder:text-ink-muted/50 focus:border-ink focus:shadow-[0_0_0_3px_rgba(14,26,68,0.1)] transition-all outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-ink-soft hover:text-ink transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1.5 text-xs font-semibold text-status-alpha-text">
                  {errors.password.message}
                </p>
              )}
            </div>

            {/* Primary Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loginMutation.isPending}
                aria-busy={loginMutation.isPending}
                className="w-full h-[54px] rounded-full bg-ink text-white font-sans font-extrabold text-[16px] tracking-wide shadow-(--shadow-btn) hover:bg-ink/90 active:translate-y-0.5 active:shadow-none transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {loginMutation.isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk Sekarang</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Helpdesk Note */}
          <div className="mt-7 text-center pt-5 border-t border-border">
            <p className="text-xs text-ink-muted">
              Lupa password ?{' '}
              <a
                href="https://wa.me/62895603172431?text=Halo%20HRD%2FAdmin%2C%20saya%20lupa%20password%20akun%20AbsensiQR."
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-ink no-underline transition-colors hover:text-sky focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky"
              >
                Hubungi HRD/Admin Kantor
              </a>
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full px-3 pb-6 pt-4 relative z-20 sm:px-6">
        <p className="mx-auto flex max-w-3xl flex-row flex-nowrap items-center justify-center gap-x-1.5 whitespace-nowrap text-center text-[11px] leading-relaxed text-ink-muted sm:gap-x-2 sm:text-xs">
          <span>
            <span className="hidden sm:inline">Hak Cipta </span>&copy; 2026 Absensi QR
          </span>
          <span aria-hidden="true" className="hidden text-border-strong sm:inline">
            &middot;
          </span>
          <span className="hidden sm:inline">Sistem Absensi Berbasis GPS &amp; Scan QR</span>
          <span aria-hidden="true" className="text-border-strong">
            &middot;
          </span>
          <Link
            to="/kebijakan-privasi"
            className="font-semibold text-ink-soft no-underline transition-colors hover:text-sky focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky"
          >
            Kebijakan Privasi
          </Link>
          <span aria-hidden="true" className="text-border-strong">
            &middot;
          </span>
          <Link
            to="/syarat-layanan"
            className="font-semibold text-ink-soft no-underline transition-colors hover:text-sky focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky"
          >
            Syarat Layanan
          </Link>
        </p>
      </footer>
    </div>
  );
}
