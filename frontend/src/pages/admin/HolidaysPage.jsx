import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarOff,
  Check,
  CheckCircle2,
  Info,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { todayKey } from '../../lib/format';
import { useRowAnimation } from '../../hooks/useRowAnimation';

const INPUT_CLASS =
  'h-[48px] w-full rounded-2xl border-2 border-border bg-surface px-4 text-[14px] font-medium text-ink outline-none transition-colors placeholder:font-medium placeholder:text-ink-muted hover:border-border-strong focus:border-ink focus:ring-4 focus:ring-sky/20';

const EMPTY_FORM = { tanggal: '', nama: '', catatan: '' };

// Dihitung sekali saat modul dimuat supaya render tetap murni (tanpa new Date() di render).
const CURRENT_YEAR = new Date().getFullYear();

const BULAN_SINGKAT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/** '2026-12-25' -> '25 Des 2026' */
function formatTanggal(value) {
  if (typeof value !== 'string') return '—';
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '—';
  return `${d} ${BULAN_SINGKAT[m - 1]} ${y}`;
}

/** '2026-12-25' -> 'Jumat' */
function namaHari(value) {
  if (typeof value !== 'string') return '—';
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '—';
  return HARI[new Date(y, m - 1, d).getDay()];
}

function isValidDateOnly(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

function validateForm(values) {
  const errors = {};
  const nama = values.nama.trim();
  const catatan = values.catatan.trim();

  if (!values.tanggal) errors.tanggal = 'Tanggal wajib dipilih.';
  else if (!isValidDateOnly(values.tanggal)) errors.tanggal = 'Tanggal tidak valid.';

  if (!nama) errors.nama = 'Nama hari libur wajib diisi.';
  else if (nama.length > 120) errors.nama = 'Nama hari libur maksimal 120 karakter.';

  if (catatan.length > 255) errors.catatan = 'Catatan maksimal 255 karakter.';

  return errors;
}

function Field({ id, label, required = false, error, action, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-bold text-ink">
          {label}
          {required && (
            <span className="ml-1 text-tomato" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {action}
      </div>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="flex items-start gap-1 text-[12px] font-bold leading-snug text-status-alpha-text"
        >
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

function HolidaysSkeleton() {
  return (
    <div className="flex flex-col gap-6 md:gap-7" role="status" aria-label="Memuat hari libur">
      <div className="rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="skeleton h-7 w-44 rounded-full" />
          <span className="skeleton h-10 w-[110px] rounded-2xl" />
        </div>
        <div className="mt-6 flex flex-col gap-3">
          <span className="skeleton h-12 w-full rounded-xl" />
          {Array.from({ length: 4 }).map((_, index) => (
            <span key={index} className="skeleton h-14 w-full rounded-xl" />
          ))}
        </div>
        <span className="skeleton mt-6 h-16 w-full rounded-2xl" />
      </div>
      <div className="rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-6">
        <span className="skeleton h-7 w-48 rounded-full" />
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <span key={index} className="skeleton h-[48px] w-full rounded-2xl" />
          ))}
        </div>
        <span className="skeleton mt-6 h-12 w-full rounded-full md:ml-auto md:w-[200px]" />
      </div>
    </div>
  );
}

function ConfirmDeleteDialog({ target, pending, onCancel, onConfirm }) {
  const cancelRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    if (!target) return undefined;

    const previouslyFocused = document.activeElement;
    const focusTimer = window.setTimeout(() => cancelRef.current?.focus(), 30);

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (!pending) {
          event.preventDefault();
          onCancel();
        }
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll('button:not([disabled])');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [target, pending, onCancel]);

  if (!target) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-ink/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => event.target === event.currentTarget && !pending && onCancel()}
    >
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hapus-libur-title"
        aria-describedby="hapus-libur-description"
        className="flex w-full max-w-[480px] flex-col gap-5 rounded-3xl border border-border bg-surface p-6 shadow-[0_24px_48px_-24px_rgba(14,26,68,0.35)] sm:p-7"
      >
        <div className="flex items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-status-alpha-bg">
            <Trash2 className="h-[26px] w-[26px] text-tomato" aria-hidden="true" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2 pt-1">
            <h2
              id="hapus-libur-title"
              className="font-display text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink"
            >
              Hapus hari libur {target.nama}?
            </h2>
            <p
              id="hapus-libur-description"
              className="text-[15px] font-medium leading-[1.55] text-ink-soft"
            >
              Tanggal {formatTanggal(target.tanggal)} tidak lagi dianggap libur untuk semua
              karyawan. Karyawan yang terjadwal dan tidak absen di tanggal itu akan dihitung Alpha
              jika tanggalnya sudah lewat. Absen yang sudah tercatat tidak berubah.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
          <button
            ref={cancelRef}
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="h-[42px] w-full rounded-full border border-border-strong bg-surface px-5 text-[14px] font-bold text-ink shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={pending}
            aria-busy={pending}
            onClick={onConfirm}
            className="inline-flex h-[42px] w-full items-center justify-center gap-1.5 rounded-full bg-tomato px-5 text-[14px] font-bold text-white shadow-[0_4px_0_rgba(163,32,22,0.35)] transition-colors hover:bg-status-alpha-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5 active:shadow-[0_2px_0_rgba(163,32,22,0.35)] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {pending ? (
              <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
            <span>{pending ? 'Menghapus…' : 'Hapus'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}

export default function HolidaysPage() {
  const [year, setYear] = useState(() => String(CURRENT_YEAR));
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [listError, setListError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  const toastTimer = useRef(null);
  const dateInputRef = useRef(null);
  const formCardRef = useRef(null);
  const tbodyRef = useRef(null);
  const focusDateRef = useRef(false);

  const showToast = useCallback((message) => {
    window.clearTimeout(toastTimer.current);
    setToastMsg(message);
    toastTimer.current = window.setTimeout(() => setToastMsg(''), 4000);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const { data: holidaysRes, isLoading, isError, error: loadError, refetch } = useQuery({
    queryKey: ['admin', 'holidays', year],
    queryFn: () => api(`/admin/holidays?year=${year}`),
  });

  const rawHolidays = Array.isArray(holidaysRes?.data)
    ? holidaysRes.data
    : holidaysRes?.data?.holidays || [];

  // PRD 7.8: tanggal mendatang di atas (urut menaik), tanggal lampau redup di bawah (urut menurun)
  const todayStr = todayKey();
  const holidays = [...rawHolidays].sort((a, b) => {
    const aDate = String(a.tanggal || '').slice(0, 10);
    const bDate = String(b.tanggal || '').slice(0, 10);
    const aPast = aDate < todayStr;
    const bPast = bDate < todayStr;
    if (aPast !== bPast) return aPast ? 1 : -1;
    if (!aPast) return aDate.localeCompare(bDate);
    return bDate.localeCompare(aDate);
  });

  const editMode = editingId !== null;

  // Stitch (26): peringatan "Tanggal ini sudah punya absen karyawan" muncul di dalam form
  // sebelum menyimpan, jadi jumlah absen dicek langsung dari server saat tanggal diisi.
  const impactDate = isValidDateOnly(form.tanggal) ? form.tanggal : '';
  const { data: impactRes } = useQuery({
    queryKey: ['admin', 'holiday-impact', impactDate],
    queryFn: () => api(`/admin/holidays/impact?tanggal=${impactDate}`),
    enabled: Boolean(impactDate),
    staleTime: 30_000,
    retry: false,
  });
  const impactCount = Number(impactRes?.data?.jumlah_absen_ada || 0);
  const showAbsenWarning = impactCount > 0;

  // Stitch (24): dropdown berisi tahun di sekitar tahun berjalan. Tahun yang sedang
  // dipilih selalu ikut ditampilkan walau di luar rentang (mis. setelah menyimpan 2027).
  const yearOptions = (() => {
    const base = Number(String(year).slice(0, 4)) || CURRENT_YEAR;
    const years = new Set([CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1, base]);
    return [...years].sort((a, b) => a - b);
  })();

  const saveMut = useMutation({
    mutationFn: (payload) =>
      editingId !== null
        ? api(`/admin/holidays/${editingId}`, { method: 'PUT', body: payload })
        : api('/admin/holidays', { method: 'POST', body: payload }),
    meta: { invalidates: [['admin', 'holidays'], ['admin', 'dashboard'], ['admin', 'rekap']] },
    onSuccess: () => {
      const wasEditing = editingId !== null;
      const savedYear = String(form.tanggal).slice(0, 4);

      setForm(EMPTY_FORM);
      setEditingId(null);
      setFieldErrors({});
      setFormError('');
      if (savedYear && savedYear !== year) setYear(savedYear);
      showToast(
        wasEditing ? 'Hari libur berhasil diperbarui' : 'Hari libur baru berhasil ditambahkan'
      );
    },
    onError: (error) => {
      const message = error?.message || 'Hari libur gagal disimpan. Coba lagi.';
      if (error?.status === 409) {
        setFieldErrors((current) => ({ ...current, tanggal: message }));
        return;
      }
      if (error?.status === 422) {
        const field = error?.data?.errors?.[0]?.field;
        if (field === 'tanggal' || field === 'nama' || field === 'catatan') {
          setFieldErrors((current) => ({ ...current, [field]: message }));
          return;
        }
      }
      setFormError(message);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api(`/admin/holidays/${id}`, { method: 'DELETE' }),
    meta: { invalidates: [['admin', 'holidays'], ['admin', 'dashboard'], ['admin', 'rekap']] },
    onSuccess: () => {
      const wasEditing = editingId !== null && deleteTarget && Number(deleteTarget.id) === editingId;
      setDeleteTarget(null);
      setListError('');
      if (wasEditing) {
        setForm(EMPTY_FORM);
        setEditingId(null);
        setFieldErrors({});
        setFormError('');
      }
      showToast('Hari libur berhasil dihapus');
    },
    onError: (error) => {
      setDeleteTarget(null);
      setListError(error?.message || 'Hari libur gagal dihapus. Coba lagi.');
    },
  });

  useRowAnimation(tbodyRef, {
    selector: 'tr[data-anim-id]',
    direction: 'top',
    deps: [holidays],
    resetKey: year,
    enabled: !isLoading,
  });

  useEffect(() => {
    if (!focusDateRef.current) return;
    focusDateRef.current = false;
    dateInputRef.current?.focus();
  }, [editingId]);

  const scrollToForm = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.requestAnimationFrame(() => {
        formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const updateField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const startEdit = (holiday) => {
    setForm({
      tanggal: String(holiday.tanggal).slice(0, 10),
      nama: holiday.nama ?? '',
      catatan: holiday.catatan ?? '',
    });
    setEditingId(Number(holiday.id));
    setFieldErrors({});
    setFormError('');
    setListError('');
    focusDateRef.current = true;
    scrollToForm();
  };

  const cancelEdit = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setFieldErrors({});
    setFormError('');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (saveMut.isPending) return;

    const errors = validateForm(form);
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;

    saveMut.mutate({
      tanggal: form.tanggal,
      nama: form.nama.trim(),
      catatan: form.catatan.trim(),
    });
  };

  const renderBody = () => {
    if (isLoading) return <HolidaysSkeleton />;

    if (isError) {
      return (
        <section
          role="alert"
          className="rounded-3xl border border-border bg-surface p-6 shadow-[0_8px_0_rgba(14,26,68,0.10)]"
        >
          <div className="flex items-center gap-2 text-base font-extrabold text-status-alpha-text">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            Gagal memuat hari libur
          </div>
          <p className="mt-2 text-sm font-bold leading-relaxed text-status-alpha-text">
            {loadError?.message ||
              'Daftar hari libur tidak dapat diambil. Periksa koneksi lalu coba lagi.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-extrabold text-white shadow-[0_4px_0_rgba(14,26,68,0.22)] transition-colors hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Coba Lagi
          </button>
        </section>
      );
    }

    return (
      <div className="flex w-full flex-col gap-6 md:gap-7">
        {/* Daftar hari libur */}
        <section className="w-full">
          <div className="flex flex-col rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-6">
            <div className="flex flex-col justify-between gap-4 pb-4 sm:flex-row sm:items-center">
              <h2 className="font-display text-[22px] font-extrabold leading-tight text-ink">
                Daftar hari libur
              </h2>
              <div className="flex flex-col items-stretch gap-3 self-stretch sm:flex-row sm:items-center sm:self-auto">
                <div className="relative inline-flex items-center">
                  <label htmlFor="holiday-year" className="sr-only">
                    Pilih tahun
                  </label>
                  <select
                    id="holiday-year"
                    value={year}
                    onChange={(event) => setYear(event.target.value)}
                    className="h-10 w-full appearance-none rounded-2xl border-2 border-border bg-surface pl-3.5 pr-9 text-[14px] font-bold tabular-nums text-ink outline-none transition-colors hover:border-border-strong focus:border-ink focus:ring-4 focus:ring-sky/20 sm:w-[110px]"
                  >
                    {yearOptions.map((option) => (
                      <option key={option} value={String(option)}>
                        {option}
                      </option>
                    ))}
                  </select>
                  <svg
                    className="pointer-events-none absolute right-2.5 h-[18px] w-[18px] text-ink-soft"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </div>
              </div>
            </div>

            {listError && (
              <p
                role="alert"
                className="mt-3 flex items-start gap-1.5 text-[13px] font-bold leading-snug text-status-alpha-text"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">{listError}</span>
              </p>
            )}

            <div className="mt-3 w-full overflow-x-auto rounded-2xl border border-border">
              <table className="w-full min-w-[680px] border-collapse text-left">
                <caption className="sr-only">
                  Daftar hari libur tahun {year} beserta tanggal, hari, nama, dan catatan
                </caption>
                <thead>
                  <tr className="h-12 whitespace-nowrap border-b border-border bg-surface-subtle">
                    <th
                      scope="col"
                      className="sticky left-0 z-20 border-r border-border bg-surface-subtle px-5 py-3 text-left text-[12px] font-bold uppercase tracking-[0.06em] text-ink-muted lg:static lg:z-auto lg:border-r-0"
                    >
                      TANGGAL
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3 text-left text-[12px] font-bold uppercase tracking-[0.06em] text-ink-muted"
                    >
                      HARI
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3 text-left text-[12px] font-bold uppercase tracking-[0.06em] text-ink-muted"
                    >
                      NAMA
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3 text-left text-[12px] font-bold uppercase tracking-[0.06em] text-ink-muted"
                    >
                      CATATAN
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3 text-center text-[12px] font-bold uppercase tracking-[0.06em] text-ink-muted"
                    >
                      AKSI
                    </th>
                  </tr>
                </thead>
                <tbody ref={tbodyRef} className="divide-y divide-border bg-surface">
                  {holidays.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-12">
                        <div className="flex flex-col items-center gap-3 text-center">
                          <span className="grid h-20 w-20 place-items-center rounded-full bg-sky-tint">
                            <CalendarOff className="h-8 w-8 text-ink" aria-hidden="true" />
                          </span>
                          <h3 className="font-display text-lg font-extrabold text-ink">
                            Belum ada hari libur
                          </h3>
                          <p className="max-w-[46ch] text-sm font-medium text-ink-muted">
                            Belum ada tanggal libur terdaftar di tahun {year}. Tambahkan lewat form
                            di bawah agar tanggal tersebut tidak dihitung Alpha.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    holidays.map((holiday) => {
                      const isEditing = editingId === Number(holiday.id);
                      const isPast = String(holiday.tanggal || '').slice(0, 10) < todayStr;

                      return (
                        <tr
                          key={holiday.id}
                          data-anim-id={holiday.id}
                          className={`whitespace-nowrap transition-colors ${
                            isEditing
                              ? 'bg-sky-tint/60'
                              : isPast
                                ? 'opacity-55 hover:bg-surface-subtle/50'
                                : 'hover:bg-surface-subtle/50'
                          }`}
                        >
                          <td
                            className={`sticky left-0 z-10 px-5 py-4 text-left align-middle text-[15px] font-semibold tabular-nums text-ink lg:static lg:z-auto ${
                              isEditing
                                ? 'border-l-4 border-l-ink bg-sky-tint/60 pl-4'
                                : 'border-r border-border bg-surface lg:border-r-0 lg:bg-transparent'
                            }`}
                          >
                            {formatTanggal(holiday.tanggal)}
                          </td>
                          <td className="px-5 py-4 text-left align-middle text-[15px] font-medium text-ink-muted">
                            {namaHari(holiday.tanggal)}
                          </td>
                          <td className="max-w-[260px] truncate px-5 py-4 text-left align-middle text-[15px] font-semibold text-ink">
                            <span title={holiday.nama}>{holiday.nama}</span>
                          </td>
                          <td
                            className="max-w-[280px] truncate px-5 py-4 text-left align-middle text-[15px] font-medium text-ink-muted"
                            title={holiday.catatan || undefined}
                          >
                            {holiday.catatan ? holiday.catatan : '—'}
                          </td>
                          <td className="px-5 py-4 text-center align-middle">
                            <div className="inline-flex items-center justify-center gap-2">
                              {isEditing ? (
                                <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3 text-[13px] font-bold text-white shadow-[0_2px_0_rgba(14,26,68,0.22)]">
                                  <Pencil className="h-[15px] w-[15px]" aria-hidden="true" />
                                  <span>Sedang diubah</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => startEdit(holiday)}
                                  aria-label={`Ubah ${holiday.nama}`}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 text-[14px] font-bold text-ink shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-colors hover:bg-surface-subtle hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5"
                                >
                                  <Pencil className="h-[15px] w-[15px]" aria-hidden="true" />
                                  <span>Ubah</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(holiday)}
                                aria-label={`Hapus ${holiday.nama}`}
                                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-status-alpha-bg bg-status-alpha-bg/50 px-3 text-[14px] font-bold text-status-alpha-text shadow-[0_2px_0_rgba(163,32,22,0.15)] transition-colors hover:bg-status-alpha-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5"
                              >
                                <Trash2 className="h-[15px] w-[15px]" aria-hidden="true" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-surface-tint bg-sky-tint p-3.5">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-status-izin-text" aria-hidden="true" />
              <p className="text-[13px] font-medium leading-relaxed text-status-izin-text">
                Tanggal libur tidak dihitung Alpha dan karyawan tidak bisa scan di tanggal itu,
                kecuali ada pengecualian{' '}
                <strong className="font-bold">&ldquo;Masuk&rdquo;</strong> per orang di menu detail
                masing-masing user.
              </p>
            </div>
          </div>
        </section>

        {/* Form tambah / ubah hari libur */}
        <section className="w-full">
          <div
            ref={formCardRef}
            className="flex scroll-mt-24 flex-col gap-6 rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-6"
          >
            <div className="flex flex-col gap-1 pb-4">
              <h3 className="font-display text-[22px] font-extrabold leading-tight text-ink">
                {editMode ? 'Ubah hari libur' : 'Tambah hari libur'}
              </h3>
              <p className="text-[14px] font-medium leading-relaxed text-ink-muted">
                {editMode
                  ? 'Perbarui informasi hari libur dalam sistem kalender kerja.'
                  : 'Daftarkan tanggal libur baru ke dalam sistem kalender kerja.'}
              </p>
            </div>

            {formError && (
              <p
                role="alert"
                className="flex items-start gap-1.5 text-[13px] font-bold leading-snug text-status-alpha-text"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">{formError}</span>
              </p>
            )}

            <form className="flex flex-col gap-5" onSubmit={handleSubmit} noValidate>
              <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-3">
                <Field
                  id="holiday-date"
                  label="Tanggal"
                  required
                  error={fieldErrors.tanggal}
                >
                  <div className="relative flex items-center">
                    <input
                      ref={dateInputRef}
                      id="holiday-date"
                      name="tanggal"
                      type="date"
                      max="2999-12-31"
                      value={form.tanggal}
                      onChange={(event) => updateField('tanggal', event.target.value)}
                      aria-invalid={Boolean(fieldErrors.tanggal)}
                      aria-describedby={
                        fieldErrors.tanggal ? 'holiday-date-error' : 'holiday-date-hint'
                      }
                      className={`${INPUT_CLASS} pr-11 tabular-nums ${
                        fieldErrors.tanggal
                          ? 'border-tomato focus:border-tomato focus:ring-tomato/15'
                          : ''
                      }`}
                    />
                    <svg
                      className="pointer-events-none absolute right-3 h-5 w-5 text-ink-muted"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="3" y="4" width="18" height="18" rx="3" />
                      <path d="M8 2v4M16 2v4M3 10h18" />
                    </svg>
                  </div>
                  {!fieldErrors.tanggal && (
                    <p
                      id="holiday-date-hint"
                      className="text-[12px] font-medium leading-snug text-ink-muted"
                    >
                      Satu tanggal hanya bisa didaftarkan satu kali.
                    </p>
                  )}
                </Field>

                <Field id="holiday-name" label="Nama" required error={fieldErrors.nama}>
                  <input
                    id="holiday-name"
                    name="nama"
                    type="text"
                    maxLength={120}
                    autoComplete="off"
                    value={form.nama}
                    onChange={(event) => updateField('nama', event.target.value)}
                    placeholder="Contoh: Natal"
                    aria-invalid={Boolean(fieldErrors.nama)}
                    aria-describedby={fieldErrors.nama ? 'holiday-name-error' : undefined}
                    className={`${INPUT_CLASS} ${
                      fieldErrors.nama ? 'border-tomato focus:border-tomato focus:ring-tomato/15' : ''
                    }`}
                  />
                </Field>

                <Field
                  id="holiday-note"
                  label="Catatan"
                  error={fieldErrors.catatan}
                  action={
                    <span className="text-[12px] font-medium text-ink-muted">Opsional</span>
                  }
                >
                  <input
                    id="holiday-note"
                    name="catatan"
                    type="text"
                    maxLength={255}
                    autoComplete="off"
                    value={form.catatan}
                    onChange={(event) => updateField('catatan', event.target.value)}
                    placeholder="Opsional"
                    aria-invalid={Boolean(fieldErrors.catatan)}
                    aria-describedby={fieldErrors.catatan ? 'holiday-note-error' : undefined}
                    className={`${INPUT_CLASS} ${
                      fieldErrors.catatan
                        ? 'border-tomato focus:border-tomato focus:ring-tomato/15'
                        : ''
                    }`}
                  />
                </Field>
              </div>

              {showAbsenWarning && (
                <div className="flex items-start gap-3 rounded-2xl border-2 border-saffron bg-status-terlambat-bg p-3.5 text-status-terlambat-text shadow-sm">
                  <AlertTriangle
                    className="mt-0.5 h-5 w-5 shrink-0 text-saffron"
                    aria-hidden="true"
                  />
                  <p className="text-[13px] font-medium leading-relaxed text-status-terlambat-text">
                    Tanggal ini sudah punya absen karyawan (
                    <strong className="font-bold">{impactCount} absen tercatat</strong>). Absen yang
                    sudah ada tidak dihapus dan tetap ditampilkan dengan statusnya. Karyawan yang
                    tidak absen di tanggal ini akan dihitung{' '}
                    <strong className="font-bold">Libur</strong>, bukan Alpha.
                  </p>
                </div>
              )}

              <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-end">
                <button
                  type="button"
                  disabled={saveMut.isPending}
                  onClick={cancelEdit}
                  className="inline-flex h-12 w-full items-center justify-center rounded-full border border-border-strong bg-surface px-5 text-[14px] font-bold text-ink shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saveMut.isPending}
                  aria-busy={saveMut.isPending}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ink px-6 text-[14px] font-bold tracking-tight text-white shadow-[0_4px_0_rgba(14,26,68,0.22)] transition-colors hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.22)] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                >
                  {saveMut.isPending ? (
                    <Loader2 className="h-[20px] w-[20px] animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="h-[20px] w-[20px]" aria-hidden="true" />
                  )}
                  <span>
                    {saveMut.isPending
                      ? 'Menyimpan…'
                      : editMode
                        ? 'Simpan perubahan'
                        : showAbsenWarning
                          ? 'Tetap simpan'
                          : 'Simpan'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </section>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6 md:gap-7">
      {renderBody()}

      <ConfirmDeleteDialog
        target={deleteTarget}
        pending={deleteMut.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteMut.mutate(deleteTarget.id)}
      />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed left-4 right-4 top-[76px] z-[80] flex items-start gap-3 rounded-2xl border-2 border-border-strong bg-surface p-4 text-ink shadow-[0_24px_48px_-24px_rgba(14,26,68,0.35)] sm:left-auto sm:right-6 sm:top-6 sm:max-w-[360px] motion-safe:animate-[toast-in_180ms_ease-out]"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-status-hadir-bg text-status-hadir-text">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="min-w-0 flex-1 pt-1 text-sm font-extrabold leading-tight">{toastMsg}</p>
          <button
            type="button"
            onClick={() => setToastMsg('')}
            aria-label="Tutup notifikasi"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky"
          >
            <X className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
