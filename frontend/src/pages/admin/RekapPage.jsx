import React, { useState, useMemo, useCallback, useRef } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Download,
  Filter,
  ChevronLeft,
  ChevronRight,
  X,
  Loader2,
  Edit3,
  FileSpreadsheet,
} from 'lucide-react';
import { api, downloadFile } from '../../lib/api';
import { StatusBadge } from '../../components/StatusBadge';
import { TableSkeleton } from '../../components/SkeletonLoader';
import { AnimatedCounter } from '../../components/AnimatedCounter';
import { useRowAnimation } from '../../hooks/useRowAnimation';

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function RekapPage() {
  const [tab, setTab] = useState('detail'); // 'detail' | 'ringkasan'
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    start_date: '',
    end_date: '',
    user_id: '',
    shift_id: '',
    status: '',
  });
  const [bulan, setBulan] = useState(getCurrentMonth);
  const [selectedRow, setSelectedRow] = useState(null);
  const [editModal, setEditModal] = useState({ open: false, status: 'Hadir', catatan: '' });
  const [exporting, setExporting] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const detailBodyRef = useRef(null);
  const ringkasanBodyRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const queryStr = useMemo(() => {
    const p = new URLSearchParams();
    p.set('page', String(page));
    p.set('limit', '15');
    if (filters.start_date) p.set('start_date', filters.start_date);
    if (filters.end_date) p.set('end_date', filters.end_date);
    if (filters.user_id) p.set('user_id', filters.user_id);
    if (filters.shift_id) p.set('shift_id', filters.shift_id);
    if (filters.status) p.set('status', filters.status);
    return p.toString();
  }, [page, filters]);

  const { data: rekapRes, isLoading: loadingDetail } = useQuery({
    queryKey: ['admin', 'rekap', queryStr],
    queryFn: () => api(`/admin/rekap?${queryStr}`),
    enabled: tab === 'detail',
  });

  const { data: ringkasanRes, isLoading: loadingRingkasan } = useQuery({
    queryKey: ['admin', 'rekap', 'ringkasan', bulan],
    queryFn: () => api(`/admin/rekap/ringkasan?bulan=${bulan}`),
    enabled: tab === 'ringkasan',
  });

  const { data: usersRes } = useQuery({
    queryKey: ['admin', 'users', 'dropdown'],
    queryFn: () => api('/admin/users?limit=100'),
  });

  const { data: shiftsRes } = useQuery({
    queryKey: ['admin', 'shifts'],
    queryFn: () => api('/admin/shifts'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, status, catatan }) =>
      api(`/admin/attendance/${id}`, {
        method: 'PUT',
        body: { status, catatan },
      }),
    meta: { invalidates: [['admin', 'rekap'], ['admin', 'dashboard']] },
    onSuccess: () => {
      setEditModal({ open: false, status: 'Hadir', catatan: '' });
      setSelectedRow(null);
      showToast('Status absensi berhasil diperbarui');
    },
  });

  const handleExport = useCallback(
    async (format) => {
      if (exporting) return;
      setExporting(format);
      try {
        if (tab === 'detail') {
          const p = new URLSearchParams();
          p.set('format', format);
          if (filters.start_date) p.set('start_date', filters.start_date);
          if (filters.end_date) p.set('end_date', filters.end_date);
          if (filters.user_id) p.set('user_id', filters.user_id);
          if (filters.shift_id) p.set('shift_id', filters.shift_id);
          if (filters.status) p.set('status', filters.status);
          await downloadFile(`/admin/rekap/export?${p.toString()}`, `rekap-absensi.${format}`);
        } else {
          await downloadFile(
            `/admin/rekap/ringkasan/export?format=${format}&bulan=${bulan}`,
            `ringkasan-${bulan}.${format}`
          );
        }
        showToast(`Berhasil mengunduh ${format.toUpperCase()}`);
      } catch (err) {
        showToast(err?.message || 'Gagal mengekspor data');
      } finally {
        setExporting('');
      }
    },
    [tab, filters, bulan, exporting, showToast]
  );

  const detailData = rekapRes?.data?.data || [];
  const totalDetail = rekapRes?.data?.total || 0;
  const totalPages = rekapRes?.data?.total_pages || 1;
  const ringkasanData = ringkasanRes?.data?.data || [];
  const ringkasanKet = ringkasanRes?.data?.keterangan;
  const usersList = usersRes?.data?.users || [];
  const shiftsList = shiftsRes?.data?.shifts || [];

  useRowAnimation(detailBodyRef, {
    selector: 'tr[data-anim-id]',
    direction: 'top',
    deps: [detailData],
    resetKey: `${tab}-${queryStr}`,
    enabled: tab === 'detail' && !loadingDetail,
  });

  useRowAnimation(ringkasanBodyRef, {
    selector: 'tr[data-anim-id]',
    direction: 'top',
    deps: [ringkasanData],
    resetKey: `${tab}-${bulan}`,
    enabled: tab === 'ringkasan' && !loadingRingkasan,
  });

  return (
    <div className="flex flex-col gap-6">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn)">
          {toastMsg}
        </div>
      )}

      {/* Tabs + Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex p-1.5 rounded-full bg-surface border border-border shadow-(--shadow-btn-subtle)">
          <button
            type="button"
            onClick={() => setTab('detail')}
            className={`px-5 py-2 rounded-full text-sm font-extrabold transition-all cursor-pointer ${
              tab === 'detail' ? 'bg-ink text-white' : 'text-ink-soft hover:text-ink'
            }`}
          >
            Detail Presensi
          </button>
          <button
            type="button"
            onClick={() => setTab('ringkasan')}
            className={`px-5 py-2 rounded-full text-sm font-extrabold transition-all cursor-pointer ${
              tab === 'ringkasan' ? 'bg-ink text-white' : 'text-ink-soft hover:text-ink'
            }`}
          >
            Ringkasan Bulanan
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-surface border-2 border-border text-sm font-bold text-ink hover:bg-surface-subtle shadow-(--shadow-btn-subtle) cursor-pointer"
          >
            {exporting === 'csv' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-butter text-ink text-sm font-extrabold shadow-(--shadow-btn) hover:opacity-90 cursor-pointer"
          >
            {exporting === 'xlsx' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            <span>Export XLSX</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      {tab === 'detail' ? (
        <div className="bg-surface rounded-3xl p-5 shadow-(--shadow-card) grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-extrabold uppercase text-ink-muted mb-1">
              Dari Tanggal
            </label>
            <input
              type="date"
              value={filters.start_date}
              onChange={(e) => {
                setPage(1);
                setFilters((f) => ({ ...f, start_date: e.target.value }));
              }}
              className="w-full px-3 py-2 rounded-xl border-2 border-border text-sm font-semibold text-ink focus:outline-none focus:border-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-extrabold uppercase text-ink-muted mb-1">
              Sampai Tanggal
            </label>
            <input
              type="date"
              value={filters.end_date}
              onChange={(e) => {
                setPage(1);
                setFilters((f) => ({ ...f, end_date: e.target.value }));
              }}
              className="w-full px-3 py-2 rounded-xl border-2 border-border text-sm font-semibold text-ink focus:outline-none focus:border-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-extrabold uppercase text-ink-muted mb-1">
              Karyawan
            </label>
            <select
              value={filters.user_id}
              onChange={(e) => {
                setPage(1);
                setFilters((f) => ({ ...f, user_id: e.target.value }));
              }}
              className="w-full px-3 py-2 rounded-xl border-2 border-border text-sm font-semibold text-ink focus:outline-none focus:border-ink"
            >
              <option value="">Semua Karyawan</option>
              {usersList.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nama}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-extrabold uppercase text-ink-muted mb-1">
              Shift
            </label>
            <select
              value={filters.shift_id}
              onChange={(e) => {
                setPage(1);
                setFilters((f) => ({ ...f, shift_id: e.target.value }));
              }}
              className="w-full px-3 py-2 rounded-xl border-2 border-border text-sm font-semibold text-ink focus:outline-none focus:border-ink"
            >
              <option value="">Semua Shift</option>
              {shiftsList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-extrabold uppercase text-ink-muted mb-1">
              Status
            </label>
            <div className="flex items-center gap-2">
              <select
                value={filters.status}
                onChange={(e) => {
                  setPage(1);
                  setFilters((f) => ({ ...f, status: e.target.value }));
                }}
                className="w-full px-3 py-2 rounded-xl border-2 border-border text-sm font-semibold text-ink focus:outline-none focus:border-ink"
              >
                <option value="">Semua Status</option>
                <option value="Hadir">Hadir</option>
                <option value="Terlambat">Terlambat</option>
                <option value="Izin">Izin</option>
                <option value="Sakit">Sakit</option>
              </select>
              {(filters.start_date ||
                filters.end_date ||
                filters.user_id ||
                filters.shift_id ||
                filters.status) && (
                <button
                  type="button"
                  onClick={() => {
                    setPage(1);
                    setFilters({
                      start_date: '',
                      end_date: '',
                      user_id: '',
                      shift_id: '',
                      status: '',
                    });
                  }}
                  title="Reset filter"
                  className="p-2 rounded-xl bg-surface-subtle text-ink hover:bg-border cursor-pointer"
                >
                  <Filter className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-surface rounded-3xl p-5 shadow-(--shadow-card) flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label className="text-sm font-extrabold text-ink">Pilih Bulan:</label>
            <input
              type="month"
              value={bulan}
              onChange={(e) => setBulan(e.target.value)}
              className="px-3.5 py-2 rounded-xl border-2 border-border text-sm font-mono font-bold text-ink focus:outline-none focus:border-ink"
            />
          </div>
          {ringkasanKet && (
            <span className="text-xs font-semibold text-ink-muted bg-surface-subtle px-3 py-1.5 rounded-full">
              {ringkasanKet}
            </span>
          )}
        </div>
      )}

      {/* Table Area */}
      {tab === 'detail' ? (
        loadingDetail ? (
          <TableSkeleton />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <div
              className={`${
                selectedRow ? 'xl:col-span-8' : 'xl:col-span-12'
              } bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-4 overflow-hidden`}
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-extrabold text-xl text-ink">
                  Data Presensi ({totalDetail})
                </h2>
              </div>

              <div className="overflow-x-auto -mx-6 px-6">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-subtle text-ink-muted text-xs font-extrabold uppercase tracking-wider">
                      <th className="py-3 px-3 rounded-l-xl">Tanggal</th>
                      <th className="py-3 px-3">Karyawan</th>
                      <th className="py-3 px-3">Shift</th>
                      <th className="py-3 px-3">Waktu</th>
                      <th className="py-3 px-3">Sumber</th>
                      <th className="py-3 px-3 rounded-r-xl">Status</th>
                    </tr>
                  </thead>
                  <tbody ref={detailBodyRef}>
                    {detailData.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-sm text-ink-muted">
                          Tidak ada data presensi untuk filter ini.
                        </td>
                      </tr>
                    ) : (
                      detailData.map((row) => {
                        const isSelected = selectedRow?.id === row.id;
                        const tgl = String(row.tanggal).slice(0, 10);
                        const waktu = row.waktu_scan
                          ? new Date(row.waktu_scan).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '-';
                        return (
                          <tr
                            key={row.id}
                            data-anim-id={row.id}
                            onClick={() => setSelectedRow(row)}
                            className={`cursor-pointer border-b border-border/50 last:border-0 transition-colors ${
                              isSelected ? 'bg-sky-tint/70' : 'hover:bg-surface-subtle/70'
                            }`}
                          >
                            <td className="py-3.5 px-3 font-mono text-sm font-semibold tabular-nums">
                              {tgl}
                            </td>
                            <td className="py-3.5 px-3">
                              <div className="text-sm font-bold text-ink">{row.nama}</div>
                              <div className="text-xs text-ink-muted">{row.nip_email}</div>
                            </td>
                            <td className="py-3.5 px-3 text-sm font-semibold text-ink-soft">
                              {row.shift_nama}
                            </td>
                            <td className="py-3.5 px-3 font-mono text-sm font-semibold tabular-nums">
                              {waktu}
                            </td>
                            <td className="py-3.5 px-3 text-xs font-bold uppercase text-ink-muted">
                              {row.sumber}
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

              {totalPages > 1 && (
                <div className="flex items-center justify-between bg-surface-subtle/60 px-4 py-2.5 rounded-2xl">
                  <span className="text-xs font-semibold text-ink-muted tabular-nums">
                    Halaman {page} dari {totalPages}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Selected Row Detail Panel */}
            {selectedRow && (
              <div className="xl:col-span-4 bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-4 border-2 border-sky/30">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-extrabold text-lg text-ink">
                    Detail Presensi
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedRow(null)}
                    className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-muted cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <div className="text-base font-extrabold text-ink">{selectedRow.nama}</div>
                  <div className="text-xs text-ink-muted">{selectedRow.nip_email}</div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm bg-surface-subtle p-4 rounded-2xl">
                  <div>
                    <div className="text-xs text-ink-muted">Tanggal</div>
                    <div className="font-mono font-bold tabular-nums">
                      {String(selectedRow.tanggal).slice(0, 10)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-ink-muted">Shift</div>
                    <div className="font-bold">{selectedRow.shift_nama}</div>
                  </div>
                  <div>
                    <div className="text-xs text-ink-muted">Lokasi</div>
                    <div className="font-bold">{selectedRow.lokasi_nama || '-'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-ink-muted">Jarak GPS</div>
                    <div className="font-mono font-bold tabular-nums">
                      {selectedRow.jarak_meter != null
                        ? `${Number(selectedRow.jarak_meter).toFixed(1)} m`
                        : '-'}
                    </div>
                  </div>
                </div>

                {selectedRow.catatan && (
                  <div className="p-3 rounded-2xl bg-surface-container text-xs text-ink-soft">
                    <strong className="block text-ink mb-0.5">Catatan:</strong>
                    {selectedRow.catatan}
                  </div>
                )}

                {selectedRow.foto_lokasi && (
                  <div>
                    <div className="text-xs font-extrabold uppercase text-ink-muted mb-1.5">
                      Foto Lokasi
                    </div>
                    <img
                      src={selectedRow.foto_lokasi}
                      alt="Foto presensi"
                      className="w-full h-44 object-cover rounded-2xl border border-border"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setEditModal({
                      open: true,
                      status: selectedRow.status,
                      catatan: selectedRow.catatan || '',
                    })
                  }
                  className="w-full py-2.5 px-4 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Ubah Status</span>
                </button>
              </div>
            )}
          </div>
        )
      ) : loadingRingkasan ? (
        <TableSkeleton />
      ) : (
        <div className="bg-surface rounded-3xl p-6 shadow-(--shadow-card) overflow-hidden">
          <h2 className="font-display font-extrabold text-xl text-ink mb-4">
            Ringkasan Kehadiran &mdash; {bulan}
          </h2>
          <div className="overflow-x-auto -mx-6 px-6">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle text-ink-muted text-xs font-extrabold uppercase tracking-wider">
                  <th className="py-3 px-3 rounded-l-xl">Karyawan</th>
                  <th className="py-3 px-3 text-right">Terjadwal</th>
                  <th className="py-3 px-3 text-right">Hadir</th>
                  <th className="py-3 px-3 text-right">Terlambat</th>
                  <th className="py-3 px-3 text-right">Izin</th>
                  <th className="py-3 px-3 text-right">Sakit</th>
                  <th className="py-3 px-3 text-right rounded-r-xl">Alpha</th>
                </tr>
              </thead>
              <tbody ref={ringkasanBodyRef}>
                {ringkasanData.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-sm text-ink-muted">
                      Tidak ada data karyawan untuk bulan ini.
                    </td>
                  </tr>
                ) : (
                  ringkasanData.map((r) => (
                    <tr
                      key={r.user_id}
                      data-anim-id={r.user_id}
                      className="border-b border-border/50 last:border-0 hover:bg-surface-subtle/60"
                    >
                      <td className="py-3.5 px-3">
                        <div className="text-sm font-bold text-ink">{r.nama}</div>
                        <div className="text-xs text-ink-muted">{r.nip_email}</div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-sm font-bold tabular-nums">
                        <AnimatedCounter value={r.hari_terjadwal} />
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-sm font-bold text-status-hadir-text tabular-nums">
                        <AnimatedCounter value={r.hadir} />
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-sm font-bold text-status-terlambat-text tabular-nums">
                        <AnimatedCounter value={r.terlambat} />
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-sm font-bold text-status-izin-text tabular-nums">
                        <AnimatedCounter value={r.izin} />
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-sm font-bold text-status-sakit-text tabular-nums">
                        <AnimatedCounter value={r.sakit} />
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-sm font-bold tabular-nums">
                        {r.alpha > 0 ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-tomato text-ink text-xs font-extrabold">
                            <AnimatedCounter value={r.alpha} />
                          </span>
                        ) : (
                          '0'
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Edit Status */}
      {editModal.open && selectedRow && (
        <div className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-3xl max-w-md w-full p-6 shadow-(--shadow-card-physical) border-2 border-ink/10">
            <h3 className="font-display font-extrabold text-xl text-ink mb-4">
              Ubah Status Presensi
            </h3>
            <div className="flex flex-col gap-4">
              <div>
                <label className="block text-sm font-extrabold text-ink mb-1.5">Status</label>
                <select
                  value={editModal.status}
                  onChange={(e) => setEditModal((m) => ({ ...m, status: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-bold text-ink"
                >
                  <option value="Hadir">Hadir</option>
                  <option value="Terlambat">Terlambat</option>
                  <option value="Izin">Izin</option>
                  <option value="Sakit">Sakit</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-extrabold text-ink mb-1.5">Catatan</label>
                <textarea
                  rows={3}
                  value={editModal.catatan}
                  onChange={(e) => setEditModal((m) => ({ ...m, catatan: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-medium text-ink"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditModal((m) => ({ ...m, open: false }))}
                  className="px-4 py-2 rounded-full border-2 border-border text-sm font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={updateMut.isPending}
                  onClick={() =>
                    updateMut.mutate({
                      id: selectedRow.id,
                      status: editModal.status,
                      catatan: editModal.catatan,
                    })
                  }
                  className="px-5 py-2 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) inline-flex items-center gap-2 cursor-pointer"
                >
                  {updateMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
