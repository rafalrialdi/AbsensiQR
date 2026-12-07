import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CalendarCheck2,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  IdCard,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Save,
  Timer,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { getAuthToken, getAuthUser, setAuthSession } from '../../lib/auth';
import { reconnectSocket } from '../../lib/socket';
import {
  formatDateTime,
  formatHariKerja,
  formatShortDate,
  formatTimeOnly,
  initialsOf,
  orDash,
} from '../../lib/format';
import { useMe } from '../../hooks/useAttendance';
import { AnimatedHeading } from '../../components/AnimatedHeading';
import { SettingSkeleton } from '../../components/SkeletonLoader';

const MAX_FOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_FOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const passwordSchema = z
  .object({
    password_lama: z.string().min(1, 'Password lama wajib diisi'),
    password_baru: z.string().min(8, 'Password baru minimal 8 karakter'),
    konfirmasi_password: z.string().min(8, 'Konfirmasi password minimal 8 karakter'),
  })
  .refine((data) => data.password_baru === data.konfirmasi_password, {
    message: 'Konfirmasi password tidak cocok',
    path: ['konfirmasi_password'],
  })
  .refine((data) => data.password_baru !== data.password_lama, {
    message: 'Password baru tidak boleh sama dengan password lama',
    path: ['password_baru'],
  });

function ReadOnlyField({ label, value, icon: Icon, locked = false, mono = false, className = '' }) {
  return (
    <div className={`flex flex-col gap-1.5 min-w-0 ${className}`}>
      <span className="font-extrabold text-[13px] text-ink flex items-center justify-between gap-2">
        <span className="truncate">{label}</span>
        {locked && <Lock className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />}
      </span>
      <div className="flex items-center min-h-[50px] px-4 py-2 rounded-xl bg-paper border border-border/80 text-ink text-sm font-semibold min-w-0">
        {Icon && <Icon className="w-4 h-4 text-ink-muted mr-2.5 shrink-0" aria-hidden="true" />}
        <span className={`truncate ${mono ? 'font-mono font-bold tabular-nums' : ''}`}>
          {orDash(value)}
        </span>
      </div>
    </div>
  );
}

