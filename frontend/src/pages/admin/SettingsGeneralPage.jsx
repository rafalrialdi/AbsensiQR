import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  Info,
  Loader2,
  LocateFixed,
  RefreshCw,
  Save,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';

// Stitch (28): zona waktu hanya 3 pilihan, sama dengan whitelist backend.
const TIMEZONES = [
  { value: 'Asia/Jakarta', label: 'Asia/Jakarta (WIB)', offset: 'UTC+07:00' },
  { value: 'Asia/Makassar', label: 'Asia/Makassar (WITA)', offset: 'UTC+08:00' },
  { value: 'Asia/Jayapura', label: 'Asia/Jayapura (WIT)', offset: 'UTC+09:00' },
];

const DEFAULT_FORM = {
  durasi_sesi_menit: '180',
  gps_accuracy_max_m: '100',
  foto_maks_mb: '5',
  nama_admin_chat: 'Admin AbsensiQR',
  zona_waktu: 'Asia/Jakarta',
};

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_MAX_MB = 2;

const INPUT_BASE =
  'h-[52px] w-full rounded-2xl border-2 bg-surface px-4 text-[15px] font-medium tabular-nums text-ink outline-none transition-colors placeholder:font-medium placeholder:text-ink-muted hover:border-border-strong focus:ring-4';

function inputClass(hasError, extra = '') {
  return `${INPUT_BASE} ${extra} ${
    hasError
      ? 'border-tomato focus:border-tomato focus:ring-tomato/15'
      : 'border-border focus:border-ink focus:ring-sky/15'
  }`;
}

function isIntegerInRange(raw, min, max) {
  const trimmed = String(raw).trim();
  if (!/^\d+$/.test(trimmed)) return false;
  const n = Number(trimmed);
  return n >= min && n <= max;
}

function validateForm(values) {
  const errors = {};
  const nama = values.nama_admin_chat.trim();

  if (!String(values.durasi_sesi_menit).trim()) {
    errors.durasi_sesi_menit = 'Durasi sesi wajib diisi.';
  } else if (!/^\d+$/.test(String(values.durasi_sesi_menit).trim())) {
    errors.durasi_sesi_menit = 'Durasi sesi harus berupa angka bulat.';
  } else if (!isIntegerInRange(values.durasi_sesi_menit, 15, 720)) {
    errors.durasi_sesi_menit = 'Isi antara 15 dan 720 menit.';
  }

  if (!String(values.gps_accuracy_max_m).trim()) {
    errors.gps_accuracy_max_m = 'Batas akurasi GPS wajib diisi.';
  } else if (!/^\d+$/.test(String(values.gps_accuracy_max_m).trim())) {
    errors.gps_accuracy_max_m = 'Batas akurasi GPS harus berupa angka bulat.';
  } else if (!isIntegerInRange(values.gps_accuracy_max_m, 10, 500)) {
    errors.gps_accuracy_max_m = 'Isi antara 10 dan 500 meter.';
  }

  if (!String(values.foto_maks_mb).trim()) {
    errors.foto_maks_mb = 'Ukuran foto wajib diisi.';
  } else if (!/^\d+$/.test(String(values.foto_maks_mb).trim())) {
    errors.foto_maks_mb = 'Ukuran foto harus berupa angka bulat.';
  } else if (!isIntegerInRange(values.foto_maks_mb, 1, 10)) {
    errors.foto_maks_mb = 'Isi antara 1 dan 10 MB.';
  }

  if (!nama) {
    errors.nama_admin_chat = 'Nama tidak boleh kosong.';
  } else if (nama.length > 40) {
    errors.nama_admin_chat = 'Nama maksimal 40 karakter.';
  }

  if (!TIMEZONES.some((item) => item.value === values.zona_waktu)) {
    errors.zona_waktu = 'Pilih salah satu zona waktu.';
  }

  return errors;
}

function toFormValues(raw) {
  return {
    durasi_sesi_menit: String(raw?.durasi_sesi_menit ?? DEFAULT_FORM.durasi_sesi_menit),
    gps_accuracy_max_m: String(raw?.gps_accuracy_max_m ?? DEFAULT_FORM.gps_accuracy_max_m),
    foto_maks_mb: String(raw?.foto_maks_mb ?? DEFAULT_FORM.foto_maks_mb),
    nama_admin_chat: String(raw?.nama_admin_chat ?? DEFAULT_FORM.nama_admin_chat),
    zona_waktu: String(raw?.zona_waktu ?? DEFAULT_FORM.zona_waktu),
  };
}

