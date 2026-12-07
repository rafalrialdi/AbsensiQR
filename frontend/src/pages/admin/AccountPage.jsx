import React, { useState, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound, Upload, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../../lib/api';
import { getAuthUser, setAuthSession, getAuthToken } from '../../lib/auth';
import { reconnectSocket } from '../../lib/socket';

// Sesuai AGENTS.md & PRD: Zod ubah password minimal 8 karakter
const passwordSchema = z
  .object({
    password_lama: z.string().min(1, 'Password lama wajib diisi'),
    password_baru: z.string().min(8, 'Password baru minimal 8 karakter'),
    konfirmasi_password: z.string().min(8, 'Konfirmasi password minimal 8 karakter'),
  })
  .refine((data) => data.password_baru === data.konfirmasi_password, {
    message: 'Konfirmasi password tidak cocok dengan password baru',
    path: ['konfirmasi_password'],
  })
  .refine((data) => data.password_baru !== data.password_lama, {
    message: 'Password baru tidak boleh sama dengan password lama',
    path: ['password_baru'],
  });

export default function AccountPage() {
  const queryClient = useQueryClient();
  const [pwSuccess, setPwSuccess] = useState('');
  const [pwError, setPwError] = useState('');
  const [fotoToast, setFotoToast] = useState('');
  const [fotoError, setFotoError] = useState('');

  const { data: meRes } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => api('/auth/me'),
  });

  const user = meRes?.data?.user || getAuthUser() || {};

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      password_lama: '',
      password_baru: '',
      konfirmasi_password: '',
    },
  });

  const pwMut = useMutation({
    mutationFn: (payload) => api('/me/password', { method: 'PUT', body: payload }),
    onSuccess: (res) => {
      const token = res?.data?.token;
      if (token) {
        const cached = getAuthUser() || {};
        setAuthSession(token, cached);
        reconnectSocket();
      }
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      reset();
      setPwError('');
      setPwSuccess('Password berhasil diperbarui');
      setTimeout(() => setPwSuccess(''), 4000);
    },
    onError: (err) => {
      setPwSuccess('');
      setPwError(err?.message || 'Gagal mengubah password');
    },
  });

  const fotoMut = useMutation({
    mutationFn: (file) => {
      const fd = new FormData();
      fd.append('foto', file);
      return api('/me/foto', { method: 'PUT', body: fd });
    },
    meta: { invalidates: [['auth', 'me']] },
    onSuccess: (res) => {
      const token = getAuthToken();
      if (token && res?.data?.foto_profil_url) {
        setAuthSession(token, { ...user, foto_profil_url: res.data.foto_profil_url });
      }
      setFotoError('');
      setFotoToast('Foto profil berhasil diperbarui');
      setTimeout(() => setFotoToast(''), 3500);
    },
    onError: (err) => {
      setFotoToast('');
      setFotoError(err?.message || 'Gagal memperbarui foto profil');
    },
  });

  const onSubmitPassword = useCallback(
    (values) => {
      if (pwMut.isPending) return;
      setPwError('');
      pwMut.mutate(values);
    },
    [pwMut]
  );

  const initials = (user.nama || 'AD')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Foto Profil Card */}
      <div className="lg:col-span-5 bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col items-center text-center gap-4">
        {user.foto_profil_url ? (
          <img
            src={user.foto_profil_url}
            alt={user.nama}
            className="w-24 h-24 rounded-full object-cover border-2 border-border"
          />
        ) : (
          <div className="w-24 h-24 rounded-full bg-butter flex items-center justify-center font-display font-extrabold text-2xl text-ink">
            {initials}
          </div>
        )}
        <div>
          <h2 className="font-display font-extrabold text-xl text-ink">{user.nama}</h2>
          <p className="text-xs font-semibold text-ink-muted">{user.nip_email}</p>
        </div>

        {fotoToast && (
          <div className="px-3 py-1.5 rounded-full bg-status-hadir-bg text-status-hadir-text text-xs font-bold">
            {fotoToast}
          </div>
        )}
        {fotoError && (
          <div role="alert" className="px-3 py-1.5 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
            {fotoError}
          </div>
        )}

        <label
          aria-busy={fotoMut.isPending}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-surface-subtle border border-border text-xs font-extrabold text-ink hover:bg-border/50 ${
            fotoMut.isPending ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          {fotoMut.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Upload className="w-4 h-4" />
          )}
          <span>{fotoMut.isPending ? 'Mengunggah...' : 'Ubah Foto Profil'}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={fotoMut.isPending}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
                setFotoError('Format foto harus JPG, PNG, atau WEBP.');
                return;
              }
              if (file.size > 2 * 1024 * 1024) {
                setFotoError('Ukuran foto maksimal 2 MB.');
                return;
              }
              setFotoError('');
              fotoMut.mutate(file);
            }}
          />
        </label>
      </div>

      {/* Ubah Password Card */}
      <div className="lg:col-span-7 bg-surface rounded-3xl p-6 sm:p-7 shadow-(--shadow-card) flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-butter/60 text-ink flex items-center justify-center">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-display font-extrabold text-xl text-ink">Ubah Password</h2>
            <p className="text-xs text-ink-muted">Password baru minimal 8 karakter.</p>
          </div>
        </div>

        {pwSuccess && (
          <div className="p-3 rounded-2xl bg-status-hadir-bg text-status-hadir-text text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{pwSuccess}</span>
          </div>
        )}

        {pwError && (
          <div className="p-3 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>{pwError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmitPassword)} className="flex flex-col gap-4">
          <div>
            <label className="block text-xs font-extrabold uppercase text-ink mb-1">
              Password Lama
            </label>
            <input
              type="password"
              {...register('password_lama')}
              className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm focus:outline-none focus:border-ink"
            />
            {errors.password_lama && (
              <p className="text-xs text-status-alpha-text mt-1">
                {errors.password_lama.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase text-ink mb-1">
              Password Baru (Min. 8 karakter)
            </label>
            <input
              type="password"
              {...register('password_baru')}
              className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm focus:outline-none focus:border-ink"
            />
            {errors.password_baru && (
              <p className="text-xs text-status-alpha-text mt-1">
                {errors.password_baru.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase text-ink mb-1">
              Konfirmasi Password Baru
            </label>
            <input
              type="password"
              {...register('konfirmasi_password')}
              className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm focus:outline-none focus:border-ink"
            />
            {errors.konfirmasi_password && (
              <p className="text-xs text-status-alpha-text mt-1">
                {errors.konfirmasi_password.message}
              </p>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={pwMut.isPending}
              aria-busy={pwMut.isPending}
              className="px-6 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {pwMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Simpan Password</span>
            </button>
          </div>
        </form>
      </div>
    </div>
    </div>
  );
}
