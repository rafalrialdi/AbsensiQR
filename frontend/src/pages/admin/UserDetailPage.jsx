import React, { useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  Edit3,
  KeyRound,
  Power,
  CalendarPlus,
  ArrowLeftRight,
  Trash2,
  Loader2,
  X,
  Copy,
  Check,
} from 'lucide-react';
import { api } from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';
import { TableSkeleton } from '../../components/SkeletonLoader';
import { useRowAnimation } from '../../hooks/useRowAnimation';

const DAY_NAMES = {
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
  7: 'Minggu',
};

export default function UserDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});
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
  const [toastMsg, setToastMsg] = useState('');
  const [modalError, setModalError] = useState('');

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const { data: userRes, isLoading } = useQuery({
    queryKey: ['admin', 'users', id],
    queryFn: () => api(`/admin/users/${id}`),
  });

  const { data: shiftsRes } = useQuery({
    queryKey: ['admin', 'shifts'],
    queryFn: () => api('/admin/shifts'),
  });

  const { data: locRes } = useQuery({
    queryKey: ['admin', 'locations'],
    queryFn: () => api('/admin/locations'),
  });

  const user = userRes?.data?.user || userRes?.data || null;
  const recentAttendances = user?.recent_attendances || userRes?.data?.recent_attendances || [];
  const exceptions = user?.schedule_exceptions || userRes?.data?.schedule_exceptions || [];
  const shifts = (shiftsRes?.data?.shifts || []).filter((s) => s.aktif);
  const locations = locRes?.data?.locations || [];

  const excListRef = useRef(null);
  const attBodyRef = useRef(null);

  useRowAnimation(excListRef, {
    selector: '[data-anim-id]',
    direction: 'left',
    deps: [exceptions],
    resetKey: id,
    enabled: !isLoading,
  });

  useRowAnimation(attBodyRef, {
    selector: 'tr[data-anim-id]',
    direction: 'right',
    deps: [recentAttendances],
    resetKey: id,
    enabled: !isLoading,
  });

  const updateMut = useMutation({
    mutationFn: (payload) => api(`/admin/users/${id}`, { method: 'PUT', body: payload }),
    meta: { invalidates: [['admin', 'users', id], ['admin', 'users']] },
    onSuccess: () => {
      setEditOpen(false);
      showToast('Data user berhasil diperbarui');
    },
    onError: (err) => setModalError(err?.message || 'Gagal memperbarui user'),
  });

  const resetMut = useMutation({
    mutationFn: () => api(`/admin/users/${id}/reset-password`, { method: 'POST' }),
    meta: { invalidates: [['admin', 'users', id]] },
    onSuccess: (res) => {
      setResetResult(res?.data?.password_baru || res?.data?.temporary_password || 'Berhasil direset');
    },
  });

  const toggleMut = useMutation({
    mutationFn: () => api(`/admin/users/${id}/toggle-aktif`, { method: 'PUT' }),
    meta: { invalidates: [['admin', 'users', id], ['admin', 'users'], ['admin', 'dashboard']] },
    onSuccess: () => {
      setConfirmToggle(false);
      showToast('Status akun berhasil diubah');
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

  const openEditModal = useCallback(() => {
    if (!user) return;
    let parsedDays = [1, 2, 3, 4, 5];
    if (Array.isArray(user.hari_kerja)) {
      parsedDays = user.hari_kerja;
    } else if (typeof user.hari_kerja === 'string') {
      try {
        parsedDays = JSON.parse(user.hari_kerja);
      } catch {
        parsedDays = [1, 2, 3, 4, 5];
      }
    }
    setEditForm({
      nama: user.nama || '',
      nip_email: user.nip_email || '',
      role: user.role || 'user',
      shift_default_id: user.shift_default_id ? String(user.shift_default_id) : '',
      hari_kerja: parsedDays,
      tanggal_mulai: user.tanggal_mulai ? String(user.tanggal_mulai).slice(0, 10) : '',
      tanggal_berhenti: user.tanggal_berhenti ? String(user.tanggal_berhenti).slice(0, 10) : '',
      nik: user.nik || '',
      jabatan: user.jabatan || '',
      departemen: user.departemen || '',
      penempatan: user.penempatan || '',
      atasan_langsung: user.atasan_langsung || '',
    });
    setModalError('');
    setEditOpen(true);
  }, [user]);

  if (isLoading) return <TableSkeleton rows={8} />;

  if (!user) {
    return (
      <div className="bg-surface rounded-3xl p-8 text-center">
        <p className="text-ink-muted mb-4">User tidak ditemukan.</p>
        <button
          type="button"
          onClick={() => navigate('/admin/users')}
          className="px-5 py-2.5 rounded-full bg-ink text-white text-sm font-bold cursor-pointer"
        >
          Kembali ke Daftar User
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

  return (
    <div className="flex flex-col gap-6">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn)">
          {toastMsg}
        </div>
      )}

      {/* Back & Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/admin/users')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface border border-border text-sm font-bold text-ink hover:bg-surface-subtle cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Daftar User</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openEditModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn) hover:bg-ink-soft cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            <span>Edit Profil</span>
          </button>
          <button
            type="button"
            disabled={resetMut.isPending}
            onClick={() => resetMut.mutate()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-butter text-ink text-sm font-extrabold shadow-(--shadow-btn-subtle) cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>Reset Password</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmToggle(true)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-extrabold cursor-pointer ${
              user.aktif
                ? 'bg-status-alpha-bg text-status-alpha-text'
                : 'bg-status-hadir-bg text-status-hadir-text'
            }`}
          >
            <Power className="w-4 h-4" />
            <span>{user.aktif ? 'Nonaktifkan' : 'Aktifkan'}</span>
          </button>
        </div>
      </div>

      {/* Profile Header Card */}
      <div className="bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          {user.foto_profil_url ? (
            <img
              src={user.foto_profil_url}
              alt={user.nama}
              className="w-18 h-18 rounded-full object-cover border-2 border-border"
            />
          ) : (
            <div className="w-18 h-18 rounded-full bg-sky-tint flex items-center justify-center font-display font-extrabold text-xl text-sky">
              {initials}
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-extrabold text-2xl text-ink">{user.nama}</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-butter text-ink text-xs font-extrabold uppercase">
                {user.role}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold uppercase ${
                  user.aktif
                    ? 'bg-status-hadir-bg text-status-hadir-text'
                    : 'bg-status-alpha-bg text-status-alpha-text'
                }`}
              >
                {user.aktif ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>
            <p className="text-sm font-semibold text-ink-muted mt-0.5">{user.nip_email}</p>
            <p className="text-xs text-ink-soft mt-1">
              {user.jabatan || '-'} &bull; {user.departemen || '-'} &bull; {user.penempatan || '-'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 bg-surface-subtle p-4 rounded-2xl text-sm">
          <div>
            <div className="text-xs text-ink-muted">Shift Default</div>
            <div className="font-bold text-ink">{user.shift?.nama || '-'}</div>
          </div>
          <div>
            <div className="text-xs text-ink-muted">NIK</div>
            <div className="font-mono font-bold text-ink">{user.nik || '-'}</div>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <div className="text-xs text-ink-muted">Hari Kerja</div>
            <div className="font-bold text-ink text-xs mt-0.5">
              {hariKerjaArr.length > 0
                ? hariKerjaArr.map((d) => DAY_NAMES[d]?.slice(0, 3)).join(', ')
                : '-'}
            </div>
          </div>
        </div>
      </div>

      {/* Two columns: Pengecualian Jadwal & Riwayat Absen */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Pengecualian Jadwal */}
        <div className="xl:col-span-5 bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-extrabold text-lg text-ink">
              Pengecualian Jadwal
            </h3>
            <div className="flex items-center gap-2">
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
                className="px-3 py-1.5 rounded-full bg-surface-subtle text-ink text-xs font-bold hover:bg-border inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Tukar Jadwal</span>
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
                className="px-3 py-1.5 rounded-full bg-ink text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </div>
          </div>

          {exceptions.length === 0 ? (
            <div className="p-6 rounded-2xl bg-surface-subtle text-center text-xs text-ink-muted">
              Belum ada pengecualian jadwal untuk user ini.
            </div>
          ) : (
            <div ref={excListRef} className="flex flex-col gap-2.5 overflow-hidden">
              {exceptions.map((ex) => (
                <div
                  key={ex.id}
                  data-anim-id={ex.id}
                  className="p-3.5 rounded-2xl bg-surface-subtle flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-ink">
                        {String(ex.tanggal).slice(0, 10)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold uppercase ${
                          ex.tipe === 'masuk'
                            ? 'bg-status-hadir-bg text-status-hadir-text'
                            : 'bg-status-libur-bg text-status-libur-text'
                        }`}
                      >
                        {ex.tipe}
                      </span>
                    </div>
                    {ex.catatan && (
                      <p className="text-xs text-ink-muted mt-0.5">{ex.catatan}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={excDeleteMut.isPending}
                    onClick={() => excDeleteMut.mutate(ex.id)}
                    className="p-2 rounded-full text-status-alpha-text hover:bg-status-alpha-bg cursor-pointer"
                    title="Hapus pengecualian"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 10 Riwayat Absen Terakhir */}
        <div className="xl:col-span-7 bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-4 overflow-hidden">
          <h3 className="font-display font-extrabold text-lg text-ink">
            10 Riwayat Absensi Terakhir
          </h3>
          <div className="overflow-x-auto -mx-6 px-6">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle text-ink-muted text-xs font-extrabold uppercase">
                  <th className="py-2.5 px-3 rounded-l-xl">Tanggal</th>
                  <th className="py-2.5 px-3">Shift</th>
                  <th className="py-2.5 px-3">Waktu</th>
                  <th className="py-2.5 px-3 rounded-r-xl">Status</th>
                </tr>
              </thead>
              <tbody ref={attBodyRef}>
                {recentAttendances.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm text-ink-muted">
                      Belum ada riwayat absensi.
                    </td>
                  </tr>
                ) : (
                  recentAttendances.map((a) => (
                    <tr key={a.id} data-anim-id={a.id} className="border-b border-border/50 last:border-0">
                      <td className="py-3 px-3 font-mono text-sm font-semibold">
                        {String(a.tanggal).slice(0, 10)}
                      </td>
                      <td className="py-3 px-3 text-sm text-ink-soft">
                        {a.nama_shift || a.shift_nama || '-'}
                      </td>
                      <td className="py-3 px-3 font-mono text-sm">
                        {a.waktu_scan
                          ? new Date(a.waktu_scan).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '-'}
                      </td>
                      <td className="py-3 px-3">
                        <StatusBadge status={a.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Edit User */}
      {editOpen && (
        <div className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface rounded-3xl max-w-2xl w-full p-6 shadow-(--shadow-card-physical) my-8">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-extrabold text-xl text-ink">Edit Data User</h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1.5 rounded-full hover:bg-surface-subtle cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {modalError && (
              <div className="mb-3 p-3 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
                {modalError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Nama</label>
                <input
                  value={editForm.nama}
                  onChange={(e) => setEditForm((f) => ({ ...f, nama: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">NIP / Email</label>
                <input
                  value={editForm.nip_email}
                  onChange={(e) => setEditForm((f) => ({ ...f, nip_email: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Jabatan</label>
                <input
                  value={editForm.jabatan}
                  onChange={(e) => setEditForm((f) => ({ ...f, jabatan: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Departemen</label>
                <input
                  value={editForm.departemen}
                  onChange={(e) => setEditForm((f) => ({ ...f, departemen: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Penempatan</label>
                <select
                  value={editForm.penempatan}
                  onChange={(e) => setEditForm((f) => ({ ...f, penempatan: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-semibold"
                >
                  <option value="">Pilih Lokasi</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.nama}>
                      {loc.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Shift Default</label>
                <select
                  value={editForm.shift_default_id}
                  onChange={(e) => setEditForm((f) => ({ ...f, shift_default_id: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-semibold"
                >
                  <option value="">Pilih Shift</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 rounded-full border-2 border-border text-sm font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={updateMut.isPending}
                  onClick={() =>
                    updateMut.mutate({
                      ...editForm,
                      shift_default_id: editForm.shift_default_id
                        ? Number(editForm.shift_default_id)
                        : null,
                      tanggal_berhenti: editForm.tanggal_berhenti || null,
                    })
                  }
                  className="px-5 py-2 rounded-full bg-ink text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  {updateMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Reset Password Hasil */}
      {resetResult && (
        <div className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl max-w-sm w-full p-6 shadow-(--shadow-card-physical) text-center">
            <h3 className="font-display font-extrabold text-xl text-ink mb-2">
              Password Sementara
            </h3>
            <p className="text-xs text-ink-soft mb-4">
              Berikan password ini kepada karyawan. Mereka akan diminta mengganti password saat
              login berikutnya.
            </p>
            <div className="p-4 rounded-2xl bg-butter/40 border-2 border-ink/15 font-mono text-lg font-extrabold text-ink flex items-center justify-between gap-2 mb-5">
              <span>{resetResult}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(resetResult);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="p-2 rounded-xl bg-surface hover:bg-surface-subtle cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-mint" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setResetResult(null)}
              className="w-full py-2.5 rounded-full bg-ink text-white text-sm font-extrabold cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Aktif/Nonaktif */}
      {confirmToggle && (
        <div className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl max-w-sm w-full p-6 shadow-(--shadow-card-physical)">
            <h3 className="font-display font-extrabold text-xl text-ink mb-2">
              {user.aktif ? 'Nonaktifkan Akun?' : 'Aktifkan Akun?'}
            </h3>
            <p className="text-sm text-ink-soft mb-5">
              {user.aktif
                ? `Akun ${user.nama} tidak akan bisa login atau melakukan absensi.`
                : `Akun ${user.nama} akan diaktifkan kembali.`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmToggle(false)}
                className="px-4 py-2 rounded-full border-2 border-border text-sm font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={toggleMut.isPending}
                onClick={() => toggleMut.mutate()}
                className="px-5 py-2 rounded-full bg-ink text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                {toggleMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Ya, Lanjutkan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Pengecualian */}
      {excOpen && (
        <div className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl max-w-md w-full p-6 shadow-(--shadow-card-physical)">
            <h3 className="font-display font-extrabold text-xl text-ink mb-4">
              Tambah Pengecualian Jadwal
            </h3>
            {modalError && (
              <div className="mb-3 p-3 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
                {modalError}
              </div>
            )}
            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Tanggal</label>
                <input
                  type="date"
                  value={excForm.tanggal}
                  onChange={(e) => setExcForm((f) => ({ ...f, tanggal: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Tipe</label>
                <select
                  value={excForm.tipe}
                  onChange={(e) => setExcForm((f) => ({ ...f, tipe: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-bold"
                >
                  <option value="libur">Libur Khusus</option>
                  <option value="masuk">Masuk Khusus</option>
                </select>
              </div>
              {excForm.tipe === 'masuk' && (
                <div>
                  <label className="block text-xs font-extrabold uppercase mb-1">Shift</label>
                  <select
                    value={excForm.shift_id}
                    onChange={(e) => setExcForm((f) => ({ ...f, shift_id: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-bold"
                  >
                    <option value="">Default Shift</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nama}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Catatan</label>
                <input
                  value={excForm.catatan}
                  onChange={(e) => setExcForm((f) => ({ ...f, catatan: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setExcOpen(false)}
                  className="px-4 py-2 rounded-full border-2 border-border text-sm font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={excCreateMut.isPending}
                  onClick={() =>
                    excCreateMut.mutate({
                      tanggal: excForm.tanggal,
                      tipe: excForm.tipe,
                      shift_id: excForm.shift_id ? Number(excForm.shift_id) : null,
                      catatan: excForm.catatan || null,
                    })
                  }
                  className="px-5 py-2 rounded-full bg-ink text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  {excCreateMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tukar Jadwal */}
      {swapOpen && (
        <div className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl max-w-md w-full p-6 shadow-(--shadow-card-physical)">
            <h3 className="font-display font-extrabold text-xl text-ink mb-4">Tukar Jadwal</h3>
            {modalError && (
              <div className="mb-3 p-3 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
                {modalError}
              </div>
            )}
            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">
                  Tanggal Diliburkan
                </label>
                <input
                  type="date"
                  value={swapForm.tanggal_libur}
                  onChange={(e) => setSwapForm((f) => ({ ...f, tanggal_libur: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">
                  Tanggal Pengganti Masuk
                </label>
                <input
                  type="date"
                  value={swapForm.tanggal_masuk}
                  onChange={(e) => setSwapForm((f) => ({ ...f, tanggal_masuk: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Catatan</label>
                <input
                  value={swapForm.catatan}
                  onChange={(e) => setSwapForm((f) => ({ ...f, catatan: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setSwapOpen(false)}
                  className="px-4 py-2 rounded-full border-2 border-border text-sm font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={swapMut.isPending}
                  onClick={() =>
                    swapMut.mutate({
                      tanggal_libur: swapForm.tanggal_libur,
                      tanggal_masuk: swapForm.tanggal_masuk,
                      shift_id: swapForm.shift_id ? Number(swapForm.shift_id) : null,
                      catatan: swapForm.catatan || null,
                    })
                  }
                  className="px-5 py-2 rounded-full bg-ink text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  {swapMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Tukar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
