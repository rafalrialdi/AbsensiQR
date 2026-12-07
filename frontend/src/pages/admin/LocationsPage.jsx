import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Crosshair,
  Info,
  Loader2,
  MapPin,
  Printer,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';

const INPUT_CLASS =
  'h-[52px] w-full rounded-2xl border-2 border-border bg-surface px-4 text-base font-medium text-ink outline-none transition-colors placeholder:font-medium placeholder:text-ink-muted hover:border-border-strong focus:border-ink focus:ring-4 focus:ring-sky/20';

function Field({ label, required = false, hint, children }) {
  return (
    <label className="flex min-w-0 flex-col gap-2">
      <span className="flex items-center gap-1 text-sm font-extrabold text-ink">
        {label}
        {required && <span className="text-tomato" aria-hidden="true">*</span>}
      </span>
      {children}
      {hint}
    </label>
  );
}

function LocationsSkeleton() {
  return (
    <div className="flex flex-col gap-6 md:gap-7" role="status" aria-label="Memuat data lokasi">
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-7">
        <span className="skeleton h-[560px] rounded-3xl lg:col-span-7" aria-hidden="true" />
        <span className="skeleton h-[440px] rounded-3xl lg:col-span-5" aria-hidden="true" />
      </div>
    </div>
  );
}

const DEFAULT_LAT = -6.225571;
const DEFAULT_LNG = 106.808742;

// Radius maksimum yang masih muat di kotak peta (240px tinggi) agar lingkaran tidak terpotong.
const MAX_RING_PX = 200;

/**
 * Pilih zoom Google Maps (integer) dan ukuran lingkaran (px) supaya diameter
 * radius benar-benar sepadan dengan skala peta yang ditampilkan.
 * meter per piksel = 156543.03392 * cos(lat) / 2^zoom
 */
function computeMapScale(lat, radiusMeter) {
  const metersPerPixelAtZoom0 = 156543.03392 * Math.cos((lat * Math.PI) / 180);
  let zoom = 20;
  let ringSize = 0;

  // Turunkan zoom sampai diameter radius muat di kotak peta.
  while (zoom > 1) {
    const metersPerPixel = metersPerPixelAtZoom0 / 2 ** zoom;
    ringSize = (radiusMeter * 2) / metersPerPixel;
    if (ringSize <= MAX_RING_PX) break;
    zoom -= 1;
  }

  const metersPerPixel = metersPerPixelAtZoom0 / 2 ** zoom;
  ringSize = (radiusMeter * 2) / metersPerPixel;

  return { zoom, ringSize };
}

function buildMapSrc(lat, lng, zoom) {
  return `https://maps.google.com/maps?q=${lat},${lng}&z=${zoom}&hl=id&output=embed`;
}

