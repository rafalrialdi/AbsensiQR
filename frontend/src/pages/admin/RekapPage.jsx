import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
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
  MapPin,
  Paperclip,
  ExternalLink,
  Camera,
  FileText,
} from 'lucide-react';
import { api, downloadFile } from '../../lib/api';
import { formatClock, fromDateKey } from '../../lib/format';
import { StatusBadge } from '../../components/StatusBadge';
import { TableSkeleton } from '../../components/SkeletonLoader';
import { AnimatedCounter } from '../../components/AnimatedCounter';
import { useRowAnimation } from '../../hooks/useRowAnimation';

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getInitials(nama) {
  return String(nama || 'KR')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

const AVATAR_TONES = [
  'bg-butter text-ink',
  'bg-sky-tint text-status-izin-text',
  'bg-status-sakit-bg text-status-sakit-text',
  'bg-pink/20 text-ink',
  'bg-status-hadir-bg text-status-hadir-text',
];

function getAvatarTone(id) {
  const num = Number(id) || 0;
  return AVATAR_TONES[num % AVATAR_TONES.length];
}

function formatTanggalIndo(val) {
  if (!val) return '-';
  const d = fromDateKey(val) || new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

function formatWaktu(val) {
  if (!val) return '-';
  return formatClock(val) || '-';
}

function formatJarak(val) {
  if (val == null || val === '') return '-';
  const num = Number(val);
  if (Number.isNaN(num)) return '-';
  return Number.isInteger(num) ? `${num} m` : `${num.toFixed(1)} m`;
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

  useEffect(() => {
    if (!selectedRow) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !editModal.open) {
        setSelectedRow(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedRow, editModal.open]);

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
    onError: (err) => {
      showToast(err?.message || 'Gagal memperbarui status absensi');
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

  const hasExportableRows = tab === 'detail' ? detailData.length > 0 : ringkasanData.length > 0;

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
            disabled={Boolean(exporting) || !hasExportableRows}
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
            disabled={Boolean(exporting) || !hasExportableRows}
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
          <div className="bg-surface rounded-3xl p-6 shadow-(--shadow-card) border border-border/80 flex flex-col gap-4 overflow-hidden">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-extrabold text-xl text-ink">
                Data Presensi (<AnimatedCounter value={totalDetail} />)
              </h2>
            </div>

            <div className="relative overflow-x-auto overscroll-x-contain -mx-6 px-6">
              <table className="w-full text-left border-collapse min-w-[860px]">
                <thead>
                  <tr className="bg-surface-subtle text-ink-muted text-xs font-extrabold uppercase tracking-wider">
                    <th className="py-3 px-4 rounded-l-xl">Tanggal</th>
                    <th className="py-3 px-4">Karyawan</th>
                    <th className="py-3 px-4">Shift</th>
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Jarak</th>
                    <th className="py-3 px-4">Sumber</th>
                    <th scope="col" aria-label="Aksi" className="py-3 px-4 text-center rounded-r-xl" />
                  </tr>
                </thead>
                <tbody ref={detailBodyRef} className="divide-y divide-surface-subtle">
                  {detailData.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-sm text-ink-muted">
                        Tidak ada data presensi untuk filter ini.
                      </td>
                    </tr>
                  ) : (
                    detailData.map((row) => {
                      const isSelected = selectedRow?.id === row.id;
                      const tgl = formatTanggalIndo(row.tanggal);
                      const waktu = formatWaktu(row.waktu_scan);
                      const isScan = row.sumber === 'scan';
                      return (
                        <tr
                          key={row.id}
                          data-anim-id={row.id}
                          onClick={() => setSelectedRow(row)}
                          className={`cursor-pointer transition-colors group ${
                            isSelected
                              ? 'bg-sky-tint/45 border-l-4 border-l-sky'
                              : 'hover:bg-surface-subtle/70'
                          }`}
                        >
                          <td className="py-3.5 px-4 text-sm font-medium text-ink tabular-nums whitespace-nowrap">
                            {tgl}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              {row.foto_profil ? (
                                <img
                                  src={row.foto_profil}
                                  alt={row.nama}
                                  className="w-8 h-8 rounded-full object-cover shrink-0 shadow-[0_2px_0_rgba(14,26,68,0.1)]"
                                />
                              ) : (
                                <div
                                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 shadow-[0_2px_0_rgba(14,26,68,0.1)] ${getAvatarTone(row.id)}`}
                                >
                                  {getInitials(row.nama)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-ink truncate whitespace-nowrap">
                                  {row.nama}
                                </div>
                                <div className="text-xs text-ink-muted truncate">{row.nip_email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-sm font-semibold text-ink-muted whitespace-nowrap">
                            {row.shift_nama}
                          </td>
                          <td
                            className={`py-3.5 px-4 font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                              row.status === 'Terlambat' && waktu !== '-'
                                ? 'text-status-terlambat-text'
                                : waktu === '-'
                                  ? 'text-ink-muted'
                                  : 'text-ink'
                            }`}
                          >
                            {waktu}
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusBadge status={row.status} />
                          </td>
                          <td className="py-3.5 px-4 font-mono text-sm font-semibold text-ink-soft tabular-nums whitespace-nowrap">
                            {formatJarak(row.jarak_meter)}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                                isScan
                                  ? 'bg-sky-tint text-status-izin-text'
                                  : 'bg-butter/35 text-status-terlambat-text'
                              }`}
                            >
                              {isScan ? 'Scan' : 'Manual'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              aria-label={`Lihat detail ${row.nama}`}
                              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-ink-muted group-hover:text-ink group-hover:bg-surface-container transition-all cursor-pointer"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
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

      {/* Slide-over Detail Panel (Stitch) */}
      {selectedRow && (
        <>
          <div
            className="fixed inset-0 bg-ink/45 backdrop-blur-[2px] z-50 transition-opacity"
            onClick={() => setSelectedRow(null)}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`Detail Presensi ${selectedRow.nama}`}
            data-lenis-prevent
            className="fixed right-0 top-0 bottom-0 w-full max-w-[420px] h-screen bg-surface z-50 border-l border-border flex flex-col shadow-[-8px_0_32px_rgba(14,26,68,0.16)] overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {/* Panel Header */}
            <div className="p-6 border-b border-border">
              <div className="flex items-start justify-between gap-4 mb-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  {selectedRow.foto_profil ? (
                    <img
                      src={selectedRow.foto_profil}
                      alt={selectedRow.nama}
                      className="w-12 h-12 rounded-full object-cover shrink-0 ring-2 ring-sky/30 shadow-[0_2px_0_rgba(14,26,68,0.1)]"
                    />
                  ) : (
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center font-display text-[18px] font-extrabold shrink-0 ring-2 ring-sky/30 shadow-[0_2px_0_rgba(14,26,68,0.1)] ${getAvatarTone(selectedRow.id)}`}
                    >
                      {getInitials(selectedRow.nama)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="font-display text-[20px] font-extrabold text-ink leading-tight truncate">
                      {selectedRow.nama}
                    </h2>
                    <p className="text-[13px] font-medium text-ink-muted mt-0.5 truncate">
                      {selectedRow.jabatan || selectedRow.nip_email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRow(null)}
                  aria-label="Tutup panel detail"
                  className="w-10 h-10 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle transition-all shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex items-center gap-2.5">
                <StatusBadge status={selectedRow.status} />
                <span className="text-xs font-semibold text-ink-muted">
                  {selectedRow.sumber === 'scan' ? 'Presensi Masuk' : 'Absen Manual'}
                </span>
              </div>
            </div>

            {/* Media Section: Scan => Foto Lokasi Kerja, Non-Scan => Lampiran */}
            <div className="px-6 pt-5 pb-2">
              {selectedRow.sumber === 'scan' ? (
                <>
                  <label className="text-[11px] font-extrabold uppercase text-ink-muted tracking-wider block mb-2.5">
                    FOTO LOKASI KERJA
                  </label>
                  {selectedRow.foto_lokasi ? (
                    <a
                      href={selectedRow.foto_lokasi}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="relative block rounded-2xl overflow-hidden border border-border aspect-16/10 bg-surface-subtle group"
                      title="Buka foto ukuran penuh"
                    >
                      <img
                        src={selectedRow.foto_lokasi}
                        alt={`Foto lokasi kerja ${selectedRow.nama}`}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                      <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-ink/80 text-white text-[11px] font-bold inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <ExternalLink className="w-3 h-3" />
                        Lihat Foto
                      </span>
                    </a>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-border aspect-16/10 bg-surface-subtle/60 flex flex-col items-center justify-center gap-1.5 text-ink-muted">
                      <Camera className="w-6 h-6 opacity-60" />
                      <span className="text-xs font-semibold">Foto lokasi belum tersedia</span>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <label className="text-[11px] font-extrabold uppercase text-ink-muted tracking-wider block mb-2.5">
                    LAMPIRAN
                  </label>
                  {selectedRow.lampiran ? (
                    <div className="rounded-2xl border border-border bg-surface-subtle/75 p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-sky-tint text-status-izin-text flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-ink truncate">
                            {selectedRow.lampiran_nama || 'Lampiran Absensi'}
                          </div>
                          <div className="text-xs font-medium text-ink-muted mt-0.5">
                            Dokumen pendukung {selectedRow.status.toLowerCase()}
                          </div>
                        </div>
                      </div>
                      <a
                        href={selectedRow.lampiran}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-full bg-ink text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 hover:bg-ink-soft transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Buka</span>
                      </a>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-border bg-surface-subtle/50 p-4 flex items-center gap-3 text-ink-muted">
                      <Paperclip className="w-4 h-4 shrink-0 opacity-70" />
                      <span className="text-xs font-semibold">
                        Tidak ada lampiran yang diunggah
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Details Grid */}
            <div className="px-6 py-4 flex-1 flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-3.5">
                <div className="bg-surface-subtle/70 p-3 rounded-xl">
                  <span className="uppercase text-ink-muted tracking-wider text-[10px] font-extrabold block mb-1">
                    TANGGAL
                  </span>
                  <span className="text-[13px] text-ink font-bold tabular-nums">
                    {formatTanggalIndo(selectedRow.tanggal)}
                  </span>
                </div>
                <div className="bg-surface-subtle/70 p-3 rounded-xl">
                  <span className="uppercase text-ink-muted tracking-wider text-[10px] font-extrabold block mb-1">
                    SHIFT
                  </span>
                  <span className="text-[13px] text-ink font-bold">
                    {selectedRow.shift_jam_masuk && selectedRow.shift_jam_pulang
                      ? `${selectedRow.shift_nama} (${selectedRow.shift_jam_masuk} - ${selectedRow.shift_jam_pulang})`
                      : selectedRow.shift_nama}
                  </span>
                </div>
                <div className="bg-surface-subtle/70 p-3 rounded-xl">
                  <span className="uppercase text-ink-muted tracking-wider text-[10px] font-extrabold block mb-1">
                    WAKTU SCAN
                  </span>
                  <span
                    className={`font-mono text-[14px] font-bold tabular-nums ${
                      selectedRow.status === 'Terlambat' && selectedRow.waktu_scan
                        ? 'text-status-terlambat-text'
                        : selectedRow.waktu_scan
                          ? 'text-ink'
                          : 'text-ink-muted'
                    }`}
                  >
                    {formatWaktu(selectedRow.waktu_scan)}
                  </span>
                </div>
                <div className="bg-surface-subtle/70 p-3 rounded-xl">
                  <span className="uppercase text-ink-muted tracking-wider text-[10px] font-extrabold block mb-1">
                    LOKASI
                  </span>
                  <span className="text-[13px] text-ink font-bold">
                    {selectedRow.lokasi_nama || '-'}
                  </span>
                </div>
                <div className="bg-surface-subtle/70 p-3 rounded-xl">
                  <span className="uppercase text-ink-muted tracking-wider text-[10px] font-extrabold block mb-1">
                    JARAK KE LOKASI
                  </span>
                  <span className="font-mono text-[13px] text-ink font-bold tabular-nums">
                    {formatJarak(selectedRow.jarak_meter)}
                  </span>
                </div>
                <div className="bg-surface-subtle/70 p-3 rounded-xl">
                  <span className="uppercase text-ink-muted tracking-wider text-[10px] font-extrabold block mb-1">
                    AKURASI GPS
                  </span>
                  <span className="font-mono text-[13px] text-ink font-bold tabular-nums">
                    {formatJarak(selectedRow.accuracy)}
                  </span>
                </div>
                {selectedRow.sumber === 'manual' && selectedRow.dibuat_oleh_nama && (
                  <div className="bg-surface-subtle/70 p-3 rounded-xl col-span-2">
                    <span className="uppercase text-ink-muted tracking-wider text-[10px] font-extrabold block mb-1">
                      DICATAT OLEH ADMIN
                    </span>
                    <span className="text-[13px] text-ink font-bold">
                      {selectedRow.dibuat_oleh_nama}
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-surface-subtle/70 p-3.5 rounded-xl flex flex-col gap-1.5">
                <span className="uppercase text-ink-muted tracking-wider text-[10px] font-extrabold">
                  KOORDINAT
                </span>
                {selectedRow.latitude != null && selectedRow.longitude != null ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[13px] text-ink font-semibold tabular-nums">
                      {Number(selectedRow.latitude).toFixed(4)},{' '}
                      {Number(selectedRow.longitude).toFixed(4)}
                    </span>
                    <a
                      href={`https://www.google.com/maps?q=${selectedRow.latitude},${selectedRow.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky hover:underline font-bold text-xs inline-flex items-center gap-1 transition-colors shrink-0"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Buka di peta</span>
                    </a>
                  </div>
                ) : (
                  <span className="text-[13px] text-ink-muted">-</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="bg-surface-subtle/70 p-3 rounded-xl">
                  <span className="uppercase text-ink-muted tracking-wider text-[10px] font-extrabold block mb-1">
                    SUMBER
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                      selectedRow.sumber === 'scan'
                        ? 'bg-sky-tint text-status-izin-text'
                        : 'bg-butter/35 text-status-terlambat-text'
                    }`}
                  >
                    {selectedRow.sumber === 'scan' ? 'Scan QR' : 'Manual'}
                  </span>
                </div>
                <div className="bg-surface-subtle/70 p-3 rounded-xl min-w-0">
                  <span className="uppercase text-ink-muted tracking-wider text-[10px] font-extrabold block mb-1">
                    LAMPIRAN
                  </span>
                  {selectedRow.lampiran ? (
                    <a
                      href={selectedRow.lampiran}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-sky hover:underline truncate block"
                      title={selectedRow.lampiran_nama || 'Lihat lampiran'}
                    >
                      {selectedRow.lampiran_nama || 'Lihat lampiran'}
                    </a>
                  ) : (
                    <span className="text-[13px] text-ink-muted">-</span>
                  )}
                </div>
              </div>

              <div className="bg-surface-subtle/70 p-3 rounded-xl">
                <span className="uppercase text-ink-muted tracking-wider text-[10px] font-extrabold block mb-1">
                  CATATAN
                </span>
                <span className="text-[13px] text-ink-soft font-medium">
                  {selectedRow.catatan || '-'}
                </span>
              </div>

              <div className="pt-1 pb-2 mt-auto">
                <button
                  type="button"
                  onClick={() =>
                    setEditModal({
                      open: true,
                      status: selectedRow.status,
                      catatan: selectedRow.catatan || '',
                    })
                  }
                  className="w-full py-2.5 px-4 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Ubah Status</span>
                </button>
              </div>
            </div>
          </aside>
        </>
      )}

      {/* Modal Edit Status */}
      {editModal.open && selectedRow && (
        <div
          role="dialog"
          aria-modal="true"
          data-lenis-prevent
          className="fixed inset-0 z-[60] bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto no-scrollbar"
        >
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
