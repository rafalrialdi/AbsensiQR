import React, { useState, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  Edit3,
  KeyRound,
  UserX,
  UserCheck,
  Clock,
  ArrowLeftRight,
  Plus,
  Trash2,
  Info,
  Mail,
  IdCard,
  QrCode,
  FileEdit,
  Loader2,
  X,
  Copy,
  Check,
  ChevronDown,
  AlertTriangle,
  CircleCheck,
  MonitorSmartphone,
} from 'lucide-react';
import { api } from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';
import { TableSkeleton } from '../../components/SkeletonLoader';
import { useRowAnimation } from '../../hooks/useRowAnimation';

const UserCreatePage = React.lazy(() => import('./UserCreatePage'));

const DAY_NAMES = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
  7: 'Minggu',
};

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const LONG_MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function formatDateLong(dateStr) {
  if (!dateStr) return '-';
  const clean = String(dateStr).slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return clean;
  return `${d} ${LONG_MONTHS[m - 1] || ''} ${y}`;
}

function formatDateShort(dateStr) {
  if (!dateStr) return '-';
  const clean = String(dateStr).slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return clean;
  return `${d} ${SHORT_MONTHS[m - 1] || ''} ${y}`;
}

function formatDateDayMonth(dateStr) {
  if (!dateStr) return '';
  const clean = String(dateStr).slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return clean;
  return `${d} ${SHORT_MONTHS[m - 1] || ''}`;
}

function getDayName(dateStr) {
  if (!dateStr) return '-';
  const clean = String(dateStr).slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return '-';
  const dt = new Date(y, m - 1, d);
  const jsDay = dt.getDay(); // 0=Sun..6=Sat
  const isoDay = jsDay === 0 ? 7 : jsDay;
  return DAY_NAMES[isoDay] || '-';
}

function formatHariKerja(arr) {
  if (!Array.isArray(arr) || arr.length === 0) return '-';
  const sorted = [...new Set(arr.map(Number).filter((n) => n >= 1 && n <= 7))].sort((a, b) => a - b);
  if (sorted.length === 0) return '-';
  if (sorted.length === 1) return DAY_NAMES[sorted[0]];
  const isConsecutive = sorted.every((val, idx) => idx === 0 || val === sorted[idx - 1] + 1);
  if (isConsecutive) {
    return `${DAY_NAMES[sorted[0]]} - ${DAY_NAMES[sorted[sorted.length - 1]]}`;
  }
  return sorted.map((d) => DAY_NAMES[d]?.slice(0, 3)).join(', ');
}

function formatShiftLabel(nama, jamMasuk, jamPulang) {
  if (!nama) return '-';
  if (jamMasuk && jamPulang) {
    return `${nama} (${String(jamMasuk).slice(0, 5)} - ${String(jamPulang).slice(0, 5)})`;
  }
  return nama;
}