function MapPreview({ name, radius, latitude, longitude, refreshKey = 0 }) {
  const radiusNumber = Number(radius);
  const radiusValue = Number.isFinite(radiusNumber) && radiusNumber > 0 ? radiusNumber : 50;

  const latNumber = Number(latitude);
  const lngNumber = Number(longitude);
  const hasCoords =
    latitude !== '' &&
    longitude !== '' &&
    Number.isFinite(latNumber) &&
    Number.isFinite(lngNumber) &&
    latNumber >= -90 &&
    latNumber <= 90 &&
    lngNumber >= -180 &&
    lngNumber <= 180;

  const lat = hasCoords ? latNumber : DEFAULT_LAT;
  const lng = hasCoords ? lngNumber : DEFAULT_LNG;
  const { zoom, ringSize } = computeMapScale(lat, radiusValue);

  // Peta baru dimuat setelah koordinat/zoom berhenti berubah, agar iframe tidak reload tiap ketikan.
  const [mapSrc, setMapSrc] = useState(() => buildMapSrc(lat.toFixed(6), lng.toFixed(6), zoom));

  useEffect(() => {
    const nextSrc = buildMapSrc(lat.toFixed(6), lng.toFixed(6), zoom);
    const timer = window.setTimeout(() => {
      setMapSrc((current) => (current === nextSrc ? current : nextSrc));
    }, 450);
    return () => window.clearTimeout(timer);
  }, [lat, lng, zoom]);

  // Indikator memuat diturunkan dari kunci iframe yang sudah selesai dimuat (tanpa setState di effect).
  const frameKey = `${mapSrc}-${refreshKey}`;
  const [loadedKey, setLoadedKey] = useState('');
  const mapLoading = loadedKey !== frameKey;

  return (
    <div
      style={{ height: 240, minHeight: 240 }}
      className="relative mt-2 w-full shrink-0 overflow-hidden rounded-2xl border border-border bg-surface-subtle shadow-inner"
      aria-label={`Pratinjau lokasi ${name || 'Lokasi Kerja'}, radius ${radiusValue} meter`}
    >
      <iframe
        key={frameKey}
        title={`Peta Google lokasi ${name || 'Lokasi Kerja'}`}
        src={mapSrc}
        referrerPolicy="no-referrer-when-downgrade"
        onLoad={() => setLoadedKey(frameKey)}
        className="absolute inset-0 h-full w-full border-0"
      />

      {mapLoading && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-surface-subtle/70">
          <span className="flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 text-[11px] font-bold text-ink-muted shadow-sm">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky" aria-hidden="true" />
            Memuat peta…
          </span>
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div
          className="rounded-full border-2 border-dashed border-sky bg-sky/15 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.5)]"
          style={{ width: ringSize, height: ringSize }}
          aria-hidden="true"
        />
      </div>

      {name && (
        <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-end">
          <span className="max-w-[70%] truncate rounded-full border border-border bg-surface px-3 py-1.5 text-[11px] font-bold text-ink shadow-sm">
            {name}
          </span>
        </div>
      )}

      {/* Pill radius: dikunci di kiri-bawah peta, sejajar thumbnail Google Maps.
          Dibungkus wrapper `absolute bottom-0` (kelas standar, bukan arbitrary) supaya
          posisinya tidak pernah jatuh ke atas menimpa tombol "Buka di Google Maps". */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-start pb-2 pl-14 sm:pb-4 sm:pl-14">
        <span className="whitespace-nowrap rounded-full border border-border bg-surface px-2 py-1 text-[10px] font-bold text-ink shadow-sm sm:px-3 sm:py-1.5 sm:text-[11px]">
          Radius {radiusValue} m
        </span>
      </div>

      {!hasCoords && (
        <div className="pointer-events-none absolute inset-x-3 bottom-14">
          <p className="rounded-xl border border-saffron bg-status-terlambat-bg px-3 py-2 text-[11px] font-bold leading-snug text-status-terlambat-text shadow-sm">
            Koordinat belum valid. Peta menampilkan titik default.
          </p>
        </div>
      )}
    </div>
  );
}

function ConfirmRegenerateDialog({ open, pending, onCancel, onConfirm }) {
  const cancelRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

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
  }, [open, pending, onCancel]);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-ink/50 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => event.target === event.currentTarget && !pending && onCancel()}
    >
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="regenerate-title"
        aria-describedby="regenerate-description"
        className="w-full max-w-[480px] rounded-[28px] border border-border bg-surface p-7 shadow-[0_24px_48px_-24px_rgba(14,26,68,0.35)]"
      >
        <h2 id="regenerate-title" className="font-display text-[22px] font-extrabold leading-tight tracking-[-0.02em] text-ink">
          Buat ulang kode QR?
        </h2>
        <p id="regenerate-description" className="mt-2 mb-6 text-[15px] font-medium leading-relaxed text-ink-soft">
          QR lama akan tidak valid dan harus dicetak ulang.
        </p>

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            disabled={pending}
            onClick={onCancel}
            className="h-11 w-full rounded-full border-[1.5px] border-border-strong bg-surface px-5 text-[15px] font-bold text-ink shadow-[0_4px_0_rgba(14,26,68,0.08)] transition-transform hover:-translate-y-px hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5 disabled:opacity-60 disabled:hover:translate-y-0 sm:w-auto"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={pending}
            aria-busy={pending}
            onClick={onConfirm}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-saffron px-6 text-[15px] font-extrabold text-ink shadow-[0_4px_0_rgba(138,83,0,0.3)] transition-transform hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron active:translate-y-0.5 disabled:opacity-60 disabled:hover:translate-y-0 sm:w-auto"
          >
            <RefreshCw className={`h-[19px] w-[19px] ${pending ? 'animate-spin' : ''}`} aria-hidden="true" />
            {pending ? 'Membuat ulang…' : 'Buat Ulang Kode'}
          </button>
        </div>
      </section>
    </div>
  );
}

