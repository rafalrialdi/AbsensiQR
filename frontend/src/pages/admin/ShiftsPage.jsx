import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Info,
  Loader2,
  Pencil,
  RefreshCw,
  Save,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useRowAnimation } from '../../hooks/useRowAnimation';

const INPUT_CLASS =
  'h-[52px] w-full rounded-2xl border-2 border-border bg-surface px-4 text-base font-medium text-ink outline-none transition-colors placeholder:font-medium placeholder:text-ink-muted hover:border-border-strong focus:border-ink focus:ring-4 focus:ring-sky/20';

const EMPTY_FORM = {
  nama: '',
  jam_masuk: '08:00',
  jam_pulang: '17:00',
  toleransi_menit: '10',
};

function formatTime(value) {
  return typeof value === 'string' && value.length >= 5 ? value.slice(0, 5) : '—';
}

function Field({ id, label, required = false, error, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-bold text-ink">
        {label}
        {required && (
          <span className="ml-1 text-tomato" aria-hidden="true">
            *
          </span>
        )}
      </label>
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

function ShiftsSkeleton() {
  return (
    <div className="flex flex-col gap-6 md:gap-7" role="status" aria-label="Memuat data shift">
      <div className="rounded-3xl border border-border bg-surface p-6 shadow-[0_8px_0_rgba(14,26,68,0.10)]">
        <span className="skeleton h-7 w-40 rounded-full" />
        <div className="mt-6 flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <span key={index} className="skeleton h-12 w-full rounded-2xl" />
          ))}
        </div>
      </div>
      <div className="rounded-3xl border border-border bg-surface p-6 shadow-[0_8px_0_rgba(14,26,68,0.10)]">
        <span className="skeleton h-7 w-48 rounded-full" />
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <span key={index} className="skeleton h-[52px] w-full rounded-2xl" />
          ))}
        </div>
        <span className="skeleton mt-6 h-12 w-full rounded-full md:ml-auto md:w-[220px]" />
      </div>
    </div>
  );
}

function validateForm(values) {
  const errors = {};
  const nama = values.nama.trim();

  if (!nama) errors.nama = 'Nama shift wajib diisi.';
  else if (nama.length > 60) errors.nama = 'Nama shift maksimal 60 karakter.';

  if (!/^\d{2}:\d{2}$/.test(values.jam_masuk)) errors.jam_masuk = 'Jam masuk wajib diisi.';
  if (!/^\d{2}:\d{2}$/.test(values.jam_pulang)) errors.jam_pulang = 'Jam pulang wajib diisi.';

  const toleransi = Number(values.toleransi_menit);
  if (
    values.toleransi_menit === '' ||
    !Number.isInteger(toleransi) ||
    toleransi < 0 ||
    toleransi > 120
  ) {
    errors.toleransi_menit = 'Toleransi harus bilangan bulat 0–120 menit.';
  }

  return errors;
}