export default function UserDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [excOpen, setExcOpen] = useState(false);
  const [excForm, setExcForm] = useState({
    tanggal: '',
    tipe: 'libur',
    shift_id: '',
    catatan: '',
  });
  const [swapOpen, setSwapOpen] = useState(false);
  const [swapForm, setSwapForm] = useState({
    tanggal_libur: '',
    tanggal_masuk: '',
    shift_id: '',
    catatan: '',
  });
  const [resetResult, setResetResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [confirmToggle, setConfirmToggle] = useState(false);
  const [toggleError, setToggleError] = useState('');
  const [toastMsg, setToastMsg] = useState(location.state?.toast || '');
  const [modalError, setModalError] = useState('');

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  }, []);

  React.useEffect(() => {
    if (location.state?.toast) {
      const timer = setTimeout(() => setToastMsg(''), 3500);
      return () => clearTimeout(timer);
    }
  }, [location.state?.toast]);

  const isNumericId = /^\d+$/.test(String(id || ''));

  const { data: userRes, isLoading } = useQuery({
    queryKey: ['admin', 'users', id],
    queryFn: () => api(`/admin/users/${id}`),
    enabled: isNumericId,
  });

  const { data: shiftsRes } = useQuery({
    queryKey: ['admin', 'shifts'],
    queryFn: () => api('/admin/shifts'),
    enabled: isNumericId,
  });

  const user = userRes?.data?.user || userRes?.data || null;
  const recentAttendances = user?.recent_attendances || userRes?.data?.recent_attendances || [];
  const exceptions = user?.schedule_exceptions || userRes?.data?.schedule_exceptions || [];
  const shifts = (shiftsRes?.data?.shifts || []).filter((s) => s.aktif);

  const excBodyRef = useRef(null);
  const attBodyRef = useRef(null);

  useRowAnimation(excBodyRef, {
    selector: 'tr[data-anim-id]',
    direction: 'top',
    deps: [exceptions],
    resetKey: id,
    enabled: !isLoading,
  });

  useRowAnimation(attBodyRef, {
    selector: 'tr[data-anim-id]',
    direction: 'top',
    deps: [recentAttendances],
    resetKey: id,
    enabled: !isLoading,
  });

  const resetMut = useMutation({
    mutationFn: () => api(`/admin/users/${id}/reset-password`, { method: 'POST' }),
    meta: { invalidates: [['admin', 'users', id]] },
    onSuccess: (res) => {
      setResetResult(res?.data?.password_baru || res?.data?.temporary_password || 'Berhasil direset');
    },
    onError: (err) => showToast(err?.message || 'Gagal mereset password'),
  });

  const toggleMut = useMutation({
    mutationFn: () => api(`/admin/users/${id}/toggle-aktif`, { method: 'POST' }),
    meta: { invalidates: [['admin', 'users', id], ['admin', 'users'], ['admin', 'dashboard']] },
    onSuccess: () => {
      setConfirmToggle(false);
      setToggleError('');
      showToast('Status akun berhasil diubah');
    },
    onError: (err) => {
      setToggleError(err?.message || 'Gagal mengubah status akun');
    },
  });

  const excCreateMut = useMutation({
    mutationFn: (payload) =>
      api(`/admin/users/${id}/exceptions`, { method: 'POST', body: payload }),
    meta: { invalidates: [['admin', 'users', id], ['admin', 'dashboard']] },
    onSuccess: () => {
      setExcOpen(false);
      showToast('Pengecualian jadwal ditambahkan');
    },
    onError: (err) => setModalError(err?.message || 'Gagal menambah pengecualian'),
  });

  const excDeleteMut = useMutation({
    mutationFn: (excId) =>
      api(`/admin/users/${id}/exceptions/${excId}`, { method: 'DELETE' }),
    meta: { invalidates: [['admin', 'users', id], ['admin', 'dashboard']] },
    onSuccess: () => showToast('Pengecualian jadwal dihapus'),
  });

  const swapMut = useMutation({
    mutationFn: (payload) =>
      api(`/admin/users/${id}/swap`, { method: 'POST', body: payload }),
    meta: { invalidates: [['admin', 'users', id], ['admin', 'dashboard']] },
    onSuccess: () => {
      setSwapOpen(false);
      showToast('Jadwal berhasil ditukar');
    },
    onError: (err) => setModalError(err?.message || 'Gagal menukar jadwal'),
  });

  if (id === 'new') {
    return <UserCreatePage />;
  }

  if (isLoading) return <TableSkeleton rows={8} />;

  if (!user) {
    return (
      <div className="w-full max-w-[1000px] mx-auto bg-surface rounded-2xl p-8 border border-border shadow-(--shadow-card) text-center">
        <p className="text-ink-muted mb-4">User tidak ditemukan.</p>
        <button
          type="button"
          onClick={() => navigate('/admin/users')}
          className="px-5 py-2.5 rounded-full bg-ink text-white text-sm font-bold cursor-pointer"
        >
          Kembali ke daftar
        </button>
      </div>
    );
  }

  let hariKerjaArr = [];
  if (Array.isArray(user.hari_kerja)) {
    hariKerjaArr = user.hari_kerja;
  } else if (typeof user.hari_kerja === 'string') {
    try {
      hariKerjaArr = JSON.parse(user.hari_kerja);
    } catch {
      hariKerjaArr = [];
    }
  }

  const initials = (user.nama || '?')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const subtitleParts = [user.jabatan, user.departemen, user.penempatan].filter(Boolean);

  return (
    <div className="w-full max-w-[1000px] mx-auto pb-8 flex flex-col gap-6">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn)">
          {toastMsg}
        </div>
      )}

      {/* Back Navigation Action */}
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => navigate('/admin/users')}
          className="inline-flex items-center gap-2 bg-surface text-ink px-4 py-2 rounded-full border border-border-strong text-[14px] font-bold shadow-[0_4px_0_rgba(14,26,68,0.08)] hover:bg-surface-subtle active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-all cursor-pointer"
        >
          <ArrowLeft className="w-[18px] h-[18px]" />
          <span>Kembali ke daftar</span>
        </button>
      </div>

      {/* 1. HEADER CARD (User Profile Header) */}
      <section className="bg-surface rounded-2xl p-6 border border-border shadow-(--shadow-card)">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <div className="relative shrink-0">
              {user.foto_profil_url ? (
                <img
                  src={user.foto_profil_url}
                  alt={user.nama}
                  className="w-20 h-20 rounded-full object-cover border-2 border-surface shadow-sm ring-2 ring-border"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-sky-tint border-2 border-surface shadow-sm ring-2 ring-border flex items-center justify-center font-display font-extrabold text-2xl text-ink">
                  {initials}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-ink text-[28px] font-extrabold tracking-[-0.035em] leading-[1.1]">
                  {user.nama}
                </h2>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[12px] font-extrabold px-3 py-1 rounded-full uppercase tracking-wider ${
                      user.aktif
                        ? 'bg-status-hadir-bg text-status-hadir-text'
                        : 'bg-status-alpha-bg text-status-alpha-text'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        user.aktif ? 'bg-mint' : 'bg-tomato'
                      }`}
                    />
                    {user.aktif ? 'Aktif' : 'Nonaktif'}
                  </span>
                  <span
                    className={`inline-flex items-center text-[12px] font-extrabold px-3 py-1 rounded-full uppercase tracking-wider ${
                      user.role === 'admin'
                        ? 'bg-butter text-ink'
                        : 'bg-sky-tint text-status-izin-text'
                    }`}
                  >
                    {user.role === 'admin' ? 'Admin' : 'User'}
                  </span>
                </div>
              </div>

              <p className="text-ink-soft text-[14px] font-semibold">
                {subtitleParts.length > 0 ? subtitleParts.join(' • ') : '-'}
              </p>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-ink-muted text-[13px] font-medium">
                <div className="flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-ink-muted shrink-0" />
                  <span className="select-all">{user.nip_email}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <IdCard className="w-4 h-4 text-ink-muted shrink-0" />
                  <span className="tabular-nums text-ink-soft font-bold tracking-wide">
                    NIK: {user.nik || '-'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 lg:pt-0 shrink-0">
            <button
              type="button"
              onClick={() => navigate(`/admin/users/${id}/edit`)}
              className="inline-flex items-center gap-1.5 bg-surface text-ink text-[14px] font-bold px-4 py-2 rounded-full border border-border-strong shadow-[0_4px_0_rgba(14,26,68,0.08)] hover:bg-surface-subtle active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-all cursor-pointer"
            >
              <Edit3 className="w-[17px] h-[17px]" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              disabled={resetMut.isPending}
              onClick={() => resetMut.mutate()}
              className="inline-flex items-center gap-1.5 bg-surface text-ink text-[14px] font-bold px-4 py-2 rounded-full border border-border-strong shadow-[0_4px_0_rgba(14,26,68,0.08)] hover:bg-surface-subtle active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-all cursor-pointer"
            >
              <KeyRound className="w-[17px] h-[17px]" />
              <span>Reset password</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setToggleError('');
                setConfirmToggle(true);
              }}
              className={`inline-flex items-center gap-1.5 bg-surface text-[14px] font-bold px-4 py-2 rounded-full border active:translate-y-0.5 transition-all cursor-pointer ${
                user.aktif
                  ? 'text-status-alpha-text border-tomato/30 hover:bg-status-alpha-bg/30'
                  : 'text-status-hadir-text border-mint/40 hover:bg-status-hadir-bg/30'
              }`}
            >
              {user.aktif ? (
                <UserX className="w-[17px] h-[17px]" />
              ) : (
                <UserCheck className="w-[17px] h-[17px]" />
              )}
              <span>{user.aktif ? 'Nonaktifkan' : 'Aktifkan'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. CARD "Jadwal kerja" */}
      <section className="bg-surface rounded-2xl p-6 border border-border shadow-(--shadow-card)">
        <div className="flex flex-col gap-1 pb-4">
          <span className="text-ink-muted text-[12px] font-extrabold uppercase tracking-wider">
            KONFIGURASI
          </span>
          <h3 className="font-display text-ink text-[20px] font-extrabold tracking-[-0.02em]">
            Jadwal kerja
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          <div className="p-4 rounded-xl bg-surface-subtle flex flex-col gap-1.5 border border-border">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Tanggal mulai
            </span>
            <span className="text-[16px] font-bold text-ink tabular-nums">
              {formatDateLong(user.tanggal_mulai)}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-surface-subtle flex flex-col gap-1.5 border border-border">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Hari kerja
            </span>
            <span className="text-[16px] font-bold text-ink">
              {formatHariKerja(hariKerjaArr)}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-surface-subtle flex flex-col gap-1.5 border border-border">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
              Shift default
            </span>
            <div className="flex items-center gap-1.5 text-[16px] font-bold text-ink tabular-nums">
              <Clock className="w-[18px] h-[18px] text-ink-muted shrink-0" />
              <span>
                {formatShiftLabel(user.shift?.nama, user.shift?.jam_masuk, user.shift?.jam_pulang)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 3. CARD "Pengecualian jadwal" */}
      <section className="bg-surface rounded-2xl p-6 border border-border shadow-(--shadow-card)">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex flex-col gap-1">
            <span className="text-ink-muted text-[12px] font-extrabold uppercase tracking-wider">
              PENGATURAN KHUSUS
            </span>
            <h3 className="font-display text-ink text-[20px] font-extrabold tracking-[-0.02em]">
              Pengecualian jadwal
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setModalError('');
                setSwapForm({
                  tanggal_libur: '',
                  tanggal_masuk: '',
                  shift_id: user.shift_default_id ? String(user.shift_default_id) : '',
                  catatan: '',
                });
                setSwapOpen(true);
              }}
              className="inline-flex items-center gap-1.5 bg-surface text-ink text-[14px] font-bold px-3.5 py-1.5 rounded-full border border-border-strong hover:bg-surface-subtle active:translate-y-0.5 transition-all cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>Tukar jadwal</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setModalError('');
                setExcForm({
                  tanggal: '',
                  tipe: 'libur',
                  shift_id: user.shift_default_id ? String(user.shift_default_id) : '',
                  catatan: '',
                });
                setExcOpen(true);
              }}
              className="inline-flex items-center gap-1.5 bg-ink text-white text-[14px] font-bold px-3.5 py-1.5 rounded-full shadow-[0_4px_0_rgba(14,26,68,0.22)] active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.22)] hover:bg-ink-soft transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah pengecualian</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-subtle text-ink-soft text-[12px] font-extrabold uppercase tracking-wider">
                <th className="py-3 px-4 font-extrabold">Tanggal</th>
                <th className="py-3 px-4 font-extrabold">Hari</th>
                <th className="py-3 px-4 font-extrabold">Tipe</th>
                <th className="py-3 px-4 font-extrabold">Shift</th>
                <th className="py-3 px-4 font-extrabold">Catatan</th>
                <th className="py-3 px-4 text-right w-12">
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody ref={excBodyRef} className="divide-y divide-[#EDF1FB] text-[14px] text-ink font-semibold">
              {exceptions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-sm text-ink-muted font-medium">
                    Belum ada pengecualian jadwal untuk user ini.
                  </td>
                </tr>
              ) : (
                exceptions.map((ex) => (
                  <tr
                    key={ex.id}
                    data-anim-id={ex.id}
                    className="hover:bg-paper/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-bold tabular-nums text-ink whitespace-nowrap">
                      {formatDateShort(ex.tanggal)}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-ink-soft whitespace-nowrap">
                      {getDayName(ex.tanggal)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {ex.tipe === 'masuk' ? (
                        <span className="inline-flex items-center bg-status-hadir-bg text-status-hadir-text rounded-full px-2.5 py-0.5 text-[12px] font-extrabold">
                          Masuk
                        </span>
                      ) : (
                        <span className="inline-flex items-center border border-border-strong text-ink-soft bg-[#E7EBF7]/50 rounded-full px-2.5 py-0.5 text-[12px] font-extrabold">
                          Libur
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {ex.tipe === 'masuk' && ex.nama_shift ? (
                        <span className="font-bold tabular-nums text-ink">
                          {formatShiftLabel(ex.nama_shift, ex.shift_jam_masuk, ex.shift_jam_pulang)}
                        </span>
                      ) : (
                        <span className="text-ink-muted font-medium">-</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-ink-soft">
                      {ex.catatan || '-'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        disabled={excDeleteMut.isPending}
                        onClick={() => excDeleteMut.mutate(ex.id)}
                        className="p-1.5 rounded-full hover:bg-status-alpha-bg text-ink-muted hover:text-status-alpha-text transition-colors cursor-pointer"
                        title="Hapus pengecualian"
                      >
                        <Trash2 className="w-[18px] h-[18px]" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-3 text-[13px] text-ink-muted flex items-center gap-1.5 font-medium">
          <Info className="w-[15px] h-[15px] text-ink-muted shrink-0" />
          <span>Izin atau sakit tanpa diganti tidak dicatat di sini. Gunakan Absen manual.</span>
        </div>
      </section>

      {/* 4. CARD "Riwayat absen terakhir" */}
      <section className="bg-surface rounded-2xl p-6 border border-border shadow-(--shadow-card)">
        <div className="flex flex-col gap-1 pb-4">
          <span className="text-ink-muted text-[12px] font-extrabold uppercase tracking-wider">
            LOG PRESENSI
          </span>
          <h3 className="font-display text-ink text-[20px] font-extrabold tracking-[-0.02em]">
            Riwayat absen terakhir
          </h3>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-subtle text-ink-soft text-[12px] font-extrabold uppercase tracking-wider">
                <th className="py-3 px-4 font-extrabold">Tanggal</th>
                <th className="py-3 px-4 font-extrabold">Waktu</th>
                <th className="py-3 px-4 font-extrabold">Status</th>
                <th className="py-3 px-4 font-extrabold">Sumber</th>
              </tr>
            </thead>
            <tbody ref={attBodyRef} className="divide-y divide-[#EDF1FB] text-[14px] text-ink font-semibold">
              {recentAttendances.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 px-4 text-center text-sm text-ink-muted font-medium">
                    Belum ada riwayat absensi.
                  </td>
                </tr>
              ) : (
                recentAttendances.map((a) => (
                  <tr
                    key={a.id}
                    data-anim-id={a.id}
                    className="hover:bg-paper/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-bold tabular-nums text-ink whitespace-nowrap">
                      {formatDateShort(a.tanggal)}
                    </td>
                    <td className="py-3.5 px-4 font-bold tabular-nums text-ink whitespace-nowrap">
                      {a.waktu_scan
                        ? new Date(a.waktu_scan).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '-'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={a.status} />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {a.sumber === 'scan' ? (
                        <span className="inline-flex items-center gap-1 bg-sky-tint text-status-izin-text rounded-full px-2.5 py-0.5 text-[12px] font-extrabold">
                          <QrCode className="w-[13px] h-[13px]" />
                          <span>Scan</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-surface-subtle text-ink-soft rounded-full px-2.5 py-0.5 text-[12px] font-extrabold">
                          <FileEdit className="w-[13px] h-[13px]" />
                          <span>Manual</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Reset Password Hasil */}
      {resetResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
          className="fixed inset-0 z-50 bg-[#0E1A44]/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto no-scrollbar"
        >
          <div className="w-full max-w-[520px] bg-surface rounded-[28px] p-7 md:p-8 shadow-[0_24px_48px_-24px_rgba(14,26,68,0.35)] flex flex-col gap-6 my-auto">
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <h2
                id="reset-modal-title"
                className="font-display text-ink text-[22px] md:text-[24px] font-extrabold tracking-[-0.02em] leading-tight"
              >
                Password sementara dibuat
              </h2>
              <button
                type="button"
                onClick={() => setResetResult(null)}
                aria-label="Tutup dialog"
                className="w-9 h-9 rounded-full bg-surface-subtle hover:bg-mist/30 text-ink-muted hover:text-ink flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-[18px] h-[18px]" />
              </button>
            </div>

            {/* Instruction Subtitle */}
            <p className="text-ink-soft text-[14px] leading-relaxed -mt-2">
              Berikan password ini ke <strong className="text-ink font-extrabold">{user.nama}</strong>.
              Password hanya dapat ditampilkan satu kali pada layar ini.
            </p>

            {/* Large Monospace Box for Temporary Password */}
            <div className="w-full rounded-2xl bg-surface-subtle p-4 md:p-5 flex flex-col gap-3 shadow-inner">
              <div className="flex items-center justify-between text-ink-muted">
                <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px]">
                  <KeyRound className="w-3.5 h-3.5" />
                  Kredensial Sementara
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 bg-surface rounded-xl px-4 py-3 shadow-[0_4px_0_rgba(14,26,68,0.06)]">
                <div className="flex items-center min-w-0">
                  <span className="font-mono font-bold text-[22px] sm:text-[26px] tracking-wider text-ink select-all truncate">
                    {resetResult}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(resetResult);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2200);
                  }}
                  className={`h-10 px-4 rounded-full font-extrabold text-[13px] shadow-[0_4px_0_rgba(14,26,68,0.12)] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.22)] flex items-center gap-2 shrink-0 transition-all cursor-pointer ${
                    copied
                      ? 'bg-status-hadir-bg text-status-hadir-text'
                      : 'bg-surface text-ink'
                  }`}
                >
                  {copied ? <Check className="w-[18px] h-[18px]" /> : <Copy className="w-[18px] h-[18px]" />}
                  <span>{copied ? 'Berhasil disalin' : 'Salin'}</span>
                </button>
              </div>
            </div>

            {/* Warning Box */}
            <div className="w-full rounded-2xl bg-[#FFF7D1] p-3.5 flex items-start gap-3 shadow-sm">
              <div className="w-6 h-6 rounded-full bg-saffron/20 text-status-terlambat-text flex items-center justify-center shrink-0 mt-0.5">
                <AlertTriangle className="w-[17px] h-[17px]" />
              </div>
              <div className="flex flex-col">
                <p className="text-[13px] font-extrabold text-status-terlambat-text leading-tight">
                  Setelah ditutup, password tidak bisa dilihat lagi.
                </p>
                <span className="text-[11.5px] font-medium text-[#8A5300]/80 mt-0.5">
                  Pastikan Anda telah mencatat atau mengirimkan kode kepada karyawan.
                </span>
              </div>
            </div>

            {/* Consequence Info Line */}
            <div className="flex items-start gap-2.5 px-1 text-ink-muted text-[13px] leading-snug">
              <Info className="w-[18px] h-[18px] text-sky shrink-0 mt-0.5" />
              <span>
                Semua sesi login aktif {user.nama} telah diakhiri secara otomatis, dan karyawan
                diwajibkan mengganti password baru saat login berikutnya.
              </span>
            </div>

            {/* Footer Action */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setResetResult(null)}
                className="w-full h-12 md:h-[52px] rounded-full bg-ink hover:bg-ink-soft text-white font-extrabold text-[16px] shadow-[0_4px_0_rgba(14,26,68,0.22)] hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.22)] flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <CircleCheck className="w-5 h-5 text-butter" />
                <span>Selesai</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Aktif/Nonaktif */}
      {confirmToggle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="toggle-modal-title"
          className="fixed inset-0 z-50 bg-[#0E1A44]/50 backdrop-blur-[3px] flex items-center justify-center p-4 overflow-y-auto no-scrollbar"
        >
          <div className="relative w-[92vw] sm:w-full max-w-[460px] bg-surface rounded-[28px] p-6 sm:p-7 shadow-[0_24px_48px_-12px_rgba(14,26,68,0.30)] border border-border flex flex-col gap-5 my-auto">
            {/* Header Icon + Close */}
            <div className="flex items-center justify-between">
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center ${
                  user.aktif
                    ? 'bg-status-alpha-bg shadow-[0_2px_0_rgba(163,32,22,0.15)]'
                    : 'bg-status-hadir-bg shadow-[0_2px_0_rgba(12,107,65,0.15)]'
                }`}
              >
                {user.aktif ? (
                  <AlertTriangle className="w-[26px] h-[26px] text-tomato" />
                ) : (
                  <UserCheck className="w-[26px] h-[26px] text-status-hadir-text" />
                )}
              </div>
              <button
                type="button"
                onClick={() => setConfirmToggle(false)}
                aria-label="Tutup dialog"
                className="w-9 h-9 rounded-full bg-surface-subtle flex items-center justify-center text-ink-muted hover:text-ink hover:bg-mist/30 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <h3
                id="toggle-modal-title"
                className="font-display text-ink text-[20px] sm:text-[22px] font-extrabold tracking-[-0.02em] leading-tight"
              >
                {user.aktif
                  ? `Nonaktifkan akun ${user.nama}?`
                  : `Aktifkan akun ${user.nama}?`}
              </h3>
              <p className="text-ink-soft text-[14px] sm:text-[15px] font-medium leading-relaxed">
                {user.aktif
                  ? 'Karyawan tidak dapat login setelah akun dinonaktifkan. Seluruh sesi login aktif akan diakhiri. Riwayat absensi tetap tersimpan dan akun dapat diaktifkan kembali. Akun tidak dapat dihapus secara permanen.'
                  : 'Karyawan dapat kembali login dan melakukan presensi setelah akun diaktifkan. Seluruh data absensi dan jadwal yang tersimpan akan tetap digunakan seperti sebelumnya.'}
              </p>
            </div>

            {/* Info Callout */}
            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-surface-subtle text-ink-soft text-[14px] leading-snug border border-border/60">
              <MonitorSmartphone className="w-5 h-5 text-sky shrink-0 mt-0.5" />
              <div className="flex flex-col gap-0.5">
                <span className="text-ink text-[13px] font-extrabold">
                  {user.aktif ? 'Sesi aktif terputus' : 'Akses dipulihkan'}
                </span>
                <span className="text-ink-muted text-[12px] font-medium">
                  {user.aktif
                    ? 'Seluruh sesi login aktif pada akun ini akan diakhiri secara otomatis setelah akun dinonaktifkan.'
                    : 'Akun akan kembali aktif dan karyawan dapat langsung login menggunakan kredensial yang berlaku.'}
                </span>
              </div>
            </div>

            {toggleError && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-status-alpha-bg border border-tomato/30 text-status-alpha-text text-[13px] font-semibold">
                <AlertTriangle className="w-[18px] h-[18px] shrink-0" />
                <span>{toggleError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 mt-1">
              <button
                type="button"
                onClick={() => setConfirmToggle(false)}
                className="px-5 sm:px-6 py-2.5 rounded-full bg-surface text-ink font-extrabold text-[14px] shadow-[0_4px_0_rgba(14,26,68,0.08)] border border-border-strong hover:bg-surface-subtle active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-all cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={toggleMut.isPending}
                onClick={() => toggleMut.mutate()}
                className={`px-5 sm:px-6 py-2.5 rounded-full text-white font-extrabold text-[14px] transition-all flex items-center gap-1.5 cursor-pointer active:translate-y-0.5 ${
                  user.aktif
                    ? 'bg-tomato shadow-[0_4px_0_rgba(163,32,22,0.35)] hover:brightness-105 active:shadow-[0_2px_0_rgba(163,32,22,0.35)]'
                    : 'bg-mint shadow-[0_4px_0_rgba(12,107,65,0.3)] hover:brightness-105 active:shadow-[0_2px_0_rgba(12,107,65,0.3)]'
                }`}
              >
                {toggleMut.isPending ? (
                  <Loader2 className="w-[18px] h-[18px] animate-spin" />
                ) : user.aktif ? (
                  <UserX className="w-[18px] h-[18px]" />
                ) : (
                  <UserCheck className="w-[18px] h-[18px]" />
                )}
                <span>
                  {toggleMut.isPending
                    ? 'Memproses...'
                    : user.aktif
                      ? 'Nonaktifkan'
                      : 'Aktifkan'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Pengecualian */}
      {excOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exc-modal-title"
          className="fixed inset-0 z-50 bg-[#0E1A44]/55 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto no-scrollbar"
        >
          <div className="w-full max-w-[520px] bg-surface rounded-[28px] border border-border p-7 sm:p-8 shadow-[0_24px_48px_-24px_rgba(14,26,68,0.35)] flex flex-col relative my-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 mb-2">
              <h3
                id="exc-modal-title"
                className="font-display text-[22px] font-extrabold text-ink tracking-tight"
              >
                Tambah pengecualian
              </h3>
              <button
                type="button"
                onClick={() => setExcOpen(false)}
                aria-label="Tutup dialog"
                className="w-9 h-9 -mr-2 -mt-2 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-ink-muted font-medium mb-6">
              Atur hari yang berbeda dari jadwal rutin {user.nama}.
            </p>

            {modalError && (
              <div className="mb-4 p-3 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
                {modalError}
              </div>
            )}

            <form
              className="flex flex-col gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (excCreateMut.isPending) return;
                excCreateMut.mutate({
                  tanggal: excForm.tanggal,
                  tipe: excForm.tipe,
                  shift_id:
                    excForm.tipe === 'masuk' && excForm.shift_id
                      ? Number(excForm.shift_id)
                      : null,
                  catatan: excForm.catatan || null,
                });
              }}
            >
              {/* 1. Tanggal */}
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="exception-date"
                  className="text-sm font-extrabold text-ink flex items-center gap-1"
                >
                  Tanggal <span className="text-tomato">*</span>
                </label>
                <input
                  id="exception-date"
                  type="date"
                  required
                  value={excForm.tanggal}
                  onChange={(e) => setExcForm((f) => ({ ...f, tanggal: e.target.value }))}
                  className="tabular-nums w-full h-[52px] rounded-2xl border-2 border-border bg-white px-4 text-[15px] font-medium text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-sky/40 transition-all"
                />
              </div>

              {/* 2. Tipe Pengecualian (Segmented Control) */}
              <div className="flex flex-col gap-2">
                <label className="text-sm font-extrabold text-ink flex items-center gap-1">
                  Tipe <span className="text-tomato">*</span>
                </label>
                <div className="p-1.5 rounded-2xl bg-[#F0F5FF] border border-border flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExcForm((f) => ({ ...f, tipe: 'libur' }))}
                    className={`flex-1 py-2.5 px-5 rounded-full text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      excForm.tipe === 'libur'
                        ? 'bg-ink text-white font-extrabold shadow-sm'
                        : 'text-ink-muted hover:text-ink hover:bg-white/60 font-bold'
                    }`}
                  >
                    {excForm.tipe === 'libur' && (
                      <span className="w-2 h-2 rounded-full bg-tomato" />
                    )}
                    <span>Libur</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExcForm((f) => ({ ...f, tipe: 'masuk' }))}
                    className={`flex-1 py-2.5 px-5 rounded-full text-sm transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      excForm.tipe === 'masuk'
                        ? 'bg-ink text-white font-extrabold shadow-sm'
                        : 'text-ink-muted hover:text-ink hover:bg-white/60 font-bold'
                    }`}
                  >
                    {excForm.tipe === 'masuk' && (
                      <span className="w-2 h-2 rounded-full bg-mint" />
                    )}
                    <span>Masuk</span>
                  </button>
                </div>
                <p className="text-[12px] text-ink-muted font-medium leading-relaxed mt-0.5">
                  <span className="font-bold text-ink-soft">Masuk</span> = hari yang biasanya libur,
                  tetapi dia masuk.{' '}
                  <span className="font-bold text-ink-soft">Libur</span> = hari yang biasanya masuk,
                  tetapi dia libur.
                </p>
              </div>

              {/* 3. Shift (Opsional) */}
              {excForm.tipe === 'masuk' && (
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="exception-shift-select"
                    className="text-sm font-extrabold text-ink"
                  >
                    Shift (Opsional)
                  </label>
                  <div className="relative flex items-center">
                    <select
                      id="exception-shift-select"
                      value={excForm.shift_id}
                      onChange={(e) => setExcForm((f) => ({ ...f, shift_id: e.target.value }))}
                      className="tabular-nums w-full h-[52px] rounded-2xl border-2 border-border bg-white px-4 pr-10 text-[15px] font-medium text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-sky/40 transition-all appearance-none cursor-pointer"
                    >
                      <option value="">
                        {user.nama_shift
                          ? `${formatShiftLabel(
                              user.nama_shift,
                              user.jam_masuk,
                              user.jam_pulang
                            )} — Shift default`
                          : 'Default Shift'}
                      </option>
                      {shifts.map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {formatShiftLabel(s.nama, s.jam_masuk, s.jam_pulang)}
                          {String(s.id) === String(user.shift_default_id)
                            ? ' — Shift default'
                            : ''}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-5 h-5 text-ink-muted absolute right-4 pointer-events-none" />
                  </div>
                </div>
              )}

              {/* 4. Catatan */}
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="exception-notes"
                  className="text-sm font-extrabold text-ink flex items-center gap-1"
                >
                  Catatan
                </label>
                <textarea
                  id="exception-notes"
                  rows={2}
                  value={excForm.catatan}
                  onChange={(e) => setExcForm((f) => ({ ...f, catatan: e.target.value }))}
                  placeholder="Tulis alasan pengecualian..."
                  className="w-full rounded-2xl border-2 border-border bg-white p-3.5 min-h-[88px] text-[15px] font-medium text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none focus:ring-2 focus:ring-sky/40 transition-all resize-none"
                />
              </div>

              {/* Warning Callout Box */}
              <div className="bg-[#FBF3E6] border border-border rounded-xl p-3 flex items-start gap-2.5">
                <Info className="w-[18px] h-[18px] text-saffron shrink-0 mt-0.5" />
                <span className="text-[13px] font-medium text-status-terlambat-text leading-tight">
                  Tanggal yang sudah punya absen tidak bisa diberi pengecualian.
                </span>
              </div>

              {/* Modal Footer Actions */}
              <div className="flex items-center justify-end gap-3 mt-2 pt-4 border-t border-[#EDF1FB]">
                <button
                  type="button"
                  onClick={() => setExcOpen(false)}
                  className="h-[44px] px-6 rounded-full bg-white border border-border-strong text-ink font-extrabold text-[15px] shadow-[0_4px_0_rgba(14,26,68,0.08)] hover:bg-surface-subtle active:translate-y-[2px] active:shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={excCreateMut.isPending}
                  className="h-[44px] px-7 rounded-full bg-ink text-white font-extrabold text-[15px] shadow-[0_4px_0_rgba(14,26,68,0.22)] hover:bg-ink-soft active:translate-y-[2px] active:shadow-[0_2px_0_rgba(14,26,68,0.22)] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {excCreateMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tukar Jadwal */}
      {swapOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="swap-modal-title"
          className="fixed inset-0 z-[60] bg-[#0E1A44]/55 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto no-scrollbar"
        >
          <div className="w-full max-w-[540px] bg-surface rounded-[28px] border border-border p-7 sm:p-8 shadow-[0_24px_48px_-24px_rgba(14,26,68,0.35)] flex flex-col relative my-auto">
            <div className="flex items-start justify-between gap-4 mb-2">
              <h3
                id="swap-modal-title"
                className="font-display text-[22px] font-extrabold text-ink tracking-tight"
              >
                Tukar jadwal
              </h3>
              <button
                type="button"
                onClick={() => setSwapOpen(false)}
                aria-label="Tutup dialog"
                className="w-9 h-9 -mr-2 -mt-2 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-ink-muted font-medium mb-6">
              Libur di satu tanggal, masuk di tanggal pengganti.
            </p>

            {modalError && (
              <div className="mb-4 p-3 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
                {modalError}
              </div>
            )}

            <form
              className="flex flex-col gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (swapMut.isPending) return;
                swapMut.mutate({
                  tanggal_libur: swapForm.tanggal_libur,
                  tanggal_masuk: swapForm.tanggal_masuk,
                  shift_id: swapForm.shift_id ? Number(swapForm.shift_id) : null,
                  catatan: swapForm.catatan || null,
                });
              }}
            >
              {/* Side-by-side Date Row */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-start justify-between gap-3">
                <div className="flex flex-col gap-2 flex-1 min-w-0">
                  <label
                    htmlFor="leave-date"
                    className="text-[13px] font-extrabold text-ink flex items-center gap-1 whitespace-nowrap"
                  >
                    Tanggal libur <span className="text-tomato">*</span>
                  </label>
                  <input
                    id="leave-date"
                    type="date"
                    required
                    value={swapForm.tanggal_libur}
                    onChange={(e) =>
                      setSwapForm((f) => ({ ...f, tanggal_libur: e.target.value }))
                    }
                    className="tabular-nums w-full h-[52px] rounded-2xl border-2 border-border bg-white px-3.5 text-[14px] font-bold text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-sky/40 transition-all"
                  />
                  {swapForm.tanggal_libur && (
                    <div className="flex items-center gap-1.5 text-[12px] text-ink-muted font-bold">
                      <span className="px-2.5 py-0.5 rounded-md bg-surface-subtle border border-border text-ink-soft">
                        {getDayName(swapForm.tanggal_libur)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="hidden sm:flex items-center justify-center pt-8 shrink-0">
                  <div className="w-9 h-9 rounded-full bg-[#E4EFFF] border border-[#C3CEE8] flex items-center justify-center text-[#1C4E9E] shrink-0 shadow-sm">
                    <ArrowLeftRight className="w-[18px] h-[18px]" />
                  </div>
                </div>

                <div className="flex flex-col gap-2 flex-1 min-w-0">
                  <label
                    htmlFor="work-date"
                    className="text-[13px] font-extrabold text-ink flex items-center gap-1 whitespace-nowrap"
                  >
                    Tanggal ganti masuk <span className="text-tomato">*</span>
                  </label>
                  <input
                    id="work-date"
                    type="date"
                    required
                    value={swapForm.tanggal_masuk}
                    onChange={(e) =>
                      setSwapForm((f) => ({ ...f, tanggal_masuk: e.target.value }))
                    }
                    className="tabular-nums w-full h-[52px] rounded-2xl border-2 border-border bg-white px-3.5 text-[14px] font-bold text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-sky/40 transition-all"
                  />
                  {swapForm.tanggal_masuk && (
                    <div className="flex items-center gap-1.5 text-[12px] text-ink-muted font-bold">
                      <span className="px-2.5 py-0.5 rounded-md bg-surface-subtle border border-border text-ink-soft">
                        {getDayName(swapForm.tanggal_masuk)}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Shift di hari ganti (Opsional) */}
              <div className="flex flex-col gap-2">
                <label htmlFor="swap-shift-select" className="text-sm font-extrabold text-ink">
                  Shift di hari ganti (Opsional)
                </label>
                <div className="relative flex items-center">
                  <select
                    id="swap-shift-select"
                    value={swapForm.shift_id}
                    onChange={(e) => setSwapForm((f) => ({ ...f, shift_id: e.target.value }))}
                    className="tabular-nums w-full h-[52px] rounded-2xl border-2 border-border bg-white px-4 pr-10 text-[15px] font-medium text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-sky/40 transition-all appearance-none cursor-pointer"
                  >
                    <option value="">
                      {user.nama_shift
                        ? `${formatShiftLabel(
                            user.nama_shift,
                            user.jam_masuk,
                            user.jam_pulang
                          )} — Shift default`
                        : 'Default Shift'}
                    </option>
                    {shifts.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {formatShiftLabel(s.nama, s.jam_masuk, s.jam_pulang)}
                        {String(s.id) === String(user.shift_default_id)
                          ? ' — Shift default'
                          : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-5 h-5 text-ink-muted absolute right-4 pointer-events-none" />
                </div>
              </div>

              {/* Catatan */}
              <div className="flex flex-col gap-2">
                <label htmlFor="swap-notes" className="text-sm font-extrabold text-ink">
                  Catatan
                </label>
                <input
                  id="swap-notes"
                  type="text"
                  value={swapForm.catatan}
                  onChange={(e) => setSwapForm((f) => ({ ...f, catatan: e.target.value }))}
                  placeholder="Tulis alasan atau catatan tukar jadwal..."
                  className="w-full h-[52px] rounded-2xl border-2 border-border bg-white px-4 text-[15px] font-medium text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none focus:ring-2 focus:ring-sky/40 transition-all"
                />
                <p className="text-[12px] text-ink-muted font-medium">
                  Bisa diedit bila ada keterangan tambahan.
                </p>
              </div>

              {/* Info Callout */}
              <div className="bg-[#E4EFFF] border border-[#C3CEE8] rounded-2xl p-4 flex items-start gap-3">
                <Info className="w-[18px] h-[18px] text-[#1C4E9E] shrink-0 mt-0.5" />
                <div className="flex flex-col gap-1 text-[13px] font-medium text-[#1C4E9E] leading-relaxed">
                  <p className="font-semibold">
                    {swapForm.tanggal_libur && swapForm.tanggal_masuk
                      ? `Sistem membuat dua pengecualian sekaligus: Libur di ${formatDateDayMonth(
                          swapForm.tanggal_libur
                        )} dan Masuk di ${formatDateDayMonth(swapForm.tanggal_masuk)}.`
                      : 'Sistem membuat dua pengecualian sekaligus: Libur di tanggal libur dan Masuk di tanggal ganti.'}
                  </p>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-3 mt-2 pt-4 border-t border-[#EDF1FB]">
                <button
                  type="button"
                  onClick={() => setSwapOpen(false)}
                  className="h-[44px] px-6 rounded-full bg-white border border-border-strong text-ink font-extrabold text-[15px] shadow-[0_4px_0_rgba(14,26,68,0.08)] hover:bg-surface-subtle active:translate-y-[2px] active:shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={swapMut.isPending}
                  className="h-[44px] px-7 rounded-full bg-ink text-white font-extrabold text-[15px] shadow-[0_4px_0_rgba(14,26,68,0.22)] hover:bg-ink-soft active:translate-y-[2px] active:shadow-[0_2px_0_rgba(14,26,68,0.22)] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {swapMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