function FieldShell({ id, label, required = false, hint, hintIcon: HintIcon, error, children }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="flex items-center gap-1 text-[14px] font-extrabold text-ink">
        <span>{label}</span>
        {required && (
          <span className="font-bold text-tomato" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="flex items-start gap-1.5 text-[12px] font-bold leading-snug text-status-alpha-text"
        >
          <AlertTriangle className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{error}</span>
        </p>
      ) : hint ? (
        <p
          id={`${id}-hint`}
          className="flex items-start gap-1.5 text-[12px] font-medium leading-snug text-ink-muted"
        >
          <HintIcon className="mt-px h-4 w-4 shrink-0 text-sky" aria-hidden="true" />
          <span className="min-w-0 flex-1">{hint}</span>
        </p>
      ) : null}
    </div>
  );
}

function SuffixInput({ id, label, suffix, error, hint, hintIcon, ...props }) {
  return (
    <FieldShell id={id} label={label} required hint={hint} hintIcon={hintIcon} error={error}>
      <div className="relative flex items-center">
        <input
          id={id}
          name={id}
          type="number"
          inputMode="numeric"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={inputClass(Boolean(error), 'pr-24')}
          {...props}
        />
        <span
          className="pointer-events-none absolute right-3.5 select-none rounded-full border border-border bg-surface-subtle px-3 py-1.5 text-[12px] font-medium uppercase tracking-wider text-ink-soft"
          aria-hidden="true"
        >
          {suffix}
        </span>
      </div>
    </FieldShell>
  );
}

function SettingsSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-3xl flex-col gap-6"
      role="status"
      aria-label="Memuat pengaturan umum"
    >
      {[0, 1, 2].map((card) => (
        <div
          key={card}
          className="rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-7"
        >
          <span className="skeleton h-6 w-40 rounded-full" />
          <span className="skeleton mt-3 h-4 w-64 max-w-full rounded-full" />
          <div className="mt-6 flex flex-col gap-5">
            <span className="skeleton h-5 w-48 rounded-full" />
            <span className="skeleton h-[52px] w-full rounded-2xl" />
            {card !== 1 && (
              <>
                <span className="skeleton h-5 w-52 rounded-full" />
                <span className="skeleton h-[52px] w-full rounded-2xl" />
              </>
            )}
          </div>
        </div>
      ))}
      <span className="skeleton h-12 w-full rounded-full sm:ml-auto sm:w-[200px]" />
    </div>
  );
}

function formatDurasiHint(raw) {
  const trimmed = String(raw).trim();
  if (!/^\d+$/.test(trimmed)) return 'Sesi absen ditutup otomatis setelah durasi ini.';
  const menit = Number(trimmed);
  if (menit < 15 || menit > 720) return 'Sesi absen ditutup otomatis setelah durasi ini.';
  const jam = menit / 60;
  const jamTeks = Number.isInteger(jam) ? String(jam) : jam.toFixed(1).replace('.', ',');
  return `Sesi absen ditutup otomatis setelah durasi ini. ${menit} menit = ${jamTeks} jam.`;
}

