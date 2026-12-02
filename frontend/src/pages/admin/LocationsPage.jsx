import React, { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  MapPin,
  RefreshCw,
  Printer,
  Save,
  Loader2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { TableSkeleton } from '../../components/SkeletonLoader';

export default function LocationsPage() {
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState({
    nama: '',
    latitude: '',
    longitude: '',
    radius_meter: 100,
  });
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [printPreview, setPrintPreview] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const { data: locRes, isLoading } = useQuery({
    queryKey: ['admin', 'locations'],
    queryFn: () => api('/admin/locations'),
  });

  const locations = locRes?.data?.locations || [];

  useEffect(() => {
    if (locations.length > 0 && !selectedId) {
      setSelectedId(locations[0].id);
    }
  }, [locations, selectedId]);

  const activeLoc = locations.find((l) => l.id === selectedId) || locations[0] || null;

  useEffect(() => {
    if (activeLoc) {
      setForm({
        nama: activeLoc.nama || '',
        latitude: String(activeLoc.latitude ?? ''),
        longitude: String(activeLoc.longitude ?? ''),
        radius_meter: Number(activeLoc.radius_meter ?? 100),
      });
    }
  }, [activeLoc]);

  const { data: qrRes, isLoading: loadingQR } = useQuery({
    queryKey: ['admin', 'locations', activeLoc?.id, 'qr'],
    queryFn: () => api(`/admin/locations/${activeLoc.id}/qr`),
    enabled: Boolean(activeLoc?.id),
  });

  const updateMut = useMutation({
    mutationFn: (payload) =>
      api(`/admin/locations/${activeLoc.id}`, { method: 'PUT', body: payload }),
    meta: { invalidates: [['admin', 'locations'], ['admin', 'session']] },
    onSuccess: () => {
      setErrorMsg('');
      showToast('Pengaturan lokasi berhasil disimpan');
    },
    onError: (err) => setErrorMsg(err?.message || 'Gagal menyimpan lokasi'),
  });

  const regenMut = useMutation({
    mutationFn: () =>
      api(`/admin/locations/${activeLoc.id}/regenerate`, { method: 'POST' }),
    meta: {
      invalidates: [['admin', 'locations'], ['admin', 'locations', activeLoc?.id, 'qr']],
    },
    onSuccess: () => {
      setConfirmRegen(false);
      showToast('Kode QR baru berhasil dibuat');
    },
  });

  if (isLoading) return <TableSkeleton rows={5} />;

  const qrData = qrRes?.data || {};

  return (
    <div className="flex flex-col gap-6">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn) no-print">
          {toastMsg}
        </div>
      )}

      {locations.length > 1 && (
        <div className="flex flex-wrap gap-2 no-print">
          {locations.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => setSelectedId(loc.id)}
              className={`px-4 py-2 rounded-full text-sm font-extrabold transition-all cursor-pointer ${
                loc.id === activeLoc?.id
                  ? 'bg-ink text-white shadow-(--shadow-btn)'
                  : 'bg-surface border border-border text-ink-soft hover:text-ink'
              }`}
            >
              {loc.nama}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
        {/* Form Koordinat & Radius */}
        <div className="lg:col-span-7 bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-sky-tint text-sky flex items-center justify-center">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-xl text-ink">
                Koordinat &amp; Radius Kantor
              </h2>
              <p className="text-xs text-ink-muted">
                Tentukan titik GPS dan radius toleransi absensi karyawan
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                Nama Lokasi
              </label>
              <input
                value={form.nama}
                onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-semibold text-ink focus:outline-none focus:border-ink"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                Latitude
              </label>
              <input
                type="number"
                step="any"
                value={form.latitude}
                onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border font-mono text-sm font-semibold text-ink focus:outline-none focus:border-ink"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                Longitude
              </label>
              <input
                type="number"
                step="any"
                value={form.longitude}
                onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border font-mono text-sm font-semibold text-ink focus:outline-none focus:border-ink"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                Radius Maksimal (Meter):{' '}
                <span className="font-mono text-sky">{form.radius_meter} m</span>
              </label>
              <input
                type="range"
                min={10}
                max={1000}
                step={5}
                value={form.radius_meter}
                onChange={(e) =>
                  setForm((f) => ({ ...f, radius_meter: Number(e.target.value) }))
                }
                className="w-full accent-ink"
              />
              <div className="flex justify-between text-[11px] font-mono text-ink-muted mt-1">
                <span>10 m</span>
                <span>500 m</span>
                <span>1000 m</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={updateMut.isPending}
              onClick={() =>
                updateMut.mutate({
                  nama: form.nama,
                  latitude: Number(form.latitude),
                  longitude: Number(form.longitude),
                  radius_meter: Number(form.radius_meter),
                })
              }
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft cursor-pointer"
            >
              {updateMut.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>Simpan Lokasi</span>
            </button>
          </div>
        </div>

        {/* QR Code Card */}
        <div className="lg:col-span-5 bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col items-center text-center gap-4">
          <h2 className="font-display font-extrabold text-xl text-ink">
            QR Code Absensi
          </h2>
          <p className="text-xs text-ink-muted">
            Cetak dan tempelkan QR Code ini di area masuk {activeLoc?.nama}.
          </p>

          <div className="p-5 rounded-3xl bg-paper border-2 border-ink/10 shadow-(--shadow-btn-subtle)">
            {loadingQR ? (
              <div className="w-52 h-52 skeleton rounded-2xl" />
            ) : qrData.qr_image ? (
              <img
                src={qrData.qr_image}
                alt={`QR ${activeLoc?.nama}`}
                className="w-52 h-52 object-contain rounded-xl"
              />
            ) : (
              <div className="w-52 h-52 flex items-center justify-center text-xs text-ink-muted">
                QR tidak tersedia
              </div>
            )}
          </div>

          <div className="px-3.5 py-1.5 rounded-full bg-surface-subtle font-mono text-xs font-bold text-ink-soft">
            Kode: {qrData.kode_qr || activeLoc?.kode_qr || '-'}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full pt-2">
            <button
              type="button"
              onClick={() => setConfirmRegen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-status-alpha-bg text-status-alpha-text text-xs font-extrabold hover:bg-tomato hover:text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Buat Ulang QR</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintPreview(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-butter text-ink text-xs font-extrabold shadow-(--shadow-btn) cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Pratinjau Cetak A5</span>
            </button>
          </div>
        </div>
      </div>

      {/* Confirm Regenerate QR */}
      {confirmRegen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto no-scrollbar no-print"
        >
          <div className="bg-surface rounded-3xl max-w-sm w-full p-6 shadow-(--shadow-card-physical)">
            <div className="flex items-center gap-2 text-status-alpha-text font-extrabold text-lg mb-2">
              <AlertTriangle className="w-5 h-5" />
              <span>Buat Ulang Kode QR?</span>
            </div>
            <p className="text-sm text-ink-soft mb-5">
              Kode QR lama yang sudah tercetak tidak akan berlaku lagi setelah dibuat ulang.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRegen(false)}
                className="px-4 py-2 rounded-full border-2 border-border text-sm font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={regenMut.isPending}
                onClick={() => regenMut.mutate()}
                className="px-5 py-2 rounded-full bg-tomato text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                {regenMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Ya, Buat Ulang</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Preview A5 */}
      {printPreview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink/60 flex items-center justify-center p-4 overflow-y-auto no-scrollbar"
        >
          <div className="bg-white rounded-3xl max-w-lg w-full p-8 text-center relative shadow-2xl">
            <div className="flex justify-between items-center mb-6 no-print">
              <span className="text-xs font-extrabold uppercase text-ink-muted">
                Pratinjau Lembar A5
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-full bg-ink text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreview(false)}
                  className="p-2 rounded-full hover:bg-surface-subtle cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="border-4 border-ink rounded-3xl p-8 flex flex-col items-center gap-4">
              <div className="text-xs font-extrabold uppercase tracking-widest text-sky">
                ABSENSI QR KARYAWAN
              </div>
              <h2 className="font-display font-extrabold text-3xl text-ink">
                {activeLoc?.nama}
              </h2>
              {qrData.qr_image && (
                <img
                  src={qrData.qr_image}
                  alt="QR Code"
                  className="w-64 h-64 object-contain my-2"
                />
              )}
              <p className="text-sm font-semibold text-ink-soft max-w-xs">
                Pindai QR Code ini melalui halaman Presensi Karyawan untuk mencatat kehadiran.
              </p>
              <div className="font-mono text-xs text-ink-muted">
                Radius validasi: {activeLoc?.radius_meter} meter
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
