import React, { useState, useCallback, useRef } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Plus, Edit3, Power, Clock, X, Loader2 } from 'lucide-react';
import { api } from '../../lib/api';
import { TableSkeleton } from '../../components/SkeletonLoader';
import { useRowAnimation } from '../../hooks/useRowAnimation';

export default function ShiftsPage() {
  const [modal, setModal] = useState({ open: false, editId: null });
  const [form, setForm] = useState({
    nama: '',
    jam_masuk: '08:00',
    jam_pulang: '17:00',
    toleransi_menit: 10,
  });
  const [confirmToggle, setConfirmToggle] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const shiftsGridRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const { data: shiftsRes, isLoading } = useQuery({
    queryKey: ['admin', 'shifts'],
    queryFn: () => api('/admin/shifts'),
  });

  const saveMut = useMutation({
    mutationFn: (payload) =>
      modal.editId
        ? api(`/admin/shifts/${modal.editId}`, { method: 'PUT', body: payload })
        : api('/admin/shifts', { method: 'POST', body: payload }),
    meta: { invalidates: [['admin', 'shifts'], ['admin', 'dashboard']] },
    onSuccess: () => {
      setModal({ open: false, editId: null });
      showToast(modal.editId ? 'Shift berhasil diperbarui' : 'Shift baru berhasil ditambahkan');
    },
    onError: (err) => setErrorMsg(err?.message || 'Gagal menyimpan shift'),
  });

  const toggleMut = useMutation({
    mutationFn: (id) => api(`/admin/shifts/${id}/toggle`, { method: 'PUT' }),
    meta: { invalidates: [['admin', 'shifts']] },
    onSuccess: () => {
      setConfirmToggle(null);
      showToast('Status shift berhasil diubah');
    },
  });

  const openCreate = useCallback(() => {
    setErrorMsg('');
    setForm({ nama: '', jam_masuk: '08:00', jam_pulang: '17:00', toleransi_menit: 10 });
    setModal({ open: true, editId: null });
  }, []);

  const openEdit = useCallback((sh) => {
    setErrorMsg('');
    setForm({
      nama: sh.nama,
      jam_masuk: sh.jam_masuk?.slice(0, 5) || '08:00',
      jam_pulang: sh.jam_pulang?.slice(0, 5) || '17:00',
      toleransi_menit: Number(sh.toleransi_menit ?? 10),
    });
    setModal({ open: true, editId: sh.id });
  }, []);

  const shifts = shiftsRes?.data?.shifts || [];

  useRowAnimation(shiftsGridRef, {
    selector: '[data-anim-id]',
    direction: 'top',
    deps: [shifts],
    resetKey: 'shifts',
    enabled: !isLoading,
  });

  if (isLoading) return <TableSkeleton rows={4} />;

  return (
    <div className="flex flex-col gap-6">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn)">
          {toastMsg}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display font-extrabold text-xl text-ink">Daftar Shift Kerja</h2>
          <p className="text-xs text-ink-muted">
            Atur jam masuk, jam pulang, dan toleransi keterlambatan.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Shift</span>
        </button>
      </div>

      <div ref={shiftsGridRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 overflow-hidden">
        {shifts.map((sh) => (
          <div
            key={sh.id}
            data-anim-id={sh.id}
            className={`bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col justify-between gap-4 border-2 ${
              sh.aktif ? 'border-transparent' : 'border-border opacity-75'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="inline-flex items-center gap-2">
                  <div className="w-9 h-9 rounded-full bg-sky-tint text-sky flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </div>
                  <h3 className="font-display font-extrabold text-lg text-ink">{sh.nama}</h3>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold uppercase ${
                    sh.aktif
                      ? 'bg-status-hadir-bg text-status-hadir-text'
                      : 'bg-status-alpha-bg text-status-alpha-text'
                  }`}
                >
                  {sh.aktif ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-surface-subtle p-3.5 rounded-2xl text-sm">
                <div>
                  <div className="text-xs text-ink-muted">Jam Masuk</div>
                  <div className="font-mono font-extrabold text-ink">
                    {sh.jam_masuk?.slice(0, 5)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-ink-muted">Jam Pulang</div>
                  <div className="font-mono font-extrabold text-ink">
                    {sh.jam_pulang?.slice(0, 5)}
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-xs text-ink-muted">Toleransi Terlambat</div>
                  <div className="font-mono font-bold text-ink">
                    {sh.toleransi_menit} menit
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
              <button
                type="button"
                onClick={() => openEdit(sh)}
                className="px-3.5 py-1.5 rounded-full bg-surface-subtle text-ink text-xs font-bold hover:bg-border inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmToggle(sh)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  sh.aktif
                    ? 'bg-status-alpha-bg text-status-alpha-text'
                    : 'bg-status-hadir-bg text-status-hadir-text'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{sh.aktif ? 'Nonaktifkan' : 'Aktifkan'}</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal Add/Edit */}
      {modal.open && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto no-scrollbar"
        >
          <div className="bg-surface rounded-3xl max-w-md w-full p-6 shadow-(--shadow-card-physical)">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-extrabold text-xl text-ink">
                {modal.editId ? 'Edit Shift' : 'Tambah Shift'}
              </h3>
              <button
                type="button"
                onClick={() => setModal({ open: false, editId: null })}
                className="p-1.5 rounded-full hover:bg-surface-subtle cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {errorMsg && (
              <div className="mb-3 p-3 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
                {errorMsg}
              </div>
            )}
            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Nama Shift</label>
                <input
                  value={form.nama}
                  onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
                  placeholder="contoh: Shift Pagi"
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold uppercase mb-1">
                    Jam Masuk
                  </label>
                  <input
                    type="time"
                    value={form.jam_masuk}
                    onChange={(e) => setForm((f) => ({ ...f, jam_masuk: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase mb-1">
                    Jam Pulang
                  </label>
                  <input
                    type="time"
                    value={form.jam_pulang}
                    onChange={(e) => setForm((f) => ({ ...f, jam_pulang: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border font-mono text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">
                  Toleransi Terlambat (Menit)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={form.toleransi_menit}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, toleransi_menit: Number(e.target.value) }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border font-mono text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setModal({ open: false, editId: null })}
                  className="px-4 py-2 rounded-full border-2 border-border text-sm font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={saveMut.isPending}
                  onClick={() => saveMut.mutate(form)}
                  className="px-5 py-2 rounded-full bg-ink text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  {saveMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Toggle */}
      {confirmToggle && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto no-scrollbar"
        >
          <div className="bg-surface rounded-3xl max-w-sm w-full p-6 shadow-(--shadow-card-physical)">
            <h3 className="font-display font-extrabold text-xl text-ink mb-2">
              {confirmToggle.aktif ? 'Nonaktifkan Shift?' : 'Aktifkan Shift?'}
            </h3>
            <p className="text-sm text-ink-soft mb-5">
              Shift <strong>{confirmToggle.nama}</strong> akan{' '}
              {confirmToggle.aktif ? 'dinonaktifkan' : 'diaktifkan kembali'}.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmToggle(null)}
                className="px-4 py-2 rounded-full border-2 border-border text-sm font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={toggleMut.isPending}
                onClick={() => toggleMut.mutate(confirmToggle.id)}
                className="px-5 py-2 rounded-full bg-ink text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                {toggleMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Ya, Ubah</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