function SettingContent() {
  const queryClient = useQueryClient();
  const { data: meRes } = useMe();
  const user = meRes?.data?.user || {};

  const [fotoError, setFotoError] = useState('');
  const [fotoSuccess, setFotoSuccess] = useState('');
  const [fotoBusy, setFotoBusy] = useState(false);
  const [fotoPreview, setFotoPreview] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fotoInputRef = useRef(null);
  const previewRef = useRef(null);

  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password_lama: '', password_baru: '', konfirmasi_password: '' },
  });

  const watchedOld = watch('password_lama');
  const watchedNew = watch('password_baru');

  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    []
  );

  const clearPreview = useCallback(() => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setFotoPreview(null);
    if (fotoInputRef.current) fotoInputRef.current.value = '';
  }, []);

  const acceptFotoFile = useCallback(
    (file) => {
      if (!file) return;
      setFotoError('');
      setFotoSuccess('');

      if (!ALLOWED_FOTO_TYPES.includes(file.type)) {
        setFotoError('Format foto harus JPG, PNG, atau WEBP.');
        return;
      }
      if (file.size > MAX_FOTO_BYTES) {
        setFotoError('Ukuran foto maksimal 2 MB. Kompres atau pilih foto lain.');
        return;
      }

      clearPreview();
      const url = URL.createObjectURL(file);
      previewRef.current = url;
      setFotoPreview({ file, url });
    },
    [clearPreview]
  );

  const handlePickFoto = useCallback(
    (event) => {
      const file = event.target.files?.[0];
      acceptFotoFile(file);
      event.target.value = '';
    },
    [acceptFotoFile]
  );

  const handleDropFoto = useCallback(
    (event) => {
      event.preventDefault();
      setDragOver(false);
      const file = event.dataTransfer?.files?.[0];
      acceptFotoFile(file);
    },
    [acceptFotoFile]
  );

  const handleUploadFoto = useCallback(async () => {
    if (!fotoPreview || fotoBusy) return;
    setFotoBusy(true);
    setFotoError('');
    setFotoSuccess('');
    try {
      const body = new FormData();
      body.append('foto', fotoPreview.file);
      const res = await api('/me/foto', { method: 'PUT', body });

      const fotoUrl = res?.data?.foto_profil_url || null;
      const token = getAuthToken();
      if (token) {
        setAuthSession(token, {
          ...(getAuthUser() || {}),
          foto_profil_url: fotoUrl,
          foto_profil: res?.data?.foto_profil || null,
        });
      }
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      clearPreview();
      setFotoSuccess('Foto profil berhasil diperbarui.');
      setTimeout(() => setFotoSuccess(''), 4000);
    } catch (error) {
      setFotoError(error?.message || 'Gagal memperbarui foto profil.');
    } finally {
      setFotoBusy(false);
    }
  }, [fotoPreview, fotoBusy, queryClient, clearPreview]);

  const onSubmitPassword = useCallback(
    async (values) => {
      setPwError('');
      setPwSuccess('');
      try {
        const res = await api('/me/password', { method: 'PUT', body: values });
        const token = res?.data?.token;
        if (token) {
          const cached = getAuthUser() || {};
          setAuthSession(token, { ...cached, wajib_ganti_password: false });
          reconnectSocket();
        }
        reset();
        await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
        setPwSuccess('Password berhasil diperbarui.');
      } catch (error) {
        setPwError(error?.message || 'Gagal mengubah password.');
      }
    },
    [queryClient, reset]
  );

  const fotoSrc = fotoPreview?.url || user.foto_profil_url || null;
  const shiftLabel = useMemo(() => {
    if (!user.shift) return '-';
    return `${user.shift.nama} (${formatTimeOnly(user.shift.jam_masuk)} – ${formatTimeOnly(
      user.shift.jam_pulang
    )} WIB)`;
  }, [user.shift]);

  const lokasiLabel = useMemo(() => {
    if (user.lokasi) {
      return `${user.lokasi.nama_lokasi} (radius ${Math.round(Number(user.lokasi.radius) || 0)} m)`;
    }
    return user.penempatan || '-';
  }, [user.lokasi, user.penempatan]);

  const minLenOk = (watchedNew || '').length >= 8;
  const diffOldOk = Boolean(watchedNew) && watchedNew !== watchedOld;

  return (
    <div className="max-w-[1240px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-10 flex flex-col">
      {/* Top Header / Action Bar */}
      <div className="flex flex-col gap-3 pb-6 sm:pb-8 border-b-2 border-border/80">
        <Link
          to="/absensi"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface border border-border text-ink hover:bg-surface-subtle shadow-(--shadow-btn-subtle) transition-all self-start text-sm font-bold group"
        >
          <ArrowLeft
            className="w-4 h-4 text-ink group-hover:-translate-x-0.5 transition-transform"
            aria-hidden="true"
          />
          <span>Kembali ke Absensi</span>
        </Link>

        <div className="flex flex-col gap-1.5 mt-1">
          <AnimatedHeading
            text="Pengaturan Akun"
            as="h1"
            className="font-display font-extrabold text-[clamp(1.75rem,4vw,2.5rem)] tracking-tight text-ink leading-tight"
          />
          <p className="text-sm sm:text-[15px] text-ink-muted font-medium leading-relaxed">
            Kelola informasi profil, foto identitas karyawan, dan keamanan akun Anda.
          </p>
        </div>
      </div>

      {/* 3 Full-Width Stacked Sections */}
      <div className="flex flex-col gap-6 sm:gap-8 mt-6 sm:mt-8">
        {/* KARTU 1: INFORMASI PROFIL (READ-ONLY) */}
        <section className="bg-surface rounded-[24px] p-5 sm:p-8 border-[1.5px] border-border shadow-(--shadow-card)">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 sm:pb-6 border-b border-border/80 gap-3">
            <div>
              <span className="font-extrabold uppercase text-xs text-ink-muted tracking-[0.06em] block">
                DATA RESMI KARYAWAN
              </span>
              <AnimatedHeading
                text="Informasi Profil"
                as="h2"
                className="font-display font-extrabold text-xl sm:text-2xl text-ink mt-0.5 tracking-tight leading-tight"
              />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface-container text-ink-muted text-xs font-extrabold self-start sm:self-center border border-border">
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Hanya dapat diubah oleh Admin / HRD</span>
            </div>
          </div>

          {/* Identity Strip */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 py-5 sm:py-6 border-b border-border/60 bg-surface-subtle/50 -mx-5 sm:-mx-8 px-5 sm:px-8">
            <div className="flex items-center gap-4 min-w-0">
              {fotoSrc ? (
                <img
                  src={fotoSrc}
                  alt={user.nama ? `Foto profil ${user.nama}` : 'Foto profil'}
                  className="w-[72px] h-[72px] rounded-full object-cover border-2 border-white shadow-sm shrink-0"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="w-[72px] h-[72px] rounded-full bg-butter flex items-center justify-center font-display font-extrabold text-xl text-ink border-2 border-white shadow-sm shrink-0"
                >
                  {initialsOf(user.nama)}
                </div>
              )}
              <div className="flex flex-col min-w-0">
                <span className="font-display font-extrabold text-lg sm:text-xl text-ink leading-tight truncate">
                  {orDash(user.nama)}
                </span>
                <span className="text-sm font-medium text-ink-soft truncate">
                  {orDash(user.jabatan)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                  user.aktif
                    ? 'bg-status-hadir-bg text-status-hadir-text'
                    : 'bg-status-alpha-bg text-status-alpha-text'
                }`}
              >
                {user.aktif ? 'Aktif' : 'Nonaktif'}
              </span>
              {user.role && (
                <span className="px-3 py-1 rounded-full bg-sky-tint text-status-izin-text text-xs font-extrabold uppercase">
                  {user.role}
                </span>
              )}
            </div>
          </div>

          {/* Read-only field groups */}
          <div className="flex flex-col gap-6 pt-6">
            <div className="flex flex-col gap-3">
              <span className="font-extrabold text-sm text-ink">1. Kredensial &amp; Kependudukan</span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <ReadOnlyField
                  label="NIP / Email (ID Login)"
                  value={user.nip_email}
                  icon={Mail}
                  locked
                />
                <ReadOnlyField
                  label="Nomor Induk Karyawan (NIK)"
                  value={user.nik}
                  icon={IdCard}
                  locked
                  mono
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 pt-1">
              <span className="font-extrabold text-sm text-ink">2. Informasi Penugasan Kerja</span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <ReadOnlyField label="Departemen" value={user.departemen} icon={Building2} />
                <ReadOnlyField
                  label="Penempatan / Kantor Cabang"
                  value={user.penempatan}
                  icon={Building2}
                />
                <ReadOnlyField
                  label="Atasan Langsung"
                  value={user.atasan_langsung}
                  icon={UserCheck}
                />
                <ReadOnlyField
                  label="Lokasi Absen"
                  value={lokasiLabel}
                  icon={MapPin}
                  className="md:col-span-2"
                />
                <ReadOnlyField
                  label="Tanggal Mulai Kerja"
                  value={formatShortDate(user.tanggal_mulai)}
                  icon={Calendar}
                />
              </div>
              {user.tanggal_berhenti && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <ReadOnlyField
                    label="Tanggal Berhenti Kerja"
                    value={formatShortDate(user.tanggal_berhenti)}
                    icon={Calendar}
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 pt-1">
              <span className="font-extrabold text-sm text-ink">
                3. Jadwal Kerja &amp; Shift Default
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <ReadOnlyField
                  label="Hari Kerja"
                  value={formatHariKerja(user.hari_kerja)}
                  icon={CalendarCheck2}
                />
                <ReadOnlyField
                  label="Jam Operasional / Shift"
                  value={shiftLabel}
                  icon={Clock}
                />
                <ReadOnlyField
                  label="Kebijakan Keterlambatan"
                  value={
                    user.shift ? `Toleransi maks. ${user.shift.toleransi_menit ?? 0} menit` : '-'
                  }
                  icon={Timer}
                />
              </div>
              <p className="text-xs font-medium text-ink-muted pt-1">
                Terakhir diperbarui: <span className="font-bold text-ink-soft">{formatDateTime(user.diubah_pada)}</span>
              </p>
            </div>
          </div>
        </section>

        {/* KARTU 2: GANTI FOTO PROFIL */}
        <section className="bg-surface rounded-[24px] p-5 sm:p-8 border-[1.5px] border-border shadow-(--shadow-card)">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 sm:pb-6 border-b border-border/80 gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="uppercase text-xs font-extrabold text-ink-muted tracking-[0.06em]">
                IDENTITAS VISUAL
              </span>
              <AnimatedHeading
                text="Ganti Foto Profil"
                as="h2"
                className="font-display font-extrabold text-xl text-ink tracking-tight leading-tight"
              />
            </div>
            <div className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-sky-tint text-status-izin-text text-xs font-extrabold self-start sm:self-center shrink-0">
              <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>JPG, PNG, atau WebP (Maks. 2 MB)</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 pt-6 items-start">
            {/* Left Side: Avatar Preview (5 cols) */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center p-6 bg-surface-subtle/70 rounded-[20px] border border-border text-center gap-5">
              <div className="relative w-32 h-32 rounded-full overflow-hidden border-2 border-border shadow-sm shrink-0 bg-white flex items-center justify-center">
                {fotoSrc ? (
                  <img
                    src={fotoSrc}
                    alt={user.nama ? `Foto Profil ${user.nama}` : 'Foto Profil'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-display font-extrabold text-3xl text-ink bg-butter w-full h-full flex items-center justify-center">
                    {initialsOf(user.nama)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 justify-center w-full">
                <button
                  type="button"
                  onClick={() => fotoInputRef.current?.click()}
                  disabled={fotoBusy}
                  className="h-10 px-4 rounded-full bg-white border-[1.5px] border-border-strong text-ink font-extrabold text-xs sm:text-sm hover:bg-surface-subtle active:translate-y-0.5 transition-all inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Upload className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                  <span>{fotoPreview ? 'Pilih foto lain' : 'Ganti foto'}</span>
                </button>
                {fotoPreview && (
                  <button
                    type="button"
                    onClick={clearPreview}
                    disabled={fotoBusy}
                    className="h-10 px-4 rounded-full text-status-alpha-text font-bold text-xs sm:text-sm hover:bg-status-alpha-bg/70 transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                    <span>Batal pilih</span>
                  </button>
                )}
              </div>
            </div>

            {/* Right Side: Dropzone & Save CTA (7 cols) */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              <div
                role="button"
                tabIndex={0}
                onClick={() => fotoInputRef.current?.click()}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    fotoInputRef.current?.click();
                  }
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDropFoto}
                className={`group rounded-[24px] border-2 border-dashed p-6 sm:p-7 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3.5 ${
                  dragOver
                    ? 'border-sky bg-sky-tint/30'
                    : 'border-mist bg-white hover:bg-surface-subtle/40 hover:border-sky'
                }`}
              >
                <input
                  ref={fotoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePickFoto}
                  className="hidden"
                  aria-hidden="true"
                  tabIndex={-1}
                />

                <div className="w-14 h-14 rounded-full bg-ink flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                  <Camera className="w-6 h-6 text-butter" aria-hidden="true" />
                </div>

                <div className="flex flex-col items-center gap-1">
                  <h3 className="text-base font-extrabold text-ink leading-tight">
                    Pilih atau seret foto baru
                  </h3>
                  <p className="text-xs sm:text-[13px] font-medium text-ink-muted leading-normal max-w-[340px]">
                    Seret foto ke sini atau pilih berkas dari perangkat (JPG, PNG, WebP maks. 2 MB)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    fotoInputRef.current?.click();
                  }}
                  disabled={fotoBusy}
                  className="h-11 px-5 rounded-full bg-white text-ink border-[1.5px] border-border-strong font-extrabold text-sm hover:bg-surface-subtle active:translate-y-0.5 transition-all inline-flex items-center gap-2 shadow-(--shadow-btn-subtle) cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  <span>Unggah Berkas</span>
                </button>
              </div>

              {fotoError && (
                <p
                  role="alert"
                  className="rounded-xl bg-status-alpha-bg border border-tomato/25 px-3.5 py-2.5 text-xs font-semibold text-status-alpha-text"
                >
                  {fotoError}
                </p>
              )}
              {fotoSuccess && (
                <p
                  role="status"
                  className="rounded-xl bg-status-hadir-bg border border-mint/25 px-3.5 py-2.5 text-xs font-bold text-status-hadir-text"
                >
                  {fotoSuccess}
                </p>
              )}

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-1">
                <div className="flex items-start gap-2.5 text-ink-muted flex-1">
                  <span className="w-5 h-5 rounded-full bg-sky-tint flex items-center justify-center shrink-0 mt-0.5 text-status-izin-text">
                    <Info className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <p className="text-xs font-medium leading-relaxed text-ink-muted">
                    Foto profil baru akan otomatis disinkronkan ke navbar dan kartu presensi harian.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleUploadFoto}
                  disabled={fotoBusy || !fotoPreview}
                  aria-busy={fotoBusy}
                  className="h-12 px-6 rounded-full bg-ink text-white font-extrabold text-sm sm:text-[15px] shadow-(--shadow-btn) hover:bg-ink-soft active:translate-y-0.5 transition-all inline-flex items-center justify-center gap-2 shrink-0 w-full sm:w-auto cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:translate-y-0"
                >
                  {fotoBusy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Mengunggah...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" aria-hidden="true" />
                      <span>Simpan Foto Profil</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* KARTU 3: GANTI PASSWORD (3-COL DESKTOP GRID) */}
        <section className="bg-surface rounded-[24px] p-5 sm:p-8 border-[1.5px] border-border shadow-(--shadow-card)">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between pb-5 sm:pb-6 border-b border-border/80 gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="uppercase text-xs font-extrabold text-ink-muted tracking-[0.06em]">
                KEAMANAN AKUN
              </span>
              <AnimatedHeading
                text="Ganti Password"
                as="h2"
                className="font-display font-extrabold text-xl sm:text-[22px] text-ink tracking-tight leading-tight"
              />
              <p className="text-sm text-ink-muted font-medium leading-relaxed mt-1">
                Perbarui kata sandi secara berkala untuk menjaga keamanan akun karyawan Anda.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit(onSubmitPassword)} className="flex flex-col gap-6 pt-6" noValidate>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
              {[
                {
                  id: 'password_lama',
                  label: 'Password Lama',
                  placeholder: 'Masukkan password saat ini',
                  helper: 'Kredensial login akun saat ini',
                  show: showOld,
                  toggle: () => setShowOld((v) => !v),
                  autoComplete: 'current-password',
                },
                {
                  id: 'password_baru',
                  label: 'Password Baru',
                  placeholder: 'Minimal 8 karakter',
                  helper: 'Berbeda dari password lama',
                  show: showNew,
                  toggle: () => setShowNew((v) => !v),
                  autoComplete: 'new-password',
                },
                {
                  id: 'konfirmasi_password',
                  label: 'Konfirmasi Password Baru',
                  placeholder: 'Ulangi password baru',
                  helper: 'Pastikan cocok dengan password baru',
                  show: showConfirm,
                  toggle: () => setShowConfirm((v) => !v),
                  autoComplete: 'new-password',
                },
              ].map((field) => (
                <div key={field.id} className="flex flex-col gap-1.5 min-w-0">
                  <label htmlFor={field.id} className="font-extrabold text-sm text-ink">
                    {field.label}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id={field.id}
                      type={field.show ? 'text' : 'password'}
                      autoComplete={field.autoComplete}
                      placeholder={field.placeholder}
                      aria-invalid={errors[field.id] ? 'true' : undefined}
                      aria-describedby={errors[field.id] ? `${field.id}-error` : undefined}
                      {...register(field.id, {
                        onChange: () => {
                          if (pwError) setPwError('');
                          if (pwSuccess) setPwSuccess('');
                        },
                      })}
                      className={`w-full h-[52px] pl-4 pr-11 rounded-2xl bg-white border-2 text-sm sm:text-[15px] font-medium text-ink placeholder:text-ink-muted/70 focus:outline-none transition-colors ${
                        errors[field.id]
                          ? 'border-tomato focus:border-tomato'
                          : 'border-border focus:border-ink'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={field.toggle}
                      aria-label={
                        field.show ? `Sembunyikan ${field.label}` : `Tampilkan ${field.label}`
                      }
                      className="absolute right-2 p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                    >
                      {field.show ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors[field.id] ? (
                    <p
                      id={`${field.id}-error`}
                      role="alert"
                      className="text-xs font-semibold text-status-alpha-text"
                    >
                      {errors[field.id].message}
                    </p>
                  ) : (
                    <span className="text-xs font-medium text-ink-muted leading-tight">
                      {field.helper}
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Requirements Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-extrabold text-xs text-ink-soft mr-1">Persyaratan Sandi:</span>
              <span
                className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-bold border ${
                  minLenOk
                    ? 'bg-status-hadir-bg text-status-hadir-text border-mint/25'
                    : 'bg-surface-subtle text-ink-soft border-border'
                }`}
              >
                <Check className={`w-3.5 h-3.5 ${minLenOk ? 'text-mint' : 'text-sky'}`} aria-hidden="true" />
                Min. 8 karakter
              </span>
              <span
                className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-bold border ${
                  diffOldOk
                    ? 'bg-status-hadir-bg text-status-hadir-text border-mint/25'
                    : 'bg-surface-subtle text-ink-soft border-border'
                }`}
              >
                <Check className={`w-3.5 h-3.5 ${diffOldOk ? 'text-mint' : 'text-sky'}`} aria-hidden="true" />
                Password baru berbeda dari yang lama
              </span>
            </div>

            {pwError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-status-alpha-bg border border-tomato/25 px-3.5 py-2.5"
              >
                <AlertCircle className="w-4 h-4 text-status-alpha-text shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-xs font-semibold text-status-alpha-text">{pwError}</p>
              </div>
            )}
            {pwSuccess && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl bg-status-hadir-bg border border-mint/25 px-3.5 py-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-status-hadir-text shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-xs font-bold text-status-hadir-text">{pwSuccess}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-5 border-t border-border">
              <button
                type="button"
                onClick={() => {
                  reset();
                  setPwError('');
                  setPwSuccess('');
                }}
                disabled={isSubmitting}
                className="h-11 px-6 rounded-full bg-white border-[1.5px] border-border-strong text-ink font-extrabold text-sm hover:bg-surface-subtle active:translate-y-0.5 transition-all inline-flex items-center justify-center shadow-(--shadow-btn-subtle) cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
                className="h-11 px-7 rounded-full bg-ink text-white font-extrabold text-sm shadow-(--shadow-btn) hover:bg-ink-soft active:translate-y-0.5 transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:translate-y-0"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>Perbarui Password</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

export default function UserSettingPage() {
  return (
    <React.Suspense fallback={<SettingSkeleton />}>
      <SettingContent />
    </React.Suspense>
  );
}