function LocationEditor({ location, onSaved }) {
  const [form, setForm] = useState(() => ({
    nama: location.nama,
    latitude: location.latitude,
    longitude: location.longitude,
    radius_meter: location.radius_meter,
  }));
  const [formError, setFormError] = useState('');
  const [gpsError, setGpsError] = useState('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [qrRegenerated, setQrRegenerated] = useState(false);
  const [mapRefreshKey, setMapRefreshKey] = useState(0);

  const { data: qrRes, isLoading: loadingQR, isError: qrError, refetch: refetchQr } = useQuery({
    queryKey: ['admin', 'locations', location.id, 'qr'],
    queryFn: () => api(`/admin/locations/${location.id}/qr`),
  });
  const qrImage = typeof qrRes?.data?.qr_image === 'string' ? qrRes.data.qr_image : '';

  const updateMut = useMutation({
    mutationFn: (payload) => api(`/admin/locations/${location.id}`, { method: 'PUT', body: payload }),
    meta: { invalidates: [['admin', 'locations'], ['admin', 'session']] },
    onSuccess: () => {
      setFormError('');
      onSaved('Lokasi disimpan');
    },
    onError: (error) => setFormError(error?.message || 'Lokasi gagal disimpan. Coba lagi.'),
  });

  const regenMut = useMutation({
    mutationFn: () => api(`/admin/locations/${location.id}/regenerate`, { method: 'POST' }),
    meta: { invalidates: [['admin', 'locations'], ['admin', 'locations', location.id, 'qr']] },
    onSuccess: () => {
      setConfirmRegen(false);
      setQrRegenerated(true);
      onSaved('Kode QR berhasil dibuat ulang');
    },
    onError: (error) => {
      setConfirmRegen(false);
      setFormError(error?.message || 'Kode QR gagal dibuat ulang. Coba lagi.');
    },
  });

  const updateField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const useCurrentLocation = () => {
    if (gpsLoading) return;
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('Browser ini tidak mendukung deteksi lokasi. Masukkan koordinat secara manual.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const nextLat = coords.latitude.toFixed(6);
        const nextLng = coords.longitude.toFixed(6);
        setForm((current) => ({
          ...current,
          latitude: nextLat,
          longitude: nextLng,
        }));
        setGpsLoading(false);
        // Paksa peta memuat ulang ke koordinat baru, meski nilainya kebetulan sama.
        setMapRefreshKey((key) => key + 1);
      },
      (error) => {
        setGpsLoading(false);
        if (error.code === error.PERMISSION_DENIED) {
          setGpsError('Izin lokasi ditolak. Aktifkan izin lokasi browser, atau masukkan koordinat secara manual.');
        } else if (error.code === error.TIMEOUT) {
          setGpsError('Lokasi belum ditemukan. Coba lagi atau masukkan koordinat secara manual.');
        } else {
          setGpsError('Lokasi tidak tersedia. Periksa GPS perangkat, lalu coba lagi.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (updateMut.isPending) return;
    setFormError('');
    const latitude = Number(form.latitude);
    const longitude = Number(form.longitude);
    const radius = Number(form.radius_meter);
    if (!form.nama.trim()) return setFormError('Masukkan nama lokasi.');
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return setFormError('Latitude harus antara -90 sampai 90.');
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return setFormError('Longitude harus antara -180 sampai 180.');
    if (!Number.isInteger(radius) || radius < 10 || radius > 1000) return setFormError('Radius harus bilangan bulat antara 10 dan 1000 meter.');
    return updateMut.mutate({ nama: form.nama.trim(), latitude, longitude, radius_meter: radius });
  };

  const confirmRegenerate = () => {
    if (regenMut.isPending) return;
    regenMut.mutate();
  };

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-7">
        <section className="no-print flex flex-col gap-6 rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-6 lg:col-span-7 lg:p-7">
          <div className="flex items-center gap-3 border-b border-surface-subtle pb-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-sky-tint text-sky shadow-[0_2px_0_rgba(74,144,240,0.15)]">
              <MapPin className="h-[22px] w-[22px]" aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <h2 className="font-display text-xl font-extrabold text-ink">Lokasi kerja</h2>
              <p className="text-xs font-semibold text-ink-muted">Tentukan titik koordinat dan batas radius scan</p>
            </div>
          </div>

          {formError && (
            <div role="alert" className="flex items-start gap-2 rounded-2xl border border-status-alpha-text/15 bg-status-alpha-bg px-3.5 py-3 text-sm font-bold leading-relaxed text-status-alpha-text">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
            <Field label="Nama Lokasi" required>
              <div className="relative">
                <input
                  required
                  maxLength={100}
                  value={form.nama}
                  onChange={(event) => updateField('nama', event.target.value)}
                  placeholder="Contoh: Kantor Pusat, Cabang Sudirman"
                  className={`${INPUT_CLASS} pr-12`}
                />
                <Building2 className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
              </div>
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Latitude" required>
                <input
                  required
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  inputMode="decimal"
                  value={form.latitude}
                  onChange={(event) => updateField('latitude', event.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </Field>
              <Field label="Longitude" required>
                <input
                  required
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  inputMode="decimal"
                  value={form.longitude}
                  onChange={(event) => updateField('longitude', event.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </Field>
            </div>

            <Field
              label="Radius (meter)"
              required
              hint={
                <span className="mt-0.5 flex items-start gap-1.5 text-xs font-medium leading-relaxed text-ink-muted">
                  <Info className="mt-px h-[15px] w-[15px] shrink-0 text-sky" aria-hidden="true" />
                  Karyawan harus berada dalam radius ini saat scan. Disarankan 50–100 m.
                </span>
              }
            >
              <div className="relative">
                <input
                  required
                  type="number"
                  min="10"
                  max="1000"
                  step="1"
                  inputMode="numeric"
                  value={form.radius_meter}
                  onChange={(event) => updateField('radius_meter', event.target.value === '' ? '' : Number(event.target.value))}
                  className={`${INPUT_CLASS} pr-14 font-mono tabular-nums`}
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-extrabold text-ink-muted">m</span>
              </div>
            </Field>

            <div className="flex flex-col gap-1.5 pt-1">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={useCurrentLocation}
                  disabled={gpsLoading}
                  aria-busy={gpsLoading}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border-2 border-border-strong bg-surface px-5 text-[15px] font-extrabold text-ink shadow-[0_3px_0_rgba(14,26,68,0.06)] transition-colors hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky disabled:cursor-wait disabled:opacity-70"
                >
                  {gpsLoading ? (
                    <Loader2 className="h-[18px] w-[18px] animate-spin text-sky" aria-hidden="true" />
                  ) : (
                    <Crosshair className="h-[18px] w-[18px] text-sky" aria-hidden="true" />
                  )}
                  {gpsLoading ? 'Mencari GPS…' : 'Pakai lokasi saya sekarang'}
                </button>
                <span className="text-xs font-medium text-ink-muted">Gunakan saat kamu berada di lokasi kerja.</span>
              </div>
              {gpsError && (
                <p role="alert" className="flex items-start gap-1.5 text-xs font-bold leading-relaxed text-status-alpha-text">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {gpsError}
                </p>
              )}
            </div>

            <MapPreview
              refreshKey={mapRefreshKey}
              name={form.nama.trim()}
              radius={form.radius_meter}
              latitude={form.latitude}
              longitude={form.longitude}
            />

            <div className="flex items-center justify-end border-t border-surface-subtle pt-3">
              <button
                type="submit"
                disabled={updateMut.isPending}
                aria-busy={updateMut.isPending}
                className="inline-flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-ink px-7 text-[17px] font-extrabold text-white shadow-[0_4px_0_rgba(14,26,68,0.22)] transition-transform hover:-translate-y-px hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5 disabled:cursor-wait disabled:opacity-65 disabled:hover:translate-y-0 sm:w-auto"
              >
                {updateMut.isPending ? (
                  <Loader2 className="h-[19px] w-[19px] animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-[19px] w-[19px]" aria-hidden="true" />
                )}
                {updateMut.isPending ? 'Menyimpan…' : 'Simpan'}
              </button>
            </div>
          </form>
        </section>

        <section
          id="qr-card-section"
          className="flex flex-col justify-between gap-6 rounded-3xl border border-border bg-surface p-5 shadow-[0_8px_0_rgba(14,26,68,0.10)] sm:p-6 lg:col-span-5 lg:p-7"
        >
          <div id="qr-card-header" className="no-print flex items-center justify-between border-b border-surface-subtle pb-4">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-butter/30 text-ink shadow-[0_2px_0_rgba(255,228,92,0.3)]">
                <QrCode className="h-[22px] w-[22px]" aria-hidden="true" />
              </span>
              <h2 className="font-display text-xl font-extrabold text-ink">QR absensi</h2>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center py-4">
            {qrRegenerated && (
              <div
                id="qr-attention-box"
                className="no-print mb-4 flex w-full max-w-[320px] items-start gap-2.5 rounded-2xl border-2 border-saffron bg-status-terlambat-bg/80 p-3 text-left shadow-sm"
              >
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-status-terlambat-text" aria-hidden="true" />
                <div className="flex flex-col">
                  <span className="text-[13px] font-extrabold leading-tight text-ink">Perhatian</span>
                  <p className="mt-0.5 text-[12px] leading-snug text-ink">
                    QR lama sudah tidak berlaku. Cetak dan tempel QR yang baru di lokasi kerja.
                  </p>
                </div>
              </div>
            )}

            <div
              id="qr-sticker-box"
              className="relative flex w-full max-w-[280px] flex-col items-center rounded-2xl border-2 border-dashed border-mist bg-surface p-6 text-center shadow-[0_6px_0_rgba(14,26,68,0.05)]"
            >
              <span aria-hidden="true" className="absolute -left-1.5 -top-1.5 h-4 w-4 rounded-tl border-l-2 border-t-2 border-ink" />
              <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 h-4 w-4 rounded-tr border-r-2 border-t-2 border-ink" />
              <span aria-hidden="true" className="absolute -bottom-1.5 -left-1.5 h-4 w-4 rounded-bl border-b-2 border-l-2 border-ink" />
              <span aria-hidden="true" className="absolute -bottom-1.5 -right-1.5 h-4 w-4 rounded-br border-b-2 border-r-2 border-ink" />

              <div id="qr-svg-wrapper" className="grid h-48 w-48 place-items-center rounded-2xl bg-white p-2 shadow-inner">
                {loadingQR ? (
                  <span className="skeleton h-full w-full rounded-lg" aria-label="Memuat QR" />
                ) : qrImage ? (
                  <img src={qrImage} alt={`QR absensi ${location.nama}`} className="h-full w-full object-contain" />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-center text-xs font-semibold text-ink-muted">
                    <QrCode className="h-8 w-8" aria-hidden="true" />
                    QR tidak tersedia
                  </div>
                )}
              </div>

              <span id="qr-name-display" className="mt-4 font-display text-xl font-extrabold leading-tight text-ink">{location.nama}</span>
            </div>
          </div>

          <div className="no-print flex flex-col gap-3">
            <button
              id="btn-print-qr"
              type="button"
              disabled={!qrImage || loadingQR}
              onClick={() => window.print()}
              className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-ink text-[17px] font-extrabold text-white shadow-[0_4px_0_rgba(14,26,68,0.22)] transition-transform hover:-translate-y-px hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0"
            >
              <Printer className="h-5 w-5" aria-hidden="true" />
              Cetak QR
            </button>
            <button
              id="btn-regenerate-qr"
              type="button"
              disabled={regenMut.isPending}
              onClick={() => setConfirmRegen(true)}
              className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-full border-2 border-saffron bg-transparent text-[17px] font-extrabold text-status-terlambat-text transition-colors hover:bg-status-terlambat-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron active:translate-y-0.5 disabled:opacity-50"
            >
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
              Buat Ulang Kode
            </button>
          </div>

          {qrError && (
            <div role="alert" className="no-print flex items-start gap-2 rounded-2xl bg-status-terlambat-bg px-3.5 py-3 text-xs font-bold leading-relaxed text-status-terlambat-text">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                QR gagal dimuat.{' '}
                <button type="button" onClick={() => refetchQr()} className="underline underline-offset-2 hover:text-ink">
                  Coba lagi
                </button>
              </span>
            </div>
          )}

          <div id="qr-helper-bottom" className="no-print flex items-start justify-center gap-2 border-t border-surface-subtle pt-3">
            <ShieldCheck className="mt-0.5 h-[15px] w-[15px] shrink-0 text-ink-muted" aria-hidden="true" />
            <p className="text-left text-xs font-semibold leading-relaxed text-ink-muted">
              QR ditempel di lokasi kerja. Isinya hanya kode yang dicocokkan oleh server.
            </p>
          </div>
        </section>
      </div>

      <ConfirmRegenerateDialog
        open={confirmRegen}
        pending={regenMut.isPending}
        onCancel={() => setConfirmRegen(false)}
        onConfirm={confirmRegenerate}
      />
    </>
  );
}

export default function LocationsPage() {
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef(null);

  const showToast = useCallback((message) => {
    window.clearTimeout(toastTimer.current);
    setToastMsg(message);
    toastTimer.current = window.setTimeout(() => setToastMsg(''), 4000);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const { data: locRes, isLoading, isError, error: loadError, refetch } = useQuery({
    queryKey: ['admin', 'locations'],
    queryFn: () => api('/admin/locations'),
  });

  const location = locRes?.data?.locations?.[0] || null;
  const activeLoc = location
    ? {
      id: Number(location.id),
      nama: String(location.nama ?? ''),
      latitude: String(location.latitude ?? ''),
      longitude: String(location.longitude ?? ''),
      radius_meter: Number(location.radius_meter ?? 50),
    }
    : null;

  const renderBody = () => {
    if (isLoading) return <LocationsSkeleton />;

    if (isError) {
      return (
        <section role="alert" className="rounded-3xl border border-tomato/30 bg-surface p-6 shadow-[0_8px_0_rgba(14,26,68,0.10)]">
          <div className="flex items-center gap-2 text-base font-extrabold text-status-alpha-text">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            Gagal memuat lokasi
          </div>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            {loadError?.message || 'Data lokasi tidak dapat diambil. Periksa koneksi lalu coba lagi.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-extrabold text-white shadow-[0_4px_0_rgba(14,26,68,0.22)] hover:bg-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Coba Lagi
          </button>
        </section>
      );
    }

    if (!activeLoc) {
      return (
        <section className="rounded-3xl border border-border bg-surface p-8 text-center shadow-[0_8px_0_rgba(14,26,68,0.10)]">
          <MapPin className="mx-auto h-8 w-8 text-sky" aria-hidden="true" />
          <h2 className="mt-3 font-display text-xl font-extrabold text-ink">Belum ada lokasi kerja</h2>
          <p className="mt-2 text-sm text-ink-muted">Tambahkan lokasi melalui pengelolaan data lokasi sebelum mengatur QR absensi.</p>
        </section>
      );
    }

    return <LocationEditor key={activeLoc.id} location={activeLoc} onSaved={showToast} />;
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
