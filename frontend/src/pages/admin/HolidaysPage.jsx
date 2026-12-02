import React, { useState, useCallback, useRef } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { CalendarOff, Plus, Edit3, Trash2, AlertTriangle, X, Loader2 } from 'lucide-react';
import { api } from '../../lib/api';
import { TableSkeleton } from '../../components/SkeletonLoader';
import { useRowAnimation } from '../../hooks/useRowAnimation';

export default function HolidaysPage() {
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [modal, setModal] = useState({ open: false, editId: null });
  const [form, setForm] = useState({ tanggal: '', nama: '', catatan: '' });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [warningCount, setWarningCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const holidaysBodyRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const { data: holidaysRes, isLoading } = useQuery({
    queryKey: ['admin', 'holidays', year],
    queryFn: () => api(`/admin/holidays?year=${year}`),
  });

  const saveMut = useMutation({
    mutationFn: (payload) =>
      modal.editId
        ? api(`/admin/holidays/${modal.editId}`, { method: 'PUT', body: payload })
        : api('/admin/holidays', { method: 'POST', body: payload }),
    meta: { invalidates: [['admin', 'holidays'], ['admin', 'dashboard']] },
    onSuccess: (res) => {
      setModal({ open: false, editId: null });
      const count = res?.data?.jumlah_absen_ada || 0;
      if (count > 0) {
        setWarningCount(count);
      }
      showToast(modal.editId ? 'Hari libur diperbarui' : 'Hari libur ditambahkan');
    },
    onError: (err) => setErrorMsg(err?.message || 'Gagal menyimpan hari libur'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api(`/admin/holidays/${id}`, { method: 'DELETE' }),
    meta: { invalidates: [['admin', 'holidays'], ['admin', 'dashboard']] },
    onSuccess: () => {
      setDeleteTarget(null);
      showToast('Hari libur dihapus');
    },
  });

  const holidays = Array.isArray(holidaysRes?.data)
    ? holidaysRes.data
    : holidaysRes?.data?.holidays || [];

  useRowAnimation(holidaysBodyRef, {
    selector: 'tr[data-anim-id]',
    direction: 'top',
    deps: [holidays],
    resetKey: year,
    enabled: !isLoading,
  });

  if (isLoading) return <TableSkeleton rows={5} />;

  return (
    <div className="flex flex-col gap-6">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn)">
          {toastMsg}
        </div>
      )}

      {warningCount > 0 && (
        <div className="p-4 rounded-2xl bg-status-terlambat-bg border border-saffron/40 text-status-terlambat-text flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-bold">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>
              Peringatan: Sudah ada {warningCount} catatan absensi pada tanggal libur yang baru
              ditambahkan.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setWarningCount(0)}
            className="p-1 rounded-full hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <label className="text-sm font-extrabold text-ink">Tahun:</label>
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="px-4 py-2 rounded-full border-2 border-border font-mono text-sm font-bold text-ink bg-surface"
          >
            {[2024, 2025, 2026, 2027].map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg('');
            setForm({ tanggal: '', nama: '', catatan: '' });
            setModal({ open: true, editId: null });
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Hari Libur</span>
        </button>
      </div>

      <div className="bg-surface rounded-3xl p-6 shadow-(--shadow-card) overflow-hidden">
        {holidays.length === 0 ? (
          <div className="py-12 text-center flex flex-col items-center gap-2 text-ink-muted">
            <CalendarOff className="w-10 h-10 opacity-40" />
            <p className="text-sm font-semibold">Belum ada hari libur terdaftar di tahun {year}.</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-6 px-6">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle text-ink-muted text-xs font-extrabold uppercase tracking-wider">
                  <th className="py-3 px-3 rounded-l-xl">Tanggal</th>
                  <th className="py-3 px-3">Nama Hari Libur</th>
                  <th className="py-3 px-3">Catatan</th>
                  <th className="py-3 px-3 rounded-r-xl text-right">Aksi</th>
                </tr>
              </thead>
              <tbody ref={holidaysBodyRef}>
                {holidays.map((h) => (
                  <tr
                    key={h.id}
                    data-anim-id={h.id}
                    className="border-b border-border/50 last:border-0 hover:bg-surface-subtle/60"
                  >
                    <td className="py-3.5 px-3 font-mono text-sm font-bold text-ink">
                      {String(h.tanggal).slice(0, 10)}
                    </td>
                    <td className="py-3.5 px-3 text-sm font-bold text-ink">{h.nama}</td>
                    <td className="py-3.5 px-3 text-sm text-ink-muted">{h.catatan || '-'}</td>
                    <td className="py-3.5 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMsg('');
                            setForm({
                              tanggal: String(h.tanggal).slice(0, 10),
                              nama: h.nama,
                              catatan: h.catatan || '',
                            });
                            setModal({ open: true, editId: h.id });
                          }}
                          className="p-2 rounded-full hover:bg-surface-subtle text-ink cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(h)}
                          className="p-2 rounded-full hover:bg-status-alpha-bg text-status-alpha-text cursor-pointer"
                          title="Hapus"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
                {modal.editId ? 'Edit Hari Libur' : 'Tambah Hari Libur'}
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
                <label className="block text-xs font-extrabold uppercase mb-1">Tanggal</label>
                <input
                  type="date"
                  value={form.tanggal}
                  onChange={(e) => setForm((f) => ({ ...f, tanggal: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">
                  Nama Hari Libur
                </label>
                <input
                  value={form.nama}
                  onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
                  placeholder="contoh: Hari Raya Idul Fitri"
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold uppercase mb-1">Catatan</label>
                <input
                  value={form.catatan}
                  onChange={(e) => setForm((f) => ({ ...f, catatan: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm"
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

      {/* Delete Confirm */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto no-scrollbar"
        >
          <div className="bg-surface rounded-3xl max-w-sm w-full p-6 shadow-(--shadow-card-physical)">
            <h3 className="font-display font-extrabold text-xl text-ink mb-2">
              Hapus Hari Libur?
            </h3>
            <p className="text-sm text-ink-soft mb-5">
              Hapus <strong>{deleteTarget.nama}</strong> ({String(deleteTarget.tanggal).slice(0, 10)})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-full border-2 border-border text-sm font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleteMut.isPending}
                onClick={() => deleteMut.mutate(deleteTarget.id)}
                className="px-5 py-2 rounded-full bg-tomato text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                {deleteMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
