import React, { useState, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Search,
  UserPlus,
  ChevronLeft,
  ChevronRight,
  X,
  Loader2,
  Eye,
} from 'lucide-react';
import { api } from '../../lib/api';
import { TableSkeleton } from '../../components/SkeletonLoader';
import { useRowAnimation } from '../../hooks/useRowAnimation';

const DAYS = [
  { num: 1, label: 'Sen' },
  { num: 2, label: 'Sel' },
  { num: 3, label: 'Rab' },
  { num: 4, label: 'Kam' },
  { num: 5, label: 'Jum' },
  { num: 6, label: 'Sab' },
  { num: 7, label: 'Min' },
];

const createUserSchema = z.object({
  nama: z.string().trim().min(1, 'Nama wajib diisi').max(120),
  nip_email: z.string().trim().min(1, 'NIP/email wajib diisi').max(160),
  password: z.string().min(8, 'Password minimal 8 karakter'),
  role: z.enum(['user', 'admin']),
  shift_default_id: z.string().optional(),
  tanggal_mulai: z.string().optional(),
  nik: z.string().optional(),
  jabatan: z.string().optional(),
  departemen: z.string().optional(),
  penempatan: z.string().optional(),
  atasan_langsung: z.string().optional(),
});

export default function UsersPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [hariKerja, setHariKerja] = useState([1, 2, 3, 4, 5]);
  const [serverError, setServerError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const usersBodyRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const queryStr = useMemo(() => {
    const p = new URLSearchParams();
    p.set('page', String(page));
    p.set('limit', '10');
    if (search.trim()) p.set('search', search.trim());
    if (role !== 'all') p.set('role', role);
    if (status !== 'all') p.set('status', status);
    return p.toString();
  }, [page, search, role, status]);

  const { data: usersRes, isLoading } = useQuery({
    queryKey: ['admin', 'users', queryStr],
    queryFn: () => api(`/admin/users?${queryStr}`),
  });

  const { data: shiftsRes } = useQuery({
    queryKey: ['admin', 'shifts'],
    queryFn: () => api('/admin/shifts'),
  });

  const { data: locRes } = useQuery({
    queryKey: ['admin', 'locations'],
    queryFn: () => api('/admin/locations'),
  });

  const shifts = useMemo(
    () => (shiftsRes?.data?.shifts || []).filter((s) => s.aktif),
    [shiftsRes]
  );
  const locations = locRes?.data?.locations || [];

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      nama: '',
      nip_email: '',
      password: '',
      role: 'user',
      shift_default_id: '',
      tanggal_mulai: new Date().toISOString().slice(0, 10),
      nik: '',
      jabatan: '',
      departemen: '',
      penempatan: '',
      atasan_langsung: '',
    },
  });

  const selectedRole = watch('role');

  const createMut = useMutation({
    mutationFn: (payload) => api('/admin/users', { method: 'POST', body: payload }),
    meta: { invalidates: [['admin', 'users'], ['admin', 'dashboard']] },
    onSuccess: () => {
      setAddOpen(false);
      reset();
      setHariKerja([1, 2, 3, 4, 5]);
      showToast('User baru berhasil ditambahkan');
    },
    onError: (err) => {
      setServerError(err?.message || 'Gagal menambah user');
    },
  });

  const toggleDay = useCallback((dayNum) => {
    setHariKerja((prev) =>
      prev.includes(dayNum)
        ? prev.filter((d) => d !== dayNum)
        : [...prev, dayNum].sort((a, b) => a - b)
    );
  }, []);

  const onSubmit = useCallback(
    (values) => {
      if (createMut.isPending) return;
      setServerError('');
      const payload = {
        ...values,
        shift_default_id: values.shift_default_id ? Number(values.shift_default_id) : null,
        hari_kerja: values.role === 'user' ? hariKerja : null,
      };
      createMut.mutate(payload);
    },
    [createMut, hariKerja]
  );

  const users = usersRes?.data?.users || [];
  const pagination = usersRes?.data?.pagination || { page: 1, total_pages: 1, total: 0 };

  useRowAnimation(usersBodyRef, {
    selector: 'tr[data-anim-id]',
    direction: 'top',
    deps: [users],
    resetKey: `${page}-${search}-${role}-${status}`,
    enabled: !isLoading,
  });

  return (
    <div className="flex flex-col gap-6">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn)">
          {toastMsg}
        </div>
      )}

      {/* Filter & Action Bar */}
      <div className="bg-surface rounded-3xl p-5 shadow-(--shadow-card) flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Cari nama atau NIP/email..."
              className="w-full pl-10 pr-4 py-2.5 rounded-full border-2 border-border text-sm font-medium text-ink focus:outline-none focus:border-ink"
            />
          </div>

          <select
            value={role}
            onChange={(e) => {
              setPage(1);
              setRole(e.target.value);
            }}
            className="px-4 py-2.5 rounded-full border-2 border-border text-sm font-bold text-ink focus:outline-none focus:border-ink"
          >
            <option value="all">Semua Role</option>
            <option value="user">Karyawan</option>
            <option value="admin">Admin</option>
          </select>

          <select
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
            className="px-4 py-2.5 rounded-full border-2 border-border text-sm font-bold text-ink focus:outline-none focus:border-ink"
          >
            <option value="all">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setServerError('');
            setAddOpen(true);
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft active:translate-y-[2px] transition-all cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>Tambah User</span>
        </button>
      </div>

      {/* Table */}
      {isLoading ? (
        <TableSkeleton />
      ) : (
        <div className="bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-extrabold text-xl text-ink">
              Daftar Pengguna ({pagination.total})
            </h2>
          </div>

          <div className="overflow-x-auto -mx-6 px-6">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle text-ink-muted text-xs font-extrabold uppercase tracking-wider">
                  <th className="py-3 px-3 rounded-l-xl">Nama &amp; Identitas</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3">Shift Default</th>
                  <th className="py-3 px-3">Jabatan</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 rounded-r-xl text-right">Aksi</th>
                </tr>
              </thead>
              <tbody ref={usersBodyRef}>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-ink-muted">
                      Tidak ada pengguna yang cocok dengan filter.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const initials = (u.nama || '?')
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();
                    return (
                      <tr
                        key={u.id}
                        data-anim-id={u.id}
                        onClick={() => navigate(`/admin/users/${u.id}`)}
                        className="cursor-pointer border-b border-border/50 last:border-0 hover:bg-surface-subtle/70 transition-colors"
                      >
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-3">
                            {u.foto_profil ? (
                              <img
                                src={u.foto_profil}
                                alt={u.nama}
                                className="w-9 h-9 rounded-full object-cover border border-border shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-sky-tint flex items-center justify-center font-display font-extrabold text-xs text-sky shrink-0">
                                {initials}
                              </div>
                            )}
                            <div>
                              <div className="text-sm font-bold text-ink">{u.nama}</div>
                              <div className="text-xs text-ink-muted">{u.nip_email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-extrabold uppercase ${
                              u.role === 'admin'
                                ? 'bg-butter text-ink'
                                : 'bg-surface-subtle text-ink-soft'
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-sm font-semibold text-ink-soft">
                          {u.nama_shift || '-'}
                        </td>
                        <td className="py-3.5 px-3 text-sm text-ink-soft">
                          {u.jabatan || '-'}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold uppercase ${
                              u.aktif
                                ? 'bg-status-hadir-bg text-status-hadir-text'
                                : 'bg-status-alpha-bg text-status-alpha-text'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                u.aktif ? 'bg-mint' : 'bg-tomato'
                              }`}
                            />
                            {u.aktif ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/admin/users/${u.id}`);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface border border-border text-xs font-bold text-ink hover:bg-surface-container cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Detail</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {pagination.total_pages > 1 && (
            <div className="flex items-center justify-between bg-surface-subtle/60 px-4 py-2.5 rounded-2xl">
              <span className="text-xs font-semibold text-ink-muted tabular-nums">
                Halaman {pagination.page} dari {pagination.total_pages}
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
                  disabled={page >= pagination.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Tambah User */}
      {addOpen && (
        <div className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-(--shadow-card-physical) border-2 border-ink/10 my-8">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display font-extrabold text-xl text-ink">Tambah User Baru</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1.5 rounded-full hover:bg-surface-subtle text-ink-muted cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {serverError && (
              <div className="mb-4 p-3 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                  Nama Lengkap *
                </label>
                <input
                  {...register('nama')}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-medium focus:outline-none focus:border-ink"
                />
                {errors.nama && (
                  <p className="text-xs text-status-alpha-text mt-1">{errors.nama.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                  NIP / Email *
                </label>
                <input
                  {...register('nip_email')}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-medium focus:outline-none focus:border-ink"
                />
                {errors.nip_email && (
                  <p className="text-xs text-status-alpha-text mt-1">{errors.nip_email.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                  Password Awal (min 8) *
                </label>
                <input
                  type="password"
                  {...register('password')}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-medium focus:outline-none focus:border-ink"
                />
                {errors.password && (
                  <p className="text-xs text-status-alpha-text mt-1">{errors.password.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                  Role *
                </label>
                <select
                  {...register('role')}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-bold text-ink focus:outline-none focus:border-ink"
                >
                  <option value="user">Karyawan (User)</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              {selectedRole === 'user' && (
                <>
                  <div>
                    <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                      Shift Default
                    </label>
                    <select
                      {...register('shift_default_id')}
                      className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-semibold text-ink focus:outline-none focus:border-ink"
                    >
                      <option value="">Pilih Shift</option>
                      {shifts.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nama} ({s.jam_masuk?.slice(0, 5)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                      Tanggal Mulai Kerja
                    </label>
                    <input
                      type="date"
                      {...register('tanggal_mulai')}
                      className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-semibold text-ink focus:outline-none focus:border-ink"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-extrabold uppercase text-ink mb-1.5">
                      Hari Kerja
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {DAYS.map((d) => {
                        const active = hariKerja.includes(d.num);
                        return (
                          <button
                            key={d.num}
                            type="button"
                            onClick={() => toggleDay(d.num)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border-2 transition-all cursor-pointer ${
                              active
                                ? 'bg-ink text-white border-ink'
                                : 'bg-surface text-ink-soft border-border hover:bg-surface-subtle'
                            }`}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                  Jabatan
                </label>
                <input
                  {...register('jabatan')}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-medium focus:outline-none focus:border-ink"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                  Departemen
                </label>
                <input
                  {...register('departemen')}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-medium focus:outline-none focus:border-ink"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                  Penempatan
                </label>
                <select
                  {...register('penempatan')}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-semibold text-ink focus:outline-none focus:border-ink"
                >
                  <option value="">Pilih Lokasi</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.nama}>
                      {loc.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold uppercase text-ink mb-1">
                  NIK
                </label>
                <input
                  {...register('nik')}
                  className="w-full px-3.5 py-2.5 rounded-2xl border-2 border-border text-sm font-medium focus:outline-none focus:border-ink"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 mt-3 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="px-4 py-2.5 rounded-full border-2 border-border text-sm font-bold text-ink hover:bg-surface-subtle cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={createMut.isPending}
                  className="px-6 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft inline-flex items-center gap-2 cursor-pointer"
                >
                  {createMut.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan User</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
