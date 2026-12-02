import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  IdCard,
  Mail,
  Info,
  User as UserIcon,
  Shield,
  Upload,
  Eye,
  EyeOff,
  Hash,
  Briefcase,
  Building2,
  MapPin,
  UserCheck,
  CalendarDays,
  Clock,
  ChevronDown,
  Check,
  UserPlus,
  Loader2,
} from 'lucide-react';
import { api } from '../../lib/api';

const DAYS = [
  { num: 1, label: 'Senin' },
  { num: 2, label: 'Selasa' },
  { num: 3, label: 'Rabu' },
  { num: 4, label: 'Kamis' },
  { num: 5, label: 'Jumat' },
  { num: 6, label: 'Sabtu' },
  { num: 7, label: 'Minggu' },
];

const createUserSchema = z
  .object({
    nama: z.string().trim().min(1, 'Nama lengkap wajib diisi').max(120, 'Maksimal 120 karakter'),
    nip_email: z.string().trim().min(1, 'NIP / Email wajib diisi').max(160, 'Maksimal 160 karakter'),
    password: z.string().min(8, 'Password minimal 8 karakter'),
    role: z.enum(['user', 'admin']),
    nik: z.string().trim().max(40, 'Maksimal 40 karakter').optional().or(z.literal('')),
    jabatan: z.string().trim().max(100, 'Maksimal 100 karakter').optional().or(z.literal('')),
    departemen: z.string().trim().max(100, 'Maksimal 100 karakter').optional().or(z.literal('')),
    penempatan: z.string().trim().max(100, 'Maksimal 100 karakter').optional().or(z.literal('')),
    atasan_langsung: z.string().trim().max(100, 'Maksimal 100 karakter').optional().or(z.literal('')),
    tanggal_mulai: z.string().optional().or(z.literal('')),
    tanggal_berhenti: z.string().optional().or(z.literal('')),
    hari_kerja: z.array(z.number().int().min(1).max(7)),
    shift_default_id: z.string().optional().or(z.literal('')),
  })
  .superRefine((val, ctx) => {
    if (val.role === 'user') {
      if (!val.tanggal_mulai) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['tanggal_mulai'],
          message: 'Tanggal mulai kerja wajib diisi untuk role user',
        });
      }
      if (!val.hari_kerja || val.hari_kerja.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['hari_kerja'],
          message: 'Pilih minimal 1 hari kerja aktif',
        });
      }
      if (!val.shift_default_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['shift_default_id'],
          message: 'Shift default wajib dipilih untuk role user',
        });
      }
    }
  });