export default function ShiftsPage() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [listError, setListError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const toastTimer = useRef(null);
  const nameInputRef = useRef(null);
  const formCardRef = useRef(null);
  const tbodyRef = useRef(null);
  const focusNameRef = useRef(false);

  const showToast = useCallback((message) => {
    window.clearTimeout(toastTimer.current);
    setToastMsg(message);
    toastTimer.current = window.setTimeout(() => setToastMsg(''), 4000);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const {
    data: shiftsRes,
    isLoading,
    isError,
    error: loadError,
    refetch,
  } = useQuery({
    queryKey: ['admin', 'shifts'],
    queryFn: () => api('/admin/shifts'),
  });

  const shifts = shiftsRes?.data?.shifts || [];
  const editMode = editingId !== null;

  const saveMut = useMutation({
    mutationFn: (payload) =>
      editingId !== null
        ? api(`/admin/shifts/${editingId}`, { method: 'PUT', body: payload })
        : api('/admin/shifts', { method: 'POST', body: payload }),
    meta: { invalidates: [['admin', 'shifts'], ['admin', 'dashboard'], ['admin', 'users']] },
    onSuccess: () => {
      const wasEditing = editingId !== null;
      setForm(EMPTY_FORM);
      setEditingId(null);
      setFieldErrors({});
      setFormError('');
      showToast(wasEditing ? 'Shift berhasil diperbarui' : 'Shift baru berhasil ditambahkan');
    },
    onError: (error) => {
      const message = error?.message || 'Shift gagal disimpan. Coba lagi.';
      if (error?.status === 409) {
        setFieldErrors((current) => ({ ...current, nama: message }));
        return;
      }
      setFormError(message);
    },
  });

  const toggleMut = useMutation({
    mutationFn: (id) => api(`/admin/shifts/${id}/toggle`, { method: 'PUT' }),
    meta: { invalidates: [['admin', 'shifts'], ['admin', 'dashboard'], ['admin', 'users']] },
  });

  useRowAnimation(tbodyRef, {
    selector: 'tr[data-anim-id]',
    direction: 'top',
    deps: [shifts],
    resetKey: 'shifts',
    enabled: !isLoading,
  });

  useEffect(() => {
    if (!focusNameRef.current) return;
    focusNameRef.current = false;
    nameInputRef.current?.focus();
  }, [editingId]);

  const updateField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const startEdit = (shift) => {
    setForm({
      nama: shift.nama ?? '',
      jam_masuk: formatTime(shift.jam_masuk) === '—' ? '08:00' : formatTime(shift.jam_masuk),
      jam_pulang: formatTime(shift.jam_pulang) === '—' ? '17:00' : formatTime(shift.jam_pulang),
      toleransi_menit: String(shift.toleransi_menit ?? 10),
    });
    setEditingId(Number(shift.id));
    setFieldErrors({});
    setFormError('');
    setListError('');
    focusNameRef.current = true;

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.requestAnimationFrame(() => {
        formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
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
      nama: form.nama.trim(),
      jam_masuk: form.jam_masuk,
      jam_pulang: form.jam_pulang,
      toleransi_menit: Number(form.toleransi_menit),
    });
  };

  const [confirmDisableShift, setConfirmDisableShift] = useState(null);

  const executeToggle = (shift) => {
    if (toggleMut.isPending) return;
    setListError('');
    toggleMut.mutate(shift.id, {
      onSuccess: () => {
        setConfirmDisableShift(null);
        showToast(
          `Shift ${shift.nama} ${shift.aktif ? 'berhasil dinonaktifkan' : 'berhasil diaktifkan kembali'}`
        );
      },
      onError: (error) => {
        setConfirmDisableShift(null);
        setListError(error?.message || 'Status shift gagal diubah. Coba lagi.');
      },
    });
  };

  const handleToggle = (shift) => {
    if (toggleMut.isPending) return;
    if (shift.aktif) {
      setConfirmDisableShift(shift);
      return;
    }
    executeToggle(shift);
  };

  const renderBody = () => {
    if (isLoading) return <ShiftsSkeleton />;

    if (isError) {
      return (
        <section
          role="alert"
          className="rounded-3xl border border-border bg-surface p-6 shadow-[0_8px_0_rgba(14,26,68,0.10)]"
        >
          <div className="flex items-center gap-2 text-base font-extrabold text-status-alpha-text">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            Gagal memuat data shift
          </div>
          <p className="mt-2 text-sm font-bold leading-relaxed text-status-alpha-text">
            {loadError?.message ||
              'Daftar shift tidak dapat diambil. Periksa koneksi lalu coba lagi.'}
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

    const pendingToggleId = toggleMut.isPending ? toggleMut.variables : null;

    return (
      <div className="flex w-full flex-col gap-6 md:gap-7">
        {/* Daftar shift */}
        <section className="flex w-full flex-col gap-4">
          <div className="flex flex-col rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-subtle pb-5">
              <h2 className="font-display text-[22px] font-extrabold leading-tight text-ink">
                Daftar shift
              </h2>
            </div>

            {listError && (
              <p
                role="alert"
                className="mt-4 flex items-start gap-1.5 text-[13px] font-bold leading-snug text-status-alpha-text"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">{listError}</span>
              </p>
            )}

            <div className="mt-3 w-full overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left">
                <caption className="sr-only">
                  Daftar shift kerja beserta jam masuk, jam pulang, toleransi, dan status aktifnya
                </caption>
                <thead>
                  <tr className="whitespace-nowrap bg-surface-subtle">
                    <th
                      scope="col"
                      className="sticky left-0 z-20 border-r border-border bg-surface-subtle px-4 py-3 text-center text-[12px] font-bold uppercase tracking-[0.06em] text-ink-muted lg:static lg:z-auto lg:border-r-0"
                    >
                      NAMA
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-center text-[12px] font-bold uppercase tracking-[0.06em] text-ink-muted"
                    >
                      JAM MASUK
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-center text-[12px] font-bold uppercase tracking-[0.06em] text-ink-muted"
                    >
                      JAM PULANG
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-center text-[12px] font-bold uppercase tracking-[0.06em] text-ink-muted"
                    >
                      TOLERANSI
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-center text-[12px] font-bold uppercase tracking-[0.06em] text-ink-muted"
                    >
                      STATUS
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-center text-[12px] font-bold uppercase tracking-[0.06em] text-ink-muted"
                    >
                      AKSI
                    </th>
                  </tr>
                </thead>
                <tbody ref={tbodyRef} className="divide-y divide-surface-subtle/70">
                  {shifts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12">
                        <div className="flex flex-col items-center gap-3 text-center">
                          <span className="grid h-20 w-20 place-items-center rounded-full bg-sky-tint">
                            <Info className="h-8 w-8 text-ink" aria-hidden="true" />
                          </span>
                          <h3 className="font-display text-lg font-extrabold text-ink">
                            Belum ada shift kerja
                          </h3>
                          <p className="max-w-[42ch] text-sm font-medium text-ink-muted">
                            Tambahkan pola jadwal pertama agar status Hadir dan Terlambat bisa
                            dihitung.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    shifts.map((shift) => {
                      const isEditing = editingId === Number(shift.id);
                      const isToggling = pendingToggleId === shift.id;

                      return (
                        <tr
                          key={shift.id}
                          data-anim-id={shift.id}
                          className={`h-[56px] whitespace-nowrap transition-colors ${
                            isEditing
                              ? 'bg-sky-tint'
                              : shift.aktif
                                ? 'hover:bg-surface-subtle/40'
                                : 'hover:bg-surface-subtle/30'
                          }`}
                        >
                          <td
                            className={`sticky left-0 z-10 px-4 py-3 text-center align-middle lg:static lg:z-auto ${
                              isEditing
                                ? 'border-l-4 border-l-sky bg-sky-tint lg:bg-transparent'
                                : 'border-r border-border bg-surface lg:border-r-0 lg:bg-transparent'
                            }`}
                          >
                            <div className="flex items-center justify-center gap-2">
                              <span
                                title={shift.nama}
                                className={`block max-w-[168px] truncate text-[15px] font-bold sm:max-w-[220px] lg:max-w-none ${
                                  shift.aktif || isEditing ? 'text-ink' : 'text-ink opacity-55'
                                }`}
                              >
                                {shift.nama}
                              </span>
                              {isEditing && (
                                <span className="rounded-full bg-sky px-1.5 py-0.5 text-[10px] font-extrabold uppercase leading-none tracking-wider text-ink">
                                  Dipilih
                                </span>
                              )}
                            </div>
                          </td>
                          <td
                            className={`px-4 py-3 text-center align-middle text-[14px] font-semibold tabular-nums text-ink ${
                              shift.aktif || isEditing ? '' : 'opacity-55'
                            }`}
                          >
                            {formatTime(shift.jam_masuk)}
                          </td>
                          <td
                            className={`px-4 py-3 text-center align-middle text-[14px] font-semibold tabular-nums text-ink ${
                              shift.aktif || isEditing ? '' : 'opacity-55'
                            }`}
                          >
                            {formatTime(shift.jam_pulang)}
                          </td>
                          <td
                            className={`px-4 py-3 text-center align-middle text-[14px] font-semibold tabular-nums text-ink ${
                              shift.aktif || isEditing ? '' : 'opacity-55'
                            }`}
                          >
                            {shift.toleransi_menit} menit
                          </td>
                          <td className="px-4 py-3 text-center align-middle">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={Boolean(shift.aktif)}
                              aria-label={`Status shift ${shift.nama}: ${
                                shift.aktif ? 'aktif' : 'nonaktif'
                              }`}
                              disabled={isToggling}
                              onClick={() => handleToggle(shift)}
                              className="inline-flex items-center gap-2 rounded-full py-2 pr-1 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <span
                                className={`flex h-5 w-10 items-center rounded-full p-0.5 shadow-inner transition-colors ${
                                  shift.aktif ? 'justify-end bg-ink' : 'justify-start bg-border'
                                }`}
                              >
                                {isToggling ? (
                                  <Loader2
                                    className="h-3.5 w-3.5 animate-spin text-ink-muted"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <span className="h-4 w-4 rounded-full bg-surface shadow-[0_2px_4px_rgba(0,0,0,0.2)]" />
                                )}
                              </span>
                              <span
                                className={`text-[12px] font-bold ${
                                  shift.aktif ? 'text-status-hadir-text' : 'text-ink-muted'
                                }`}
                              >
                                {shift.aktif ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </button>
                          </td>
                          <td className="px-4 py-3 text-center align-middle">
                            {isEditing ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-[12px] font-bold text-white shadow-[0_2px_0_rgba(14,26,68,0.22)]">
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Sedang Diedit</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => startEdit(shift)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-border-strong px-3.5 py-1.5 text-[12px] font-bold text-ink shadow-[0_2px_0_rgba(14,26,68,0.06)] transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-border bg-surface-subtle p-3.5">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky" aria-hidden="true" />
              <p className="text-[14px] font-normal leading-relaxed text-ink-soft">
                <strong className="font-bold text-ink">Catatan Sistem:</strong> Shift tidak dihapus
                agar rekap lama tetap utuh. Nonaktifkan untuk menyembunyikannya dari pilihan
                pendaftaran absensi karyawan.
              </p>
            </div>
          </div>
        </section>

        {/* Form tambah / ubah shift */}
        <section className="w-full">
          <div
            ref={formCardRef}
            className="flex scroll-mt-24 flex-col gap-6 rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-6"
          >
            <div className="flex flex-col gap-1 border-b border-surface-subtle pb-4">
              <h3 className="font-display text-[22px] font-extrabold leading-tight text-ink">
                {editMode ? 'Ubah shift' : 'Tambah shift'}
              </h3>
              <p className="text-[14px] font-normal leading-[1.5] text-ink-muted">
                {editMode
                  ? 'Edit pola jadwal kerja yang dipilih.'
                  : 'Buat pola jadwal kerja baru.'}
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
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Field
                  id="shift-name"
                  label="Nama Shift"
                  required
                  error={fieldErrors.nama}
                >
                  <input
                    ref={nameInputRef}
                    id="shift-name"
                    name="nama"
                    type="text"
                    maxLength={60}
                    autoComplete="off"
                    value={form.nama}
                    onChange={(event) => updateField('nama', event.target.value)}
                    placeholder="Contoh: Pagi"
                    aria-invalid={Boolean(fieldErrors.nama)}
                    aria-describedby={fieldErrors.nama ? 'shift-name-error' : undefined}
                    className={`${INPUT_CLASS} ${
                      fieldErrors.nama ? 'border-tomato focus:border-tomato focus:ring-tomato/15' : ''
                    }`}
                  />
                </Field>

                <Field
                  id="shift-time-in"
                  label="Jam Masuk"
                  required
                  error={fieldErrors.jam_masuk}
                >
                  <input
                    id="shift-time-in"
                    name="jam_masuk"
                    type="time"
                    value={form.jam_masuk}
                    onChange={(event) => updateField('jam_masuk', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.jam_masuk)}
                    aria-describedby={fieldErrors.jam_masuk ? 'shift-time-in-error' : undefined}
                    className={`${INPUT_CLASS} tabular-nums ${
                      fieldErrors.jam_masuk
                        ? 'border-tomato focus:border-tomato focus:ring-tomato/15'
                        : ''
                    }`}
                  />
                </Field>

                <Field
                  id="shift-time-out"
                  label="Jam Pulang"
                  required
                  error={fieldErrors.jam_pulang}
                >
                  <input
                    id="shift-time-out"
                    name="jam_pulang"
                    type="time"
                    value={form.jam_pulang}
                    onChange={(event) => updateField('jam_pulang', event.target.value)}
                    aria-invalid={Boolean(fieldErrors.jam_pulang)}
                    aria-describedby={fieldErrors.jam_pulang ? 'shift-time-out-error' : undefined}
                    className={`${INPUT_CLASS} tabular-nums ${
                      fieldErrors.jam_pulang
                        ? 'border-tomato focus:border-tomato focus:ring-tomato/15'
                        : ''
                    }`}
                  />
                </Field>

                <Field
                  id="shift-tolerance"
                  label={editMode ? 'Toleransi (menit)' : 'Toleransi Keterlambatan'}
                  required
                  error={fieldErrors.toleransi_menit}
                >
                  {editMode ? (
                    <input
                      id="shift-tolerance"
                      name="toleransi_menit"
                      type="number"
                      min={0}
                      max={120}
                      step={1}
                      inputMode="numeric"
                      value={form.toleransi_menit}
                      onChange={(event) => updateField('toleransi_menit', event.target.value)}
                      aria-invalid={Boolean(fieldErrors.toleransi_menit)}
                      aria-describedby={
                        fieldErrors.toleransi_menit ? 'shift-tolerance-error' : undefined
                      }
                      className={`${INPUT_CLASS} tabular-nums ${
                        fieldErrors.toleransi_menit
                          ? 'border-tomato focus:border-tomato focus:ring-tomato/15'
                          : ''
                      }`}
                    />
                  ) : (
                    <div className="relative flex items-center">
                      <input
                        id="shift-tolerance"
                        name="toleransi_menit"
                        type="number"
                        min={0}
                        max={120}
                        step={1}
                        inputMode="numeric"
                        value={form.toleransi_menit}
                        onChange={(event) => updateField('toleransi_menit', event.target.value)}
                        placeholder="10"
                        aria-invalid={Boolean(fieldErrors.toleransi_menit)}
                        aria-describedby={
                          fieldErrors.toleransi_menit ? 'shift-tolerance-error' : undefined
                        }
                        className={`${INPUT_CLASS} pr-20 tabular-nums ${
                          fieldErrors.toleransi_menit
                            ? 'border-tomato focus:border-tomato focus:ring-tomato/15'
                            : ''
                        }`}
                      />
                      <span className="pointer-events-none absolute right-3 select-none rounded-xl bg-surface-subtle px-2 py-1 text-[12px] font-bold text-ink-muted">
                        menit
                      </span>
                    </div>
                  )}
                </Field>
              </div>

              {editMode ? (
                <>
                  <div className="flex flex-col gap-2 border-t border-border pt-3 text-[12px] leading-[1.4] text-ink-muted md:flex-row md:items-center md:justify-between">
                    <span>
                      * Jika jam pulang lebih kecil dari jam masuk, shift melewati tengah malam.
                    </span>
                  </div>

                  <div className="flex items-start gap-2.5 rounded-2xl border border-border bg-surface-subtle p-3">
                    <AlertTriangle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-sky" aria-hidden="true" />
                    <p className="text-[12px] font-medium leading-[1.45] text-ink-soft">
                      Perubahan jam berlaku untuk absen berikutnya. Status absen yang sudah tercatat
                      tidak berubah.
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 border-t border-surface-subtle pt-3 sm:flex-row sm:items-center sm:justify-end">
                    <button
                      type="button"
                      disabled={saveMut.isPending}
                      onClick={cancelEdit}
                      className="inline-flex h-[46px] w-full items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface px-6 text-[14px] font-bold text-ink shadow-[0_2px_0_rgba(14,26,68,0.06)] transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={saveMut.isPending}
                      aria-busy={saveMut.isPending}
                      className="inline-flex h-[46px] w-full items-center justify-center gap-1.5 rounded-full bg-ink px-6 text-[14px] font-bold tracking-tight text-white shadow-[0_4px_0_rgba(14,26,68,0.22)] transition-colors hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-[2px] active:shadow-[0_2px_0_rgba(14,26,68,0.22)] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    >
                      {saveMut.isPending ? (
                        <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
                      ) : (
                        <Check className="h-[18px] w-[18px]" aria-hidden="true" />
                      )}
                      <span>{saveMut.isPending ? 'Menyimpan…' : 'Simpan perubahan'}</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center justify-between gap-4 border-t border-surface-subtle pt-2 md:flex-row">
                  <p className="w-full text-left text-[13px] font-normal leading-[1.4] text-ink-muted md:w-auto">
                    * Scan sampai jam masuk + toleransi dihitung{' '}
                    <strong className="font-bold text-ink">Hadir</strong>, lewat dari itu otomatis
                    dihitung <strong className="font-bold text-ink">Terlambat</strong>.
                  </p>
                  <button
                    type="submit"
                    disabled={saveMut.isPending}
                    aria-busy={saveMut.isPending}
                    className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-bold tracking-tight text-white shadow-[0_4px_0_rgba(14,26,68,0.22)] transition-colors hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-[2px] active:shadow-[0_2px_0_rgba(14,26,68,0.22)] disabled:cursor-not-allowed disabled:opacity-60 md:w-[220px]"
                  >
                    {saveMut.isPending ? (
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="h-5 w-5" aria-hidden="true" />
                    )}
                    <span>{saveMut.isPending ? 'Menyimpan…' : 'Simpan Shift'}</span>
                  </button>
                </div>
              )}
            </form>
          </div>
        </section>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6 md:gap-7">
      {renderBody()}

      {confirmDisableShift && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-[75] flex items-center justify-center bg-ink/50 p-4 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi nonaktifkan shift"
            className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 shadow-[0_24px_48px_-24px_rgba(14,26,68,0.35)]"
          >
            <h3 className="font-display text-xl font-extrabold text-ink">
              Nonaktifkan Shift {confirmDisableShift.nama}?
            </h3>
            <p className="mt-2 text-sm font-medium leading-relaxed text-ink-soft">
              Shift yang dinonaktifkan tidak akan muncul pada pilihan shift baru. Riwayat absensi
              lama tetap aman.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={toggleMut.isPending}
                onClick={() => setConfirmDisableShift(null)}
                className="h-10 rounded-full border border-border-strong bg-surface px-4 text-sm font-bold text-ink hover:bg-surface-subtle cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={toggleMut.isPending}
                onClick={() => executeToggle(confirmDisableShift)}
                className="h-10 rounded-full bg-tomato px-5 text-sm font-extrabold text-white shadow-(--shadow-btn) hover:opacity-90 cursor-pointer"
              >
                {toggleMut.isPending ? 'Memproses...' : 'Ya, Nonaktifkan'}
              </button>
            </div>
          </div>
        </div>
      )}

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
