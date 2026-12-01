import React, { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Save, Upload, Loader2, AlertCircle } from 'lucide-react';
import { api } from '../../lib/api';
import { TableSkeleton } from '../../components/SkeletonLoader';

export default function SettingsGeneralPage() {
  const [form, setForm] = useState({
    durasi_sesi_menit: '180',
    gps_accuracy_max_m: '100',
    foto_maks_mb: '5',
    nama_admin_chat: 'Admin HR',
    zona_waktu: 'Asia/Jakarta',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const { data: settingsRes, isLoading } = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => api('/admin/settings'),
  });

  const settings = settingsRes?.data || {};

  useEffect(() => {
    if (settingsRes?.data) {
      setForm({
        durasi_sesi_menit: String(settings.durasi_sesi_menit ?? '180'),
        gps_accuracy_max_m: String(settings.gps_accuracy_max_m ?? '100'),
        foto_maks_mb: String(settings.foto_maks_mb ?? '5'),
        nama_admin_chat: String(settings.nama_admin_chat ?? 'Admin HR'),
        zona_waktu: String(settings.zona_waktu ?? 'Asia/Jakarta'),
      });
    }
  }, [settingsRes]);

  const saveMut = useMutation({
    mutationFn: (payload) => api('/admin/settings', { method: 'PUT', body: payload }),
    meta: { invalidates: [['admin', 'settings'], ['admin', 'session']] },
    onSuccess: () => {
      setFieldErrors({});
      setServerError('');
      showToast('Pengaturan umum berhasil disimpan');
    },
    onError: (err) => {
      setServerError(err?.message || 'Gagal menyimpan pengaturan');
      const errs = {};
      if (Array.isArray(err?.data?.errors)) {
        for (const item of err.data.errors) {
          errs[item.field] = item.message;
        }
      }
      setFieldErrors(errs);
    },
  });

  const uploadAdminFotoMut = useMutation({
    mutationFn: (file) => {
      const fd = new FormData();
      fd.append('foto', file);
      return api('/admin/settings/foto-admin', { method: 'PUT', body: fd });
    },
    meta: { invalidates: [['admin', 'settings']] },
    onSuccess: () => showToast('Foto admin chat diperbarui'),
    onError: (err) => setServerError(err?.message || 'Gagal mengunggah foto'),
  });

  if (isLoading) return <TableSkeleton rows={5} />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn)">
          {toastMsg}
        </div>
      )}

      <div className="lg:col-span-8 bg-surface rounded-3xl p-6 sm:p-7 shadow-(--shadow-card) flex flex-col gap-5">
        <div>
          <h2 className="font-display font-extrabold text-xl text-ink">
            Konfigurasi Sistem Absensi
          </h2>
          <p className="text-xs text-ink-muted">
            Atur durasi sesi QR, batas akurasi GPS, ukuran maksimal foto, dan zona waktu.
          </p>
        </div>

        {serverError && (
          <div className="p-3.5 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-sm font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-extrabold uppercase text-ink mb-1">
              Durasi Sesi QR (Menit, 15–720)
            </label>
            <input
              type="number"
              value={form.durasi_sesi_menit}
              onChange={(e) =>
                setForm((f) => ({ ...f, durasi_sesi_menit: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border font-mono text-sm font-semibold focus:outline-none focus:border-ink"
            />
            {fieldErrors.durasi_sesi_menit && (
              <p className="text-xs text-status-alpha-text mt-1">
                {fieldErrors.durasi_sesi_menit}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase text-ink mb-1">
              Akurasi GPS Maks (Meter, 10–500)
            </label>
            <input
              type="number"
              value={form.gps_accuracy_max_m}
              onChange={(e) =>
                setForm((f) => ({ ...f, gps_accuracy_max_m: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border font-mono text-sm font-semibold focus:outline-none focus:border-ink"
            />
            {fieldErrors.gps_accuracy_max_m && (
              <p className="text-xs text-status-alpha-text mt-1">
                {fieldErrors.gps_accuracy_max_m}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase text-ink mb-1">
              Ukuran Foto Maks (MB, 1–10)
            </label>
            <input
              type="number"
              value={form.foto_maks_mb}
              onChange={(e) => setForm((f) => ({ ...f, foto_maks_mb: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border font-mono text-sm font-semibold focus:outline-none focus:border-ink"
            />
            {fieldErrors.foto_maks_mb && (
              <p className="text-xs text-status-alpha-text mt-1">{fieldErrors.foto_maks_mb}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase text-ink mb-1">
              Zona Waktu
            </label>
            <select
              value={form.zona_waktu}
              onChange={(e) => setForm((f) => ({ ...f, zona_waktu: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-bold text-ink focus:outline-none focus:border-ink"
            >
              <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
              <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
              <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
            </select>
            {fieldErrors.zona_waktu && (
              <p className="text-xs text-status-alpha-text mt-1">{fieldErrors.zona_waktu}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-extrabold uppercase text-ink mb-1">
              Nama Tampilan Admin di Chat Karyawan
            </label>
            <input
              value={form.nama_admin_chat}
              onChange={(e) => setForm((f) => ({ ...f, nama_admin_chat: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-semibold focus:outline-none focus:border-ink"
            />
            {fieldErrors.nama_admin_chat && (
              <p className="text-xs text-status-alpha-text mt-1">
                {fieldErrors.nama_admin_chat}
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={saveMut.isPending}
            onClick={() => saveMut.mutate(form)}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft cursor-pointer"
          >
            {saveMut.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>Simpan Pengaturan</span>
          </button>
        </div>
      </div>

      {/* Foto Admin Chat */}
      <div className="lg:col-span-4 bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col items-center text-center gap-4">
        <h3 className="font-display font-extrabold text-lg text-ink">Avatar Admin Chat</h3>
        <p className="text-xs text-ink-muted">
          Ditampilkan sebagai identitas Admin di aplikasi karyawan.
        </p>

        {settings.foto_admin_chat_url ? (
          <img
            src={settings.foto_admin_chat_url}
            alt="Admin Chat"
            className="w-24 h-24 rounded-full object-cover border-2 border-border"
          />
        ) : (
          <div className="w-24 h-24 rounded-full bg-butter flex items-center justify-center font-display font-extrabold text-2xl text-ink">
            AD
          </div>
        )}

        <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-surface-subtle border border-border text-xs font-extrabold text-ink hover:bg-border/50 cursor-pointer">
          {uploadAdminFotoMut.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Upload className="w-4 h-4" />
          )}
          <span>Unggah Foto Baru</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadAdminFotoMut.mutate(file);
            }}
          />
        </label>
      </div>
    </div>
  );
}