function GeneralSettingsForm({ initial, photoUrl, showToast }) {
  const [form, setForm] = useState(initial);
  const [savedForm, setSavedForm] = useState(initial);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [showValidation, setShowValidation] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [avatarPreview, setAvatarPreview] = useState('');
  const [tzOpen, setTzOpen] = useState(false);

  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);
  const tzWrapRef = useRef(null);
  const tzButtonRef = useRef(null);

  // Klik di luar dropdown zona waktu menutup menu (Stitch 28).
  useEffect(() => {
    if (!tzOpen) return undefined;
    const handlePointerDown = (event) => {
      if (tzWrapRef.current && !tzWrapRef.current.contains(event.target)) {
        setTzOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setTzOpen(false);
        tzButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [tzOpen]);

  const saveMut = useMutation({
    mutationFn: (payload) => api('/admin/settings', { method: 'PUT', body: payload }),
    meta: { invalidates: [['admin', 'settings']] },
    onSuccess: (res) => {
      setFieldErrors({});
      setFormError('');
      setShowValidation(false);
      setSavedForm(form);
      showToast(res?.message || 'Pengaturan berhasil disimpan');
    },
    onError: (err) => {
      const mapped = {};
      if (Array.isArray(err?.data?.errors)) {
        for (const item of err.data.errors) {
          if (item?.field) mapped[item.field] = item.message;
        }
      }
      setFieldErrors(mapped);
      setShowValidation(true);
      setFormError(err?.message || 'Gagal menyimpan pengaturan. Periksa koneksi lalu coba lagi.');
    },
  });

  const uploadMut = useMutation({
    mutationFn: (file) => {
      const body = new FormData();
      body.append('foto', file);
      return api('/admin/settings/foto-admin-chat', { method: 'PUT', body });
    },
    meta: { invalidates: [['admin', 'settings']] },
    onSuccess: (res) => {
      setPhotoError('');
      const nextUrl = res?.data?.url || '';
      setAvatarPreview(nextUrl);
      queryClient.setQueryData(['admin', 'settings'], (old) =>
        old?.data
          ? { ...old, data: { ...old.data, foto_admin_chat_url: nextUrl } }
          : old
      );
      showToast('Foto admin chat berhasil diperbarui');
    },
    onError: (err) => {
      setPhotoError(err?.message || 'Gagal mengunggah foto admin chat.');
    },
  });

  const deletePhotoMut = useMutation({
    mutationFn: () => api('/admin/settings/foto-admin-chat', { method: 'DELETE' }),
    meta: { invalidates: [['admin', 'settings']] },
    onSuccess: (res) => {
      setPhotoError('');
      setAvatarPreview('');
      queryClient.setQueryData(['admin', 'settings'], (old) =>
        old?.data
          ? { ...old, data: { ...old.data, foto_admin_chat: '', foto_admin_chat_url: '' } }
          : old
      );
      showToast(res?.message || 'Foto admin chat berhasil dihapus');
    },
    onError: (err) => {
      setPhotoError(err?.message || 'Gagal menghapus foto admin chat.');
    },
  });

  const updateField = (key, value) => {
    const nextValues = { ...form, [key]: value };
    setForm(nextValues);
    if (!showValidation) return;

    const nextErrors = validateForm(nextValues);
    const errorCount = Object.keys(nextErrors).length;
    setFieldErrors(nextErrors);
    setFormError(errorCount > 0 ? `Periksa ${errorCount} isian yang belum benar.` : '');
  };

  const handlePhotoPick = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!PHOTO_TYPES.includes(file.type)) {
      setPhotoError('Format foto harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > PHOTO_MAX_MB * 1024 * 1024) {
      setPhotoError(`Ukuran foto maksimal ${PHOTO_MAX_MB} MB.`);
      return;
    }
    setPhotoError('');
    uploadMut.mutate(file);
  };

  const handleReset = () => {
    setForm(savedForm);
    setFieldErrors({});
    setFormError('');
    setShowValidation(false);
    setPhotoError('');
    setAvatarPreview('');
    setTzOpen(false);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (saveMut.isPending) return;

    const errors = validateForm(form);
    const errorCount = Object.keys(errors).length;
    setShowValidation(true);
    setFieldErrors(errors);
    setFormError(errorCount > 0 ? `Periksa ${errorCount} isian yang belum benar.` : '');
    if (errorCount > 0) return;

    saveMut.mutate({
      durasi_sesi_menit: Number(form.durasi_sesi_menit),
      gps_accuracy_max_m: Number(form.gps_accuracy_max_m),
      foto_maks_mb: Number(form.foto_maks_mb),
      nama_admin_chat: form.nama_admin_chat.trim(),
      zona_waktu: form.zona_waktu,
    });
  };

  const avatarSrc = avatarPreview || photoUrl || '';
  const selectedTimezone =
    TIMEZONES.find((item) => item.value === form.zona_waktu) || TIMEZONES[0];
  const previewName = form.nama_admin_chat.trim() || '(Tanpa Nama)';
  const photoBusy = uploadMut.isPending || deletePhotoMut.isPending;
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="mx-auto flex w-full max-w-3xl flex-col gap-6"
    >
      {/* CARD 1: ABSENSI */}
      <section className="flex flex-col gap-6 rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-7">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-[22px] font-extrabold leading-tight tracking-tight text-ink">
            Absensi
          </h2>
          <p className="text-[14px] font-medium leading-relaxed text-ink-muted">
            Atur sesi absen, akurasi GPS, dan ukuran foto.
          </p>
        </div>

        <SuffixInput
          id="durasi_sesi"
          label="Durasi sesi absen (menit)"
          suffix="MENIT"
          min={15}
          max={720}
          step={1}
          placeholder="180"
          value={form.durasi_sesi_menit}
          onChange={(event) => updateField('durasi_sesi_menit', event.target.value)}
          error={fieldErrors.durasi_sesi_menit}
          hint={formatDurasiHint(form.durasi_sesi_menit)}
          hintIcon={Info}
        />

        <SuffixInput
          id="batas_gps"
          label="Batas akurasi GPS (meter)"
          suffix="METER"
          min={10}
          max={500}
          step={1}
          placeholder="100"
          value={form.gps_accuracy_max_m}
          onChange={(event) => updateField('gps_accuracy_max_m', event.target.value)}
          error={fieldErrors.gps_accuracy_max_m}
          hint="Absen ditolak jika akurasi GPS lebih buruk dari batas ini."
          hintIcon={LocateFixed}
        />

        <SuffixInput
          id="max_foto_mb"
          label="Ukuran foto absen maksimal (MB)"
          suffix="MB"
          min={1}
          max={10}
          step={1}
          placeholder="5"
          value={form.foto_maks_mb}
          onChange={(event) => updateField('foto_maks_mb', event.target.value)}
          error={fieldErrors.foto_maks_mb}
          hint="Batas ukuran foto setelah dikompres di HP karyawan."
          hintIcon={Camera}
        />
      </section>

      {/* CARD 2: WAKTU */}
      <section className="flex flex-col gap-6 rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-7">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-[22px] font-extrabold leading-tight tracking-tight text-ink">
            Waktu
          </h2>
          <p className="text-[14px] font-medium leading-relaxed text-ink-muted">
            Zona waktu acuan sistem untuk pencatatan tanggal dan jam kehadiran.
          </p>
        </div>

        <div className="relative flex flex-col gap-2" ref={tzWrapRef}>
          <label
            htmlFor="zona-waktu-button"
            className="flex items-center gap-1 text-[14px] font-extrabold text-ink"
          >
            <span>Zona waktu</span>
            <span className="font-bold text-tomato" aria-hidden="true">
              *
            </span>
          </label>

          <button
            ref={tzButtonRef}
            id="zona-waktu-button"
            type="button"
            aria-haspopup="listbox"
            aria-expanded={tzOpen}
            aria-invalid={Boolean(fieldErrors.zona_waktu)}
            aria-describedby={fieldErrors.zona_waktu ? 'zona-waktu-error' : 'zona-waktu-hint'}
            onClick={() => setTzOpen((open) => !open)}
            className={`${inputClass(
              Boolean(fieldErrors.zona_waktu)
            )} group flex items-center justify-between gap-3 text-left`}
          >
            <span className="flex min-w-0 items-center gap-3">
              <Clock className="h-5 w-5 shrink-0 text-sky" aria-hidden="true" />
              <span className="truncate">{selectedTimezone.label}</span>
            </span>
            <ChevronDown
              className={`h-5 w-5 shrink-0 text-ink-muted transition-transform duration-200 group-hover:text-ink ${
                tzOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {tzOpen && (
            <div
              role="listbox"
              aria-labelledby="zona-waktu-button"
              className="absolute left-0 right-0 top-[86px] z-30 flex flex-col gap-1 rounded-2xl border border-border bg-surface p-1.5 shadow-[0_16px_32px_rgba(14,26,68,0.14)]"
            >
              {TIMEZONES.map((item) => {
                const active = item.value === form.zona_waktu;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      updateField('zona_waktu', item.value);
                      setTzOpen(false);
                      tzButtonRef.current?.focus();
                    }}
                    className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          active ? 'bg-mint' : 'bg-transparent'
                        }`}
                        aria-hidden="true"
                      />
                      <span
                        className={`truncate text-[14px] text-ink ${
                          active ? 'font-bold' : 'font-medium'
                        }`}
                      >
                        {item.label}
                      </span>
                    </span>
                    <span className="shrink-0 text-[12px] font-medium text-ink-muted">
                      {item.offset}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {fieldErrors.zona_waktu ? (
            <p
              id="zona-waktu-error"
              role="alert"
              className="flex items-start gap-1.5 text-[12px] font-bold leading-snug text-status-alpha-text"
            >
              <AlertTriangle className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">{fieldErrors.zona_waktu}</span>
            </p>
          ) : (
            <p
              id="zona-waktu-hint"
              className="flex items-start gap-1.5 text-[12px] font-medium leading-snug text-ink-muted"
            >
              <Clock className="mt-px h-4 w-4 shrink-0 text-sky" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                Dipakai untuk menentukan &lsquo;hari ini&rsquo; dan jam absen.
              </span>
            </p>
          )}
        </div>
      </section>

      {/* CARD 3: TAMPILAN ADMIN DI CHAT */}
      <section className="flex flex-col gap-6 rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-7">
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-[22px] font-extrabold leading-tight tracking-tight text-ink">
            Tampilan admin di chat
          </h2>
          <p className="text-[14px] font-medium leading-relaxed text-ink-muted">
            Identitas profil admin yang tampil pada percakapan dengan karyawan.
          </p>
        </div>

        <FieldShell
          id="admin_chat_name"
          label="Nama admin di chat"
          required
          error={fieldErrors.nama_admin_chat}
          hint="Nama ini yang dilihat karyawan di Chat Admin, siapa pun admin yang membalas."
          hintIcon={ShieldCheck}
        >
          <input
            id="admin_chat_name"
            name="admin_chat_name"
            type="text"
            maxLength={40}
            placeholder="Admin AbsensiQR"
            value={form.nama_admin_chat}
            onChange={(event) => updateField('nama_admin_chat', event.target.value)}
            aria-invalid={Boolean(fieldErrors.nama_admin_chat)}
            aria-describedby={
              fieldErrors.nama_admin_chat ? 'admin_chat_name-error' : 'admin_chat_name-hint'
            }
            className={inputClass(Boolean(fieldErrors.nama_admin_chat))}
          />
        </FieldShell>

        <div className="flex flex-col gap-2.5">
          <span className="text-[14px] font-extrabold text-ink">Foto admin di chat</span>

          <div className="flex flex-col gap-5 rounded-2xl border-2 border-dashed border-border-strong bg-surface-subtle p-5 sm:flex-row sm:items-center">
            <div className="shrink-0">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt="Foto admin chat"
                  className="h-[72px] w-[72px] rounded-full border-2 border-border-strong object-cover shadow-[0_4px_0_rgba(14,26,68,0.08)]"
                />
              ) : (
                <div className="grid h-[72px] w-[72px] place-items-center rounded-full border-2 border-border-strong bg-sky-tint text-ink shadow-[0_4px_0_rgba(14,26,68,0.08)]">
                  <ShieldCheck className="h-9 w-9" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handlePhotoPick}
                />
                <button
                  type="button"
                  disabled={photoBusy}
                  aria-busy={uploadMut.isPending}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-border-strong bg-surface px-5 text-[14px] font-bold text-ink shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {uploadMut.isPending ? (
                    <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-[18px] w-[18px]" aria-hidden="true" />
                  )}
                  <span>Unggah foto</span>
                </button>
                <button
                  type="button"
                  disabled={!avatarSrc || photoBusy}
                  aria-busy={deletePhotoMut.isPending}
                  onClick={() => deletePhotoMut.mutate()}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky disabled:cursor-not-allowed ${
                    avatarSrc ? 'text-tomato hover:bg-status-alpha-bg' : 'text-ink-muted opacity-60'
                  }`}
                >
                  {deletePhotoMut.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>Hapus foto</span>
                </button>
              </div>
              <p className="text-[12px] font-medium leading-snug text-ink-muted">
                Format JPG, PNG, atau WebP, maks. {PHOTO_MAX_MB} MB. Jika kosong, dipakai avatar
                standar.
              </p>
              {photoError && (
                <p
                  role="alert"
                  className="flex items-start gap-1.5 text-[12px] font-bold leading-snug text-status-alpha-text"
                >
                  <AlertTriangle className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">{photoError}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 pt-1">
          <span className="flex items-center gap-1.5 text-[14px] font-extrabold text-ink">
            <Eye className="h-[18px] w-[18px] text-ink-muted" aria-hidden="true" />
            <span>Pratinjau tampilan pesan</span>
          </span>
          <div className="rounded-2xl border border-border bg-paper p-5 shadow-inner">
            <div className="flex max-w-md items-start gap-3.5">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt=""
                  className="mt-0.5 h-10 w-10 shrink-0 rounded-full border-[1.5px] border-border-strong object-cover shadow-[0_2px_0_rgba(14,26,68,0.08)]"
                />
              ) : (
                <div className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full border-[1.5px] border-border-strong bg-sky-tint text-ink shadow-[0_2px_0_rgba(14,26,68,0.08)]">
                  <ShieldCheck className="h-[22px] w-[22px]" aria-hidden="true" />
                </div>
              )}
              <div className="flex min-w-0 flex-col items-start gap-1">
                <span className="max-w-full truncate text-[13px] font-bold text-ink">
                  {previewName}
                </span>
                <div className="flex flex-col gap-1 rounded-2xl rounded-tl-sm border border-border bg-surface px-4 py-3 text-ink shadow-[0_2px_0_rgba(14,26,68,0.06)]">
                  <p className="text-[14px] font-medium leading-relaxed text-ink">
                    Baik, laporan kehadiran Anda sudah kami catat.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER BAR: ACTIONS & AUDIT NOTICE */}
      <div className="flex flex-col gap-4 pb-6 pt-2">
        {formError && (
          <p
            role="alert"
            className="flex items-start gap-1.5 text-[14px] font-bold leading-snug text-status-alpha-text"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{formError}</span>
          </p>
        )}

        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2 text-[13px] font-medium text-ink-muted">
            <Info className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span>Perubahan tercatat di audit log.</span>
          </div>
          <div className="flex w-full items-center justify-end gap-3 sm:w-auto">
            <button
              type="button"
              onClick={handleReset}
              disabled={saveMut.isPending}
              className="inline-flex h-12 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-surface px-6 text-[14px] font-bold text-ink shadow-[0_4px_0_rgba(14,26,68,0.08)] transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:opacity-60"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveMut.isPending || hasFieldErrors}
              aria-busy={saveMut.isPending}
              className="inline-flex h-12 items-center justify-center gap-2.5 rounded-full bg-ink px-7 text-[14px] font-bold text-white shadow-[0_4px_0_rgba(14,26,68,0.22)] transition-colors hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.22)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saveMut.isPending ? (
                <Loader2 className="h-[19px] w-[19px] animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-[19px] w-[19px]" aria-hidden="true" />
              )}
              <span>{saveMut.isPending ? 'Menyimpan…' : 'Simpan perubahan'}</span>
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

export default function SettingsGeneralPage() {
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef(null);

  const showToast = useCallback((message) => {
    setToastMsg(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(''), 4000);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const {
    data: settingsRes,
    isLoading,
    isError,
    error: loadError,
    refetch,
  } = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => api('/admin/settings'),
  });

  const renderBody = () => {
    if (isLoading) return <SettingsSkeleton />;

    if (isError) {
      return (
        <section
          role="alert"
          className="mx-auto w-full max-w-3xl rounded-3xl border border-border bg-surface p-6 shadow-[0_8px_0_rgba(14,26,68,0.10)]"
        >
          <div className="flex items-center gap-2 text-base font-extrabold text-status-alpha-text">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            Gagal memuat pengaturan umum
          </div>
          <p className="mt-2 text-sm font-bold leading-relaxed text-status-alpha-text">
            {loadError?.message ||
              'Pengaturan tidak dapat diambil. Periksa koneksi lalu coba lagi.'}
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
      <GeneralSettingsForm
        initial={toFormValues(settingsRes?.data)}
        photoUrl={settingsRes?.data?.foto_admin_chat_url || ''}
        showToast={showToast}
      />
    );
  };

  return (
    <div className="flex flex-col gap-6 md:gap-7">
      {renderBody()}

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