export default function UserCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [showPassword, setShowPassword] = useState(false);
  const [selectedFoto, setSelectedFoto] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);
  const [fotoError, setFotoError] = useState('');
  const [submitError, setSubmitError] = useState('');

  const { data: shiftsRes } = useQuery({
    queryKey: ['admin', 'shifts'],
    queryFn: () => api('/admin/shifts'),
  });

  const { data: locRes } = useQuery({
    queryKey: ['admin', 'locations'],
    queryFn: () => api('/admin/locations'),
  });

  const shifts = (shiftsRes?.data?.shifts || []).filter((s) => s.aktif);
  const locations = locRes?.data?.locations || [];

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      nama: '',
      nip_email: '',
      password: '',
      role: 'user',
      nik: '',
      jabatan: '',
      departemen: '',
      penempatan: '',
      atasan_langsung: '',
      tanggal_mulai: new Date().toISOString().slice(0, 10),
      tanggal_berhenti: '',
      hari_kerja: [1, 2, 3, 4, 5],
      shift_default_id: '',
    },
  });

  const selectedRole = watch('role');
  const watchedShiftId = watch('shift_default_id');
  const watchedNama = watch('nama');

  // Preselect first active shift if user hasn't picked one yet
  useEffect(() => {
    if (!watchedShiftId && shifts.length > 0 && selectedRole === 'user') {
      setValue('shift_default_id', String(shifts[0].id));
    }
  }, [shifts, watchedShiftId, selectedRole, setValue]);

  useEffect(() => {
    return () => {
      if (fotoPreview) URL.revokeObjectURL(fotoPreview);
    };
  }, [fotoPreview]);

  const handleFileChange = (e) => {
    setFotoError('');
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setFotoError('Format foto harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFotoError('Ukuran foto maksimal 2 MB.');
      return;
    }

    if (fotoPreview) URL.revokeObjectURL(fotoPreview);
    setSelectedFoto(file);
    setFotoPreview(URL.createObjectURL(file));
  };

  const createMutation = useMutation({
    mutationFn: async (values) => {
      const res = await api('/admin/users', {
        method: 'POST',
        body: {
          nama: values.nama,
          nip_email: values.nip_email,
          password: values.password,
          role: values.role,
          nik: values.nik || null,
          jabatan: values.jabatan || null,
          departemen: values.departemen || null,
          penempatan: values.penempatan || null,
          atasan_langsung: values.atasan_langsung || null,
          tanggal_mulai: values.tanggal_mulai || null,
          tanggal_berhenti: values.tanggal_berhenti || null,
          hari_kerja:
            values.hari_kerja && values.hari_kerja.length > 0 ? values.hari_kerja : null,
          shift_default_id: values.shift_default_id ? Number(values.shift_default_id) : null,
        },
      });

      const createdId = res?.data?.id;
      if (createdId && selectedFoto) {
        const fd = new FormData();
        fd.append('foto', selectedFoto);
        await api(`/admin/users/${createdId}/foto`, {
          method: 'PUT',
          body: fd,
        });
      }
      return res;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'users'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      ]);
      navigate('/admin/users', {
        replace: true,
        state: { toast: 'User baru berhasil ditambahkan' },
      });
    },
    onError: (err) => {
      setSubmitError(err?.message || 'Gagal menambahkan user baru');
    },
  });

  const onSubmit = (values) => {
    if (createMutation.isPending) return;
    setSubmitError('');
    createMutation.mutate(values);
  };

  const initials = (watchedNama || '')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="w-full max-w-[1000px] mx-auto pb-8 flex flex-col">
      {/* Top Bar Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <button
          type="button"
          onClick={() => navigate('/admin/users')}
          className="inline-flex items-center gap-2 self-start px-4 py-2 rounded-full bg-white border border-[#DCE3F5] text-ink font-bold text-[14px] shadow-[0_2px_0_rgba(14,26,68,0.06)] hover:bg-surface-subtle transition-all group cursor-pointer"
        >
          <ArrowLeft className="w-[18px] h-[18px] group-hover:-translate-x-0.5 transition-transform" />
          <span>Kembali ke daftar</span>
        </button>
      </div>

      {/* Page Header */}
      <div className="mb-6">
        <h2 className="font-display text-[32px] text-ink font-extrabold tracking-[-0.035em] leading-[1.1]">
          Tambah User
        </h2>
        <p className="text-[14px] text-ink-muted mt-1.5 font-medium">
          Buat akun karyawan baru dengan konfigurasi akses dan jadwal presensi.
        </p>
      </div>

      {submitError && (
        <div className="mb-6 w-full p-4 rounded-2xl bg-status-alpha-bg border border-tomato/30 text-status-alpha-text text-sm font-bold">
          {submitError}
        </div>
      )}

      {/* Main Form Content */}
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="flex flex-col gap-6 w-full"
        noValidate
      >
        {/* Card 1: Akun */}
        <div className="bg-white border border-[#DCE3F5] rounded-[24px] p-6 sm:p-8 shadow-(--shadow-card) relative">
          <div className="flex items-center justify-between gap-4 mb-6 border-b border-[#DCE3F5]/60 pb-5">
            <div>
              <h3 className="font-display text-[20px] text-ink font-extrabold tracking-[-0.02em]">
                Akun
              </h3>
              <p className="text-[14px] text-ink-muted mt-1 font-medium">
                Informasi kredensial login dan hak akses pengguna.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-6">
            {/* Nama Lengkap */}
            <div className="flex flex-col gap-2">
              <label
                htmlFor="nama-lengkap"
                className="text-[14px] font-extrabold text-ink flex items-center gap-1"
              >
                Nama Lengkap <span className="text-tomato">*</span>
              </label>
              <div className="relative">
                <input
                  id="nama-lengkap"
                  type="text"
                  placeholder="Contoh: Budi Santoso"
                  {...register('nama')}
                  className="w-full h-[52px] pl-4 pr-11 rounded-[16px] bg-white border-2 border-[#DCE3F5] text-ink text-[15px] font-medium outline-none transition-all placeholder:text-ink-muted focus:border-sky focus:bg-surface-subtle/40"
                />
                <IdCard className="w-[18px] h-[18px] text-ink-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              {errors.nama && (
                <span className="text-xs font-bold text-status-alpha-text">
                  {errors.nama.message}
                </span>
              )}
            </div>

            {/* NIP / Email */}
            <div className="flex flex-col gap-2">
              <label
                htmlFor="email-nip"
                className="text-[14px] font-extrabold text-ink flex items-center gap-1"
              >
                NIP / Email <span className="text-tomato">*</span>
              </label>
              <div className="relative">
                <input
                  id="email-nip"
                  type="text"
                  placeholder="karyawan@perusahaan.com atau NIP 2026..."
                  {...register('nip_email')}
                  className="w-full h-[52px] pl-4 pr-11 rounded-[16px] bg-white border-2 border-[#DCE3F5] text-ink text-[15px] font-medium outline-none transition-all placeholder:text-ink-muted focus:border-sky focus:bg-surface-subtle/40"
                />
                <Mail className="w-[18px] h-[18px] text-ink-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              {errors.nip_email && (
                <span className="text-xs font-bold text-status-alpha-text">
                  {errors.nip_email.message}
                </span>
              )}
              <div className="flex items-center gap-1.5 text-ink-muted">
                <Info className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                <span className="text-[12px] font-medium text-ink-muted">
                  Harus unik dan aktif untuk login ke aplikasi presensi
                </span>
              </div>
            </div>

            {/* Role Pengguna */}
            <div className="flex flex-col gap-2">
              <label className="text-[14px] font-extrabold text-ink flex items-center gap-1">
                Role Pengguna <span className="text-tomato">*</span>
              </label>
              <Controller
                control={control}
                name="role"
                render={({ field }) => (
                  <div className="flex items-center gap-2 max-w-[420px] bg-sky-tint/60 border border-[#DCE3F5]/60 p-1.5 rounded-2xl select-none">
                    <button
                      type="button"
                      onClick={() => field.onChange('user')}
                      className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-6 rounded-full font-extrabold text-[15px] cursor-pointer transition-all ${
                        field.value === 'user'
                          ? 'bg-ink text-white shadow-[0_2px_0_rgba(14,26,68,0.22)]'
                          : 'bg-transparent text-ink-muted hover:text-ink'
                      }`}
                    >
                      <UserIcon className="w-[18px] h-[18px]" />
                      <span>User</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => field.onChange('admin')}
                      className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-6 rounded-full font-extrabold text-[15px] cursor-pointer transition-all ${
                        field.value === 'admin'
                          ? 'bg-ink text-white shadow-[0_2px_0_rgba(14,26,68,0.22)]'
                          : 'bg-transparent text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Shield className="w-[18px] h-[18px]" />
                      <span>Admin</span>
                    </button>
                  </div>
                )}
              />
              <p className="text-[12px] font-medium text-ink-muted mt-1">
                Peran User memiliki hak akses melakukan scan QR presensi dan chat admin.
              </p>
            </div>

            {/* Foto Profil */}
            <div className="flex flex-col gap-2 pt-1">
              <label className="text-[14px] font-extrabold text-ink">
                Foto Profil (Opsional)
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 bg-[#FBFDFF] border-2 border-dashed border-[#B9C4E8] p-4 rounded-[16px]">
                {fotoPreview ? (
                  <img
                    src={fotoPreview}
                    alt={watchedNama || 'Preview'}
                    className="shrink-0 w-12 h-12 rounded-full object-cover border border-[#B9C4E8] shadow-sm ring-2 ring-white"
                  />
                ) : (
                  <div className="relative shrink-0 w-12 h-12 rounded-full bg-surface-tint border border-[#B9C4E8] flex items-center justify-center shadow-sm ring-2 ring-white">
                    {initials ? (
                      <span className="font-display font-extrabold text-[16px] text-ink">
                        {initials}
                      </span>
                    ) : (
                      <UserIcon className="w-5 h-5 text-ink-soft" />
                    )}
                  </div>
                )}

                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white border-[1.5px] border-[#C3CEE8] text-ink font-bold text-[14px] shadow-[0_2px_0_rgba(14,26,68,0.06)] hover:bg-surface-subtle transition-all cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Pilih foto</span>
                    </button>
                    {selectedFoto && (
                      <span className="text-xs font-semibold text-status-hadir-text truncate max-w-[220px]">
                        {selectedFoto.name}
                      </span>
                    )}
                  </div>
                  <span className="text-[12px] font-medium text-ink-muted">
                    Format JPG, PNG, atau WebP, maks. 2 MB
                  </span>
                  {fotoError && (
                    <span className="text-xs font-bold text-status-alpha-text">{fotoError}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Password Awal */}
            <div className="flex flex-col gap-2">
              <label
                htmlFor="password-awal"
                className="text-[14px] font-extrabold text-ink flex items-center gap-1"
              >
                Password Awal <span className="text-tomato">*</span>
              </label>
              <div className="relative">
                <input
                  id="password-awal"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Masukkan password awal (min. 8 karakter)"
                  {...register('password')}
                  className="w-full h-[52px] pl-4 pr-12 rounded-[16px] bg-white border-2 border-[#DCE3F5] text-ink text-[15px] font-medium outline-none transition-all placeholder:text-ink-muted focus:border-sky focus:bg-surface-subtle/40 tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center text-ink-muted hover:text-ink cursor-pointer transition-colors"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {errors.password && (
                <span className="text-xs font-bold text-status-alpha-text">
                  {errors.password.message}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: Data profil */}
        <div className="bg-white border border-[#DCE3F5] rounded-[24px] p-6 sm:p-8 shadow-(--shadow-card) relative">
          <div className="flex items-center justify-between gap-4 mb-6 border-b border-[#DCE3F5]/60 pb-5">
            <div>
              <h3 className="font-display text-[20px] text-ink font-extrabold tracking-[-0.02em]">
                Data profil
              </h3>
              <p className="text-[13px] text-ink-muted mt-1 font-medium">
                Atribut kepegawaian dan struktur organisasi.
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-surface-subtle text-ink-muted font-extrabold text-[11px] uppercase tracking-wider shrink-0">
              Semua opsional
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="flex flex-col gap-2">
              <label htmlFor="nik" className="text-[14px] font-extrabold text-ink">
                Nomor Induk Karyawan (NIK)
              </label>
              <div className="relative">
                <input
                  id="nik"
                  type="text"
                  {...register('nik')}
                  placeholder="Contoh: KRY-2024-0891"
                  className="tabular-nums w-full h-[52px] pl-4 pr-11 rounded-[16px] bg-white border-2 border-[#DCE3F5] text-ink text-[15px] font-medium outline-none transition-all placeholder:text-ink-muted focus:border-sky focus:bg-surface-subtle/40"
                />
                <Hash className="w-[18px] h-[18px] text-ink-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="jabatan" className="text-[14px] font-extrabold text-ink">
                Jabatan
              </label>
              <div className="relative">
                <input
                  id="jabatan"
                  type="text"
                  {...register('jabatan')}
                  placeholder="Contoh: Staff Operasional"
                  className="w-full h-[52px] pl-4 pr-11 rounded-[16px] bg-white border-2 border-[#DCE3F5] text-ink text-[15px] font-medium outline-none transition-all placeholder:text-ink-muted focus:border-sky focus:bg-surface-subtle/40"
                />
                <Briefcase className="w-[18px] h-[18px] text-ink-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="departemen" className="text-[14px] font-extrabold text-ink">
                Departemen
              </label>
              <div className="relative">
                <input
                  id="departemen"
                  type="text"
                  {...register('departemen')}
                  placeholder="Contoh: Operasional & Logistik"
                  className="w-full h-[52px] pl-4 pr-11 rounded-[16px] bg-white border-2 border-[#DCE3F5] text-ink text-[15px] font-medium outline-none transition-all placeholder:text-ink-muted focus:border-sky focus:bg-surface-subtle/40"
                />
                <Building2 className="w-[18px] h-[18px] text-ink-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="penempatan" className="text-[14px] font-extrabold text-ink">
                Penempatan
              </label>
              <div className="relative">
                <input
                  id="penempatan"
                  type="text"
                  list="penempatan-options-create"
                  {...register('penempatan')}
                  placeholder="Contoh: Kantor Pusat Jakarta"
                  className="w-full h-[52px] pl-4 pr-11 rounded-[16px] bg-white border-2 border-[#DCE3F5] text-ink text-[15px] font-medium outline-none transition-all placeholder:text-ink-muted focus:border-sky focus:bg-surface-subtle/40"
                />
                <datalist id="penempatan-options-create">
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.nama} />
                  ))}
                </datalist>
                <MapPin className="w-[18px] h-[18px] text-ink-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="atasan" className="text-[14px] font-extrabold text-ink">
                Atasan Langsung
              </label>
              <div className="relative">
                <input
                  id="atasan"
                  type="text"
                  {...register('atasan_langsung')}
                  placeholder="Contoh: Bambang Wicaksono"
                  className="w-full h-[52px] pl-4 pr-11 rounded-[16px] bg-white border-2 border-[#DCE3F5] text-ink text-[15px] font-medium outline-none transition-all placeholder:text-ink-muted focus:border-sky focus:bg-surface-subtle/40"
                />
                <UserCheck className="w-[18px] h-[18px] text-ink-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="flex items-start gap-3 p-4 rounded-[16px] bg-sky-tint border border-[#C3CEE8]/50 text-status-izin-text self-end">
              <Info className="w-5 h-5 shrink-0 text-sky mt-0.5" />
              <div className="flex flex-col">
                <span className="text-[14px] font-extrabold leading-snug">
                  Visibilitas Karyawan
                </span>
                <p className="text-[12px] font-medium mt-0.5 leading-relaxed">
                  Data profil tampil di halaman Setting karyawan (hanya baca).
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Jadwal kerja */}
        <div className="bg-white border border-[#DCE3F5] rounded-[24px] p-6 sm:p-8 shadow-(--shadow-card) relative">
          <div className="flex items-center justify-between gap-4 mb-6 border-b border-[#DCE3F5]/60 pb-5">
            <div>
              <h3 className="font-display text-[20px] text-ink font-extrabold tracking-[-0.02em]">
                Jadwal kerja
              </h3>
              <p className="text-[13px] text-ink-muted mt-1 font-medium">
                Atur hari operasional dan shift default karyawan.
              </p>
            </div>
            <div className="w-9 h-9 rounded-full bg-surface-subtle flex items-center justify-center text-ink-muted shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>
          </div>

          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="tgl-mulai"
                  className="text-[14px] font-extrabold text-ink flex items-center gap-1"
                >
                  Tanggal Mulai Kerja{' '}
                  {selectedRole === 'user' && <span className="text-tomato">*</span>}
                </label>
                <input
                  id="tgl-mulai"
                  type="date"
                  {...register('tanggal_mulai')}
                  className="tabular-nums w-full h-[52px] px-4 rounded-[16px] bg-white border-2 border-[#DCE3F5] text-ink text-[15px] font-medium outline-none transition-all focus:border-sky focus:bg-surface-subtle/40"
                />
                {errors.tanggal_mulai && (
                  <span className="text-xs font-bold text-status-alpha-text">
                    {errors.tanggal_mulai.message}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="tgl-berhenti" className="text-[14px] font-extrabold text-ink">
                  Tanggal Berhenti (Opsional)
                </label>
                <input
                  id="tgl-berhenti"
                  type="date"
                  {...register('tanggal_berhenti')}
                  className="tabular-nums w-full h-[52px] px-4 rounded-[16px] bg-white border-2 border-[#DCE3F5] text-ink text-[15px] font-medium outline-none transition-all focus:border-sky focus:bg-surface-subtle/40"
                />
              </div>
            </div>

            {/* Hari Kerja Aktif */}
            <div className="flex flex-col gap-2 pt-1">
              <label className="text-[14px] font-extrabold text-ink flex items-center gap-1">
                Hari Kerja Aktif{' '}
                {selectedRole === 'user' && <span className="text-tomato">*</span>}
              </label>
              <p className="text-[12px] font-medium text-ink-muted">
                Hari di mana karyawan terjadwal presensi. Hari tidak terpilih akan dianggap libur.
              </p>
              <Controller
                control={control}
                name="hari_kerja"
                render={({ field }) => {
                  const selected = field.value || [];
                  const toggleDay = (num) => {
                    if (selected.includes(num)) {
                      field.onChange(selected.filter((d) => d !== num));
                    } else {
                      field.onChange([...selected, num].sort((a, b) => a - b));
                    }
                  };
                  return (
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      {DAYS.map((day) => {
                        const checked = selected.includes(day.num);
                        return (
                          <button
                            key={day.num}
                            type="button"
                            onClick={() => toggleDay(day.num)}
                            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-[13px] font-extrabold cursor-pointer select-none transition-all ${
                              checked
                                ? 'bg-ink text-white shadow-[0_3px_0_rgba(14,26,68,0.22)] hover:translate-y-[1px]'
                                : 'bg-white border border-[#DCE3F5] text-ink-muted hover:bg-surface-subtle'
                            }`}
                          >
                            {checked ? (
                              <Check className="w-4 h-4 text-butter shrink-0" />
                            ) : (
                              <span className="w-4 h-4 rounded-full border border-ink-muted/30 bg-surface-subtle shrink-0" />
                            )}
                            <span>{day.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                }}
              />
              {errors.hari_kerja && (
                <span className="text-xs font-bold text-status-alpha-text">
                  {errors.hari_kerja.message}
                </span>
              )}
            </div>

            {/* Shift Default */}
            <div className="flex flex-col gap-2 pt-1">
              <label
                htmlFor="shift-default"
                className="text-[14px] font-extrabold text-ink flex items-center gap-1"
              >
                Shift Default{' '}
                {selectedRole === 'user' && <span className="text-tomato">*</span>}
              </label>
              <div className="relative max-w-[500px]">
                <Clock className="w-[18px] h-[18px] text-ink-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="shift-default"
                  {...register('shift_default_id')}
                  className="tabular-nums w-full h-[52px] pl-12 pr-10 rounded-[16px] bg-white border-2 border-[#DCE3F5] text-ink text-[15px] font-extrabold appearance-none outline-none transition-all focus:border-sky focus:bg-surface-subtle/40 cursor-pointer"
                >
                  <option value="">Pilih Shift</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.nama} ({String(s.jam_masuk).slice(0, 5)} -{' '}
                      {String(s.jam_pulang).slice(0, 5)})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-5 h-5 text-ink absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              {errors.shift_default_id && (
                <span className="text-xs font-bold text-status-alpha-text">
                  {errors.shift_default_id.message}
                </span>
              )}
              <p className="text-[12px] font-medium text-ink-muted">
                Shift ini akan otomatis diterapkan pada hari kerja yang dipilih.
              </p>
            </div>
          </div>
        </div>

        {/* Form Action Footer */}
        <div className="bg-white border border-[#DCE3F5] p-4 sm:p-5 rounded-[20px] shadow-(--shadow-card) flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/users')}
            className="h-[48px] px-7 rounded-full bg-white border-[1.5px] border-[#C3CEE8] text-ink font-extrabold text-[15px] hover:bg-surface-subtle hover:translate-y-[1px] transition-all flex items-center justify-center text-center cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="h-[48px] px-7 rounded-full bg-ink text-white font-extrabold text-[15px] shadow-[0_4px_0_rgba(14,26,68,0.22)] hover:bg-ink-soft hover:translate-y-[1px] transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {createMutation.isPending ? (
              <Loader2 className="w-[18px] h-[18px] text-butter animate-spin" />
            ) : (
              <UserPlus className="w-[18px] h-[18px] text-butter" />
            )}
            <span>Simpan User</span>
          </button>
        </div>
      </form>
    </div>
  );
}
