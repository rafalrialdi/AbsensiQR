import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Lock,
  Unlock,
  Clock,
  Users,
  CheckCircle2,
  FileCheck2,
  Hourglass,
  UserCheck,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Info,
  X,
  Loader2,
  Upload,
  Calendar,
  FileImage,
} from 'lucide-react';
import { api } from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';
import { DashboardSkeleton } from '../../components/SkeletonLoader';
import { AnimatedCounter } from '../../components/AnimatedCounter';
import { DashboardGrafikSection } from '../../components/dashboard/DashboardGrafikSection';
import { useRowAnimation } from '../../hooks/useRowAnimation';

const AVATAR_PALETTES = [
  'bg-sky-tint text-sky',
  'bg-butter text-ink',
  'bg-status-sakit-bg text-status-sakit-text',
  'bg-status-terlambat-bg text-status-terlambat-text',
  'bg-status-alpha-bg text-status-alpha-text',
  'bg-surface-container text-ink',
];

function formatDuration(totalSeconds) {
  const s = Math.max(0, totalSeconds);
  const hrs = String(Math.floor(s / 3600)).padStart(2, '0');
  const mins = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const [belumPage, setBelumPage] = useState(1);
  const [masukPage, setMasukPage] = useState(1);
  const [countdown, setCountdown] = useState(0);
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [modalState, setModalState] = useState({
    open: false,
    mode: 'manual', // 'manual' | 'leave'
    user: null,
  });
  const [formState, setFormState] = useState({
    shift_id: '',
    status: 'Hadir',
    catatan: '',
    file: null,
  });
  const [formError, setFormError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const masukBodyRef = useRef(null);
  const belumListRef = useRef(null);
  const toastTimerRef = useRef(null);

  const { data: dashRes, isLoading } = useQuery({
    queryKey: ['admin', 'dashboard', belumPage],
    queryFn: () => api(`/admin/dashboard?page=${belumPage}&limit=6`),
  });

  const { data: sessionRes } = useQuery({
    queryKey: ['admin', 'session'],
    queryFn: () => api('/admin/session'),
  });

  const { data: shiftsRes } = useQuery({
    queryKey: ['admin', 'shifts'],
    queryFn: () => api('/admin/shifts'),
  });

  const dashboard = dashRes?.data || {};
  const ringkasan = dashboard.ringkasan || {};
  const absenMasuk = useMemo(() => dashRes?.data?.absen_masuk || [], [dashRes?.data?.absen_masuk]);
  const belumAbsen = dashboard.belum_absen || { data: [], total: 0, page: 1, total_pages: 1 };

  const sessions = sessionRes?.data?.locations || [];
  const activeLocation = sessions[0] || null;
  const activeLocId = activeLocation?.lokasi?.id;
  const activeLocName = activeLocation?.lokasi?.nama;
  const isSessionOpen = Boolean(activeLocation?.terbuka);
  const shifts = useMemo(
    () => (shiftsRes?.data?.shifts || []).filter((s) => s.aktif),
    [shiftsRes]
  );

  // Sync countdown seconds
  useEffect(() => {
    const remaining = activeLocation?.session?.sisa_detik || 0;
    setCountdown(remaining);
  }, [activeLocation?.session?.sisa_detik, isSessionOpen]);

  useEffect(() => {
    if (!isSessionOpen) return undefined;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          queryClient.invalidateQueries({ queryKey: ['admin', 'session'] });
          queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isSessionOpen, queryClient]);

  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  const showToast = useCallback((msg) => {
    clearTimeout(toastTimerRef.current);
    setToastMsg(msg);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const openSessionMut = useMutation({
    mutationFn: (lokasi_id) =>
      api('/admin/session/open', { method: 'POST', body: { lokasi_id } }),
    meta: { invalidates: [['admin', 'session'], ['admin', 'dashboard']] },
    onSuccess: () => showToast('Sesi absensi berhasil dibuka'),
    onError: (err) => showToast(err?.message || 'Gagal membuka sesi absensi'),
  });

  const closeSessionMut = useMutation({
    mutationFn: (lokasi_id) =>
      api('/admin/session/close', { method: 'POST', body: { lokasi_id } }),
    meta: { invalidates: [['admin', 'session'], ['admin', 'dashboard']] },
    onSuccess: () => {
      setCloseConfirmOpen(false);
      showToast('Sesi absensi berhasil ditutup');
    },
    onError: (err) => {
      setCloseConfirmOpen(false);
      showToast(err?.message || 'Gagal menutup sesi absensi');
    },
  });

  const manualMut = useMutation({
    mutationFn: (formData) =>
      api('/admin/attendance/manual', { method: 'POST', body: formData }),
    meta: { invalidates: [['admin', 'dashboard'], ['admin', 'rekap']] },
    onSuccess: () => {
      setModalState({ open: false, mode: 'manual', user: null });
      showToast('Absen manual berhasil dicatat');
    },
    onError: (err) => {
      setFormError(err?.message || 'Gagal mencatat absen');
    },
  });

  useEffect(() => {
    if (!modalState.open && !closeConfirmOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (closeConfirmOpen && !closeSessionMut.isPending) setCloseConfirmOpen(false);
        else if (modalState.open && !manualMut.isPending) {
          setModalState({ open: false, mode: 'manual', user: null });
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalState.open, closeConfirmOpen, closeSessionMut.isPending, manualMut.isPending]);

  const openModal = useCallback(
    (mode, user) => {
      const defaultShiftId = user?.shift_default_id || shifts[0]?.id || '';
      setFormState({
        shift_id: String(defaultShiftId),
        status: mode === 'leave' ? 'Izin' : 'Hadir',
        catatan: '',
        file: null,
      });
      setFormError('');
      setModalState({ open: true, mode, user });
    },
    [shifts]
  );

  const handleManualSubmit = useCallback(
    (e) => {
      e.preventDefault();
      if (manualMut.isPending) return;
      if (!formState.shift_id) {
        setFormError('Shift wajib dipilih');
        return;
      }
      if (!formState.catatan.trim()) {
        setFormError('Catatan alasan wajib diisi');
        return;
      }

      const fd = new FormData();
      fd.append('user_id', String(modalState.user.id));
      fd.append('shift_id', String(formState.shift_id));
      fd.append('status', formState.status);
      fd.append('catatan', formState.catatan.trim());
      if (formState.file) {
        fd.append('lampiran', formState.file);
      }
      manualMut.mutate(fd);
    },
    [formState, manualMut, modalState.user]
  );

  // Client-side pagination for absen_masuk (6 rows/page)
  const masukLimit = 6;
  const masukTotalPages = Math.max(1, Math.ceil(absenMasuk.length / masukLimit));
  const belumTotalPages = Math.max(1, belumAbsen.total_pages || 1);

  useEffect(() => {
    if (masukPage > masukTotalPages) setMasukPage(masukTotalPages);
  }, [masukPage, masukTotalPages]);

  useEffect(() => {
    if (belumPage > belumTotalPages) setBelumPage(belumTotalPages);
  }, [belumPage, belumTotalPages]);

  const paginatedMasuk = useMemo(() => {
    const start = (masukPage - 1) * masukLimit;
    return absenMasuk.slice(start, start + masukLimit);
  }, [absenMasuk, masukPage]);

  useRowAnimation(masukBodyRef, {
    selector: 'tr[data-row-id]',
    attr: 'data-row-id',
    direction: 'left',
    deps: [paginatedMasuk],
    resetKey: masukPage,
    enabled: !isLoading,
  });

  useRowAnimation(belumListRef, {
    selector: '[data-belum-id]',
    attr: 'data-belum-id',
    direction: 'right',
    deps: [belumAbsen.data],
    resetKey: belumPage,
    enabled: !isLoading,
  });

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  const izinCount = absenMasuk.filter((a) => a.status === 'Izin').length;
  const sakitCount = absenMasuk.filter((a) => a.status === 'Sakit').length;

  return (
    <div className="flex flex-col gap-6">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn)">
          {toastMsg}
        </div>
      )}

      {/* Session Control Card */}
      <section className="w-full bg-surface rounded-3xl p-6 lg:p-7 shadow-(--shadow-card) relative overflow-hidden">
        <div
          className={`absolute -right-16 -top-16 w-64 h-64 rounded-full pointer-events-none opacity-60 ${
            isSessionOpen ? 'bg-status-hadir-bg' : 'bg-surface-subtle'
          }`}
        />
        <div className="absolute right-36 -bottom-12 w-32 h-32 bg-surface-container rounded-full pointer-events-none opacity-40" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {isSessionOpen ? (
              <>
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-status-hadir-bg text-status-hadir-text text-xs font-extrabold uppercase tracking-wider shadow-[0_2px_0_rgba(12,107,65,0.15)]">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-mint opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-mint" />
                  </span>
                  Absen DIBUKA
                </span>
                <span className="text-sm text-ink-muted">
                  Lokasi: <strong className="text-ink">{activeLocName}</strong>
                  {activeLocation?.session?.dibuka_oleh?.nama && (
                    <>
                      {' '}
                      &bull; oleh{' '}
                      <strong className="text-ink">
                        {activeLocation.session.dibuka_oleh.nama}
                      </strong>
                    </>
                  )}
                </span>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-subtle text-xs font-bold text-ink-soft">
                  <Clock className="w-4 h-4 text-mint" />
                  <span>
                    Sisa{' '}
                    <span className="font-mono font-bold text-ink tabular-nums">
                      {formatDuration(countdown)}
                    </span>{' '}
                    sebelum ditutup otomatis
                  </span>
                </div>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-subtle text-ink-soft text-xs font-extrabold uppercase tracking-wider border border-border">
                  <span className="inline-flex rounded-full h-2.5 w-2.5 bg-mist" />
                  ABSEN DITUTUP
                </span>
                <span className="text-sm text-ink-muted">
                  Buka sesi absensi agar karyawan dapat memindai QR di{' '}
                  <strong className="text-ink">{activeLocName || 'lokasi aktif'}</strong>.
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 self-start sm:self-center">
            {isSessionOpen ? (
              <button
                type="button"
                disabled={closeSessionMut.isPending || !activeLocId}
                onClick={() => setCloseConfirmOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-status-alpha-bg text-status-alpha-text text-sm font-extrabold shadow-[0_2px_0_rgba(163,32,22,0.2)] hover:bg-tomato hover:text-white active:translate-y-[2px] transition-all cursor-pointer"
              >
                {closeSessionMut.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                <span>Tutup Absen</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={openSessionMut.isPending || !activeLocId}
                onClick={() => openSessionMut.mutate(activeLocId)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft active:translate-y-[2px] transition-all cursor-pointer"
              >
                {openSessionMut.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Unlock className="w-4 h-4" />
                )}
                <span>Buka Absen</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 5 Stat Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-surface rounded-3xl p-5 shadow-(--shadow-card) flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
              TERJADWAL HARI INI
            </span>
            <div className="w-8 h-8 rounded-full bg-surface-subtle flex items-center justify-center text-ink">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <AnimatedCounter
              value={ringkasan.total_terjadwal ?? 0}
              className="font-display font-extrabold text-[2.75rem] leading-none text-ink tabular-nums"
            />
            <span className="text-xs font-bold text-ink-muted">karyawan</span>
          </div>
        </div>

        <div className="bg-status-hadir-bg rounded-3xl p-5 shadow-(--shadow-card) flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-status-hadir-text">
              HADIR
            </span>
            <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-mint shadow-(--shadow-btn-subtle)">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <AnimatedCounter
              value={ringkasan.hadir ?? 0}
              className="font-display font-extrabold text-[2.75rem] leading-none text-status-hadir-text tabular-nums"
            />
            <span className="text-xs font-bold text-status-hadir-text/80">orang</span>
          </div>
        </div>

        <div className="bg-status-terlambat-bg rounded-3xl p-5 shadow-(--shadow-card) flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-status-terlambat-text">
              TERLAMBAT
            </span>
            <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-saffron shadow-(--shadow-btn-subtle)">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <AnimatedCounter
              value={ringkasan.terlambat ?? 0}
              className="font-display font-extrabold text-[2.75rem] leading-none text-status-terlambat-text tabular-nums"
            />
            <span className="text-xs font-bold text-status-terlambat-text/80">orang</span>
          </div>
        </div>

        <div className="bg-sky-tint rounded-3xl p-5 shadow-(--shadow-card) flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-status-izin-text">
              IZIN &amp; SAKIT
            </span>
            <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-sky shadow-(--shadow-btn-subtle)">
              <FileCheck2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <AnimatedCounter
              value={ringkasan.izin_sakit ?? 0}
              className="font-display font-extrabold text-[2.75rem] leading-none text-status-izin-text tabular-nums"
            />
            <span className="text-xs font-bold text-status-izin-text/80">orang</span>
          </div>
          <div className="mt-2 pt-2 flex items-center gap-3 text-status-izin-text text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-sky" />
              <AnimatedCounter value={izinCount} className="font-mono font-bold tabular-nums" /> Izin
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-lilac" />
              <AnimatedCounter value={sakitCount} className="font-mono font-bold tabular-nums" /> Sakit
            </span>
          </div>
        </div>

        <div className="bg-surface rounded-3xl p-5 shadow-(--shadow-card) flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
              BELUM ABSEN
            </span>
            <div className="w-8 h-8 rounded-full bg-surface-subtle flex items-center justify-center text-ink-muted">
              <Hourglass className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <AnimatedCounter
              value={ringkasan.belum_absen ?? 0}
              className="font-display font-extrabold text-[2.75rem] leading-none text-ink-muted tabular-nums"
            />
            <span className="text-xs font-bold text-ink-muted">orang</span>
          </div>
        </div>
      </section>

      {/* Tiga grafik: garis (baris sendiri), lalu bar + donut (50/50) */}
      <DashboardGrafikSection />

      {/* Two Panels */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Absen Masuk Hari Ini */}
        <div className="xl:col-span-7 bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-5 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="font-display font-extrabold text-xl text-ink tracking-tight">
                Absen Masuk Hari Ini
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-status-hadir-bg text-status-hadir-text text-[11px] font-extrabold uppercase">
                <span className="w-2 h-2 rounded-full bg-mint animate-pulse" />
                Realtime
              </span>
            </div>
            <span className="text-xs font-semibold text-ink-muted tabular-nums">
              Total {absenMasuk.length} dari {ringkasan.total_terjadwal ?? 0} terdata
            </span>
          </div>

          <div className="overflow-x-auto -mx-6 px-6">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle text-ink-muted text-xs font-extrabold uppercase tracking-wider">
                  <th className="py-3 px-3 rounded-l-xl">Karyawan</th>
                  <th className="py-3 px-3">Waktu Masuk</th>
                  <th className="py-3 px-3 rounded-r-xl">Status Presensi</th>
                </tr>
              </thead>
              <tbody ref={masukBodyRef} className="text-ink">
                {paginatedMasuk.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-10 text-center text-sm text-ink-muted">
                      Belum ada karyawan yang absen hari ini.
                    </td>
                  </tr>
                ) : (
                  paginatedMasuk.map((row, idx) => {
                    const initials = (row.nama || '?')
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();
                    const timeStr = row.waktu_scan
                      ? new Date(row.waktu_scan).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        }).replace('.', ':')
                      : '-';
                    const avatarClass = AVATAR_PALETTES[idx % AVATAR_PALETTES.length];

                    return (
                      <tr
                        key={row.id}
                        data-row-id={row.id}
                        className="hover:bg-surface-subtle/70 transition-colors group"
                      >
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-3">
                            {row.foto_profil ? (
                              <img
                                src={row.foto_profil}
                                alt={row.nama}
                                className="w-9 h-9 rounded-full object-cover shrink-0 border border-border"
                              />
                            ) : (
                              <div
                                className={`w-9 h-9 rounded-full flex items-center justify-center font-display font-extrabold text-xs shrink-0 shadow-[0_2px_0_rgba(14,26,68,0.06)] ${avatarClass}`}
                              >
                                {initials}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-ink truncate group-hover:text-sky transition-colors">
                                {row.nama}
                              </div>
                              <div className="text-xs text-ink-muted truncate">
                                {row.shift_nama || 'Shift'} &middot;{' '}
                                {row.sumber === 'manual' ? 'Input Manual' : 'Scan QR'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          {timeStr !== '-' ? (
                            <>
                              <span className="font-mono text-sm font-semibold tabular-nums text-ink">
                                {timeStr}
                              </span>{' '}
                              <span className="text-sm text-ink-muted">WIB</span>
                            </>
                          ) : (
                            <span className="text-sm text-ink-muted">-</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <StatusBadge status={row.status} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {absenMasuk.length > 0 && (
            <div className="pt-4 flex items-center justify-between bg-surface-subtle/50 px-4 py-3 rounded-2xl">
              <span className="text-xs font-semibold text-ink-muted tabular-nums">
                Menampilkan {(masukPage - 1) * masukLimit + 1}&ndash;
                {Math.min(masukPage * masukLimit, absenMasuk.length)} dari {absenMasuk.length}{' '}
                presensi
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={masukPage <= 1}
                  onClick={() => setMasukPage((p) => Math.max(1, p - 1))}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-surface hover:text-ink transition-colors disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {Array.from({ length: masukTotalPages }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setMasukPage(p)}
                    className={`w-8 h-8 rounded-full font-mono font-bold text-xs flex items-center justify-center transition-colors cursor-pointer ${
                      p === masukPage
                        ? 'bg-ink text-white shadow-[0_2px_0_rgba(14,26,68,0.2)]'
                        : 'bg-surface text-ink hover:bg-surface-subtle'
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={masukPage >= masukTotalPages}
                  onClick={() => setMasukPage((p) => Math.min(masukTotalPages, p + 1))}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-ink hover:bg-surface transition-colors disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Belum Absen */}
        <div className="xl:col-span-5 bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-5 overflow-hidden">
          <div className="flex items-center justify-between gap-2 pb-1">
            <div>
              <h2 className="font-display font-extrabold text-xl text-ink tracking-tight">
                Belum Absen
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Daftar staf yang belum memindai QR
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-status-alpha-bg text-status-alpha-text text-xs font-extrabold uppercase tracking-wide tabular-nums">
              {belumAbsen.total ?? 0} Karyawan Menunggu
            </span>
          </div>

          <div ref={belumListRef} className="flex flex-col gap-3.5">
            {(belumAbsen.data || []).length === 0 ? (
              <div className="p-6 rounded-2xl bg-surface-subtle text-center text-sm text-ink-muted">
                Semua karyawan terjadwal sudah tercatat hari ini.
              </div>
            ) : (
              belumAbsen.data.map((u) => {
                const initials = (u.nama || '?')
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                const userShift = shifts.find((s) => s.id === u.shift_default_id);
                const dotColor =
                  userShift?.nama?.toLowerCase() === 'siang'
                    ? 'bg-sky'
                    : userShift?.nama?.toLowerCase() === 'malam'
                    ? 'bg-lilac'
                    : 'bg-mint';

                return (
                  <div
                    key={u.id}
                    data-belum-id={u.id}
                    className="p-4 rounded-2xl bg-surface-subtle/80 hover:bg-surface-subtle transition-colors border border-border/50 flex flex-col gap-3"
                  >
                    <div className="flex items-center gap-3">
                      {u.foto_profil ? (
                        <img
                          src={u.foto_profil}
                          alt={u.nama}
                          className="w-10 h-10 rounded-full object-cover shrink-0 border border-border"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center font-display font-extrabold text-xs text-ink shadow-(--shadow-btn-subtle) shrink-0">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-ink truncate">{u.nama}</div>
                        {userShift ? (
                          <div className="text-xs text-ink-muted flex items-center gap-1.5 mt-0.5">
                            <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                            <span>{userShift.nama}</span>
                            <span className="font-mono font-semibold text-ink-soft tabular-nums">
                              {userShift.jam_masuk?.slice(0, 5)} -{' '}
                              {userShift.jam_pulang?.slice(0, 5)}
                            </span>
                          </div>
                        ) : (
                          <div className="text-xs text-ink-muted truncate">{u.nip_email}</div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-mist/20">
                      <button
                        type="button"
                        onClick={() => openModal('manual', u)}
                        className="h-8 px-3 rounded-full bg-ink text-white text-xs font-bold shadow-[0_2px_0_rgba(14,26,68,0.25)] hover:bg-ink-soft active:translate-y-[2px] transition-all inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Absen manual</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openModal('leave', u)}
                        className="h-8 px-3 rounded-full bg-surface text-ink text-xs font-bold border border-border shadow-(--shadow-btn-subtle) hover:bg-surface-container active:translate-y-[2px] transition-all inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        <span>Tandai Izin/Sakit</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {(belumAbsen.total ?? 0) > 0 && (
            <div className="pt-4 flex items-center justify-between bg-surface-subtle/50 px-4 py-3 rounded-2xl">
              <span className="text-xs font-semibold text-ink-muted tabular-nums">
                Menampilkan {(belumAbsen.page - 1) * 6 + 1}&ndash;
                {Math.min(belumAbsen.page * 6, belumAbsen.total)} dari {belumAbsen.total} karyawan
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={belumPage <= 1}
                  onClick={() => setBelumPage((p) => Math.max(1, p - 1))}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-surface hover:text-ink transition-colors disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {Array.from({ length: belumAbsen.total_pages || 1 }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setBelumPage(p)}
                    className={`w-8 h-8 rounded-full font-mono font-bold text-xs flex items-center justify-center transition-colors cursor-pointer ${
                      p === belumPage
                        ? 'bg-ink text-white shadow-[0_2px_0_rgba(14,26,68,0.2)]'
                        : 'bg-surface text-ink hover:bg-surface-subtle'
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={belumPage >= (belumAbsen.total_pages || 1)}
                  onClick={() => setBelumPage((p) => p + 1)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-surface hover:text-ink transition-colors disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div className="p-4 rounded-2xl bg-surface-container flex items-start gap-3">
            <Info className="w-5 h-5 text-ink shrink-0 mt-0.5" />
            <p className="text-xs font-medium text-ink-soft leading-relaxed">
              Belum absen hari ini belum dihitung Alpha. Alpha dihitung setelah tanggal berganti.
            </p>
          </div>
        </div>
      </section>

      {/* Modal Absen Manual / Tandai Izin-Sakit */}
      {modalState.open && modalState.user && (() => {
        const modalInitials = (modalState.user.nama || '?')
          .split(' ')
          .map((p) => p[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        const modalDateStr = new Intl.DateTimeFormat('id-ID', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).format(new Date());
        const statusOptions =
          modalState.mode === 'leave'
            ? [
                { value: 'Izin', dot: 'bg-sky' },
                { value: 'Sakit', dot: 'bg-lilac' },
              ]
            : [
                { value: 'Hadir', dot: 'bg-mint' },
                { value: 'Terlambat', dot: 'bg-saffron' },
                { value: 'Izin', dot: 'bg-sky' },
                { value: 'Sakit', dot: 'bg-lilac' },
              ];

        return (
          <div
            data-lenis-prevent
            onWheel={(e) => e.stopPropagation()}
            className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto overscroll-contain no-scrollbar"
          >
            <div
              role="dialog"
              aria-modal="true"
              data-lenis-prevent
              onWheel={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              className="bg-surface rounded-[28px] max-w-[560px] w-full p-6 sm:p-7 shadow-[0_24px_48px_-24px_rgba(14,26,68,0.35)] border border-border max-h-[calc(100vh-48px)] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <h3 className="font-display font-extrabold text-[22px] text-ink leading-tight">
                    {modalState.mode === 'leave' ? 'Tandai Izin/Sakit' : 'Absen Manual'}
                  </h3>
                  <p className="text-sm font-medium text-ink-muted mt-1">
                    {modalState.mode === 'leave'
                      ? 'Catat ketidakhadiran karyawan yang sudah memberi kabar.'
                      : 'Catat presensi kehadiran karyawan secara manual.'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Tutup modal"
                  onClick={() => setModalState({ open: false, mode: 'manual', user: null })}
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-surface border-[1.5px] border-border text-ink hover:bg-surface-subtle shadow-[0_2px_0_rgba(14,26,68,0.06)] shrink-0 transition-colors cursor-pointer"
                >
                  <X className="w-[18px] h-[18px]" />
                </button>
              </div>

              {formError && (
                <div className="mb-4 p-3 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
                  {formError}
                </div>
              )}

              <form onSubmit={handleManualSubmit} className="flex flex-col gap-4">
                {/* Karyawan (Readonly) */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-extrabold text-ink">Karyawan</label>
                  <div className="bg-paper border border-border rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-surface-subtle text-ink font-display font-extrabold text-xs flex items-center justify-center shrink-0">
                        {modalInitials}
                      </div>
                      <span className="text-sm font-bold text-ink truncate">
                        {modalState.user.nama}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-border text-xs font-semibold text-ink-muted shrink-0">
                      <Lock className="w-3 h-3" />
                      <span>(Hanya baca)</span>
                    </span>
                  </div>
                </div>

                {/* Tanggal (Readonly) */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-extrabold text-ink">Tanggal</label>
                  <div className="bg-surface border border-border rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-sm font-semibold text-ink">
                    <Calendar className="w-4 h-4 text-ink-muted shrink-0" />
                    <span>{modalDateStr}</span>
                  </div>
                </div>

                {/* Shift */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-extrabold text-ink">Shift</label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={formState.shift_id}
                      onChange={(e) => setFormState((s) => ({ ...s, shift_id: e.target.value }))}
                      className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-border bg-surface text-sm font-semibold text-ink focus:outline-none focus:border-ink"
                    >
                      {shifts.map((sh) => (
                        <option key={sh.id} value={sh.id}>
                          {sh.nama} ({sh.jam_masuk?.slice(0, 5)} - {sh.jam_pulang?.slice(0, 5)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Status Segmented Pill */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-extrabold text-ink">Status</label>
                  <div className="p-1 rounded-full bg-surface-subtle border border-border grid grid-cols-2 gap-1">
                    {statusOptions.map((opt) => {
                      const active = formState.status === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setFormState((s) => ({ ...s, status: opt.value }))}
                          className={`py-2.5 px-3 rounded-full text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                            active
                              ? 'bg-ink text-white shadow-[0_2px_0_rgba(14,26,68,0.2)]'
                              : 'text-ink-soft hover:text-ink'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${opt.dot}`} />
                          <span>{opt.value}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Catatan alasan */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-extrabold text-ink">Catatan alasan *</label>
                    <span className="text-xs font-semibold text-ink-muted">* Wajib diisi</span>
                  </div>
                  <textarea
                    rows={3}
                    value={formState.catatan}
                    onChange={(e) => setFormState((s) => ({ ...s, catatan: e.target.value }))}
                    placeholder={
                      modalState.mode === 'leave'
                        ? 'Contoh: Demam, sudah mengirim surat dokter lewat chat.'
                        : 'Contoh: HP mati saat di kantor, sudah konfirmasi kehadiran ke admin.'
                    }
                    className="w-full px-3.5 py-2.5 rounded-2xl border border-border text-sm font-medium text-ink placeholder:text-ink-muted/70 focus:outline-none focus:border-ink"
                  />
                </div>

                {/* Lampiran (opsional) */}
                <div className="flex flex-col gap-2">
                  <label className="text-sm font-extrabold text-ink">Lampiran (opsional)</label>
                  {formState.file && (
                    <div className="rounded-2xl border border-border bg-surface-subtle/60 px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-sky-tint text-sky flex items-center justify-center shrink-0">
                          <FileImage className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-ink truncate">
                            {formState.file.name}
                          </div>
                          <div className="text-[11px] font-mono text-ink-muted">
                            {Math.max(1, Math.round(formState.file.size / 1024))} KB
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFormState((s) => ({ ...s, file: null }))}
                        className="p-1 rounded-full text-ink-muted hover:text-ink hover:bg-surface cursor-pointer"
                        aria-label="Hapus lampiran"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                  <div>
                    <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-dashed border-border-strong text-xs font-bold text-ink hover:bg-surface-subtle cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{formState.file ? 'Pilih file lain' : 'Pilih file lampiran'}</span>
                      <input
                        type="file"
                        className="hidden"
                        onChange={(e) =>
                          setFormState((s) => ({ ...s, file: e.target.files?.[0] || null }))
                        }
                      />
                    </label>
                  </div>
                </div>

                {/* Info Box */}
                <div className="rounded-2xl bg-sky-tint/70 border border-border p-3.5 flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-sky shrink-0 mt-0.5" />
                  <p className="text-xs font-medium text-ink-soft leading-relaxed">
                    {modalState.mode === 'leave'
                      ? 'Izin dan sakit tetap tercatat di rekap (tidak dianggap libur) dan tidak dihitung Alpha. Perubahan ini tercatat di audit log.'
                      : 'Presensi manual dicatat langsung ke rekap hari ini dengan sumber Input Manual dan tercatat di audit log.'}
                  </p>
                </div>

                {/* Footer Actions */}
                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalState({ open: false, mode: 'manual', user: null })}
                    className="px-5 py-2.5 rounded-full bg-surface border border-border text-sm font-bold text-ink hover:bg-surface-subtle cursor-pointer transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={manualMut.isPending}
                    aria-busy={manualMut.isPending}
                    className="px-6 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    {manualMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Simpan</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Dialog Konfirmasi Tutup Sesi */}
      {closeConfirmOpen && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-[75] bg-ink/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi tutup sesi absensi"
            className="bg-surface rounded-[24px] max-w-md w-full p-6 border border-border shadow-[0_24px_48px_-24px_rgba(14,26,68,0.35)]"
          >
            <h3 className="font-display font-extrabold text-xl text-ink">
              Tutup Sesi Absensi?
            </h3>
            <p className="text-sm font-medium text-ink-soft mt-2 leading-relaxed">
              Karyawan di <strong className="text-ink">{activeLocName || 'lokasi ini'}</strong> tidak
              akan bisa memindai QR sampai sesi dibuka kembali.
            </p>
            <div className="flex items-center justify-end gap-2.5 mt-6">
              <button
                type="button"
                disabled={closeSessionMut.isPending}
                onClick={() => setCloseConfirmOpen(false)}
                className="px-5 py-2.5 rounded-full bg-surface border border-border text-sm font-bold text-ink hover:bg-surface-subtle cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={closeSessionMut.isPending}
                onClick={() => closeSessionMut.mutate(activeLocId)}
                className="px-5 py-2.5 rounded-full bg-tomato text-white text-sm font-extrabold shadow-(--shadow-btn) hover:opacity-90 inline-flex items-center gap-2 cursor-pointer"
              >
                {closeSessionMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Ya, Tutup Sesi</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
