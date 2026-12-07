import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import {
  Search,
  UserPlus,
  ChevronLeft,
  ChevronRight,
  Mail,
  Loader2,
} from 'lucide-react';
import { api } from '../../lib/api';
import { TableSkeleton } from '../../components/SkeletonLoader';
import { useRowAnimation } from '../../hooks/useRowAnimation';

const AVATAR_TONES = [
  'bg-ink text-white shadow-[0_2px_0_rgba(14,26,68,0.15)]',
  'bg-status-sakit-text text-white shadow-[0_2px_0_rgba(91,63,168,0.2)]',
  'bg-sky text-white shadow-[0_2px_0_rgba(74,144,240,0.25)]',
  'bg-pink text-white shadow-[0_2px_0_rgba(255,138,208,0.3)]',
  'bg-butter text-ink shadow-[0_2px_0_rgba(14,26,68,0.1)]',
  'bg-saffron text-white shadow-[0_2px_0_rgba(255,176,32,0.3)]',
  'bg-ink-soft text-white shadow-[0_2px_0_rgba(14,26,68,0.15)]',
];

export default function UsersPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState('');
  // Nilai pencarian yang dipakai query (debounce agar tidak fetch tiap ketikan).
  const [querySearch, setQuerySearch] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [toastMsg, setToastMsg] = useState(location.state?.toast || '');
  const usersBodyRef = useRef(null);

  useEffect(() => {
    if (location.state?.toast) {
      setToastMsg(location.state.toast);
      const timer = setTimeout(() => setToastMsg(''), 3500);
      return () => clearTimeout(timer);
    }
  }, [location.state?.toast]);

  // Debounce input pencarian: tabel tetap tampil, filter berjalan setelah user berhenti mengetik.
  useEffect(() => {
    const id = setTimeout(() => setQuerySearch(search), 250);
    return () => clearTimeout(id);
  }, [search]);

  const queryStr = useMemo(() => {
    const p = new URLSearchParams();
    p.set('page', String(page));
    p.set('limit', '10');
    if (querySearch.trim()) p.set('search', querySearch.trim());
    if (role !== 'all') p.set('role', role);
    if (status !== 'all') p.set('status', status);
    return p.toString();
  }, [page, querySearch, role, status]);

  const {
    data: usersRes,
    isLoading,
    isPlaceholderData: searchPending,
  } = useQuery({
    queryKey: ['admin', 'users', queryStr],
    queryFn: () => api(`/admin/users?${queryStr}`),
    // Jangan kosongkan tabel saat query pencarian baru dimuat.
    placeholderData: keepPreviousData,
  });

  const users = usersRes?.data?.users || [];
  const pagination = usersRes?.data?.pagination || { page: 1, limit: 10, total_pages: 1, total: 0 };
  const limitNum = pagination.limit || 10;
  const startEntry = pagination.total === 0 ? 0 : (pagination.page - 1) * limitNum + 1;
  const endEntry = Math.min(pagination.page * limitNum, pagination.total);

  const pageNumbers = useMemo(() => {
    const totalPages = Math.max(1, pagination.total_pages || 1);
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = new Set([1, totalPages, page - 1, page, page + 1]);
    return [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  }, [pagination.total_pages, page]);

  useRowAnimation(usersBodyRef, {
    selector: 'tr[data-anim-id]',
    direction: 'top',
    deps: [users],
    resetKey: `${page}-${role}-${status}-${querySearch}`,
    // Saat filter sedang dimuat, baris lama tetap tampil; animasi jalan setelah data baru tiba.
    enabled: !isLoading && !searchPending,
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
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Cari nama atau NIP/email..."
              className="w-full pl-10 pr-10 py-2.5 rounded-full border-2 border-border text-sm font-medium text-ink focus:outline-none focus:border-ink"
            />
            {searchPending && (
              <Loader2 className="w-4 h-4 text-ink-muted absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin" />
            )}
          </div>

          <select
            value={role}
            onChange={(e) => {
              setPage(1);
              setRole(e.target.value);
            }}
            className="px-4 py-2.5 rounded-full border-2 border-border text-sm font-bold text-ink focus:outline-none focus:border-ink min-w-[170px]"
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
            className="px-4 py-2.5 rounded-full border-2 border-border text-sm font-bold text-ink focus:outline-none focus:border-ink min-w-[170px]"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => navigate('/admin/users/new')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft active:translate-y-[2px] transition-all cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Tambah User</span>
        </button>
      </div>

      {/* Table */}
      {isLoading && !usersRes ? (
        <TableSkeleton />
      ) : (
        <div className="w-full bg-white rounded-2xl border border-border shadow-[0_8px_0_rgba(14,26,68,0.10)] overflow-hidden flex flex-col">
          <div className="w-full overflow-x-auto">
            <table className="w-full border-collapse text-left min-w-[860px]">
              <thead>
                <tr className="h-12 border-b border-border text-[12px] tracking-wider uppercase text-ink-soft select-none bg-white">
                  <th className="py-0 px-5 font-extrabold w-[32%] bg-white">NAMA</th>
                  <th className="py-0 px-5 font-extrabold w-[26%]">NIP / EMAIL</th>
                  <th className="py-0 px-4 font-extrabold w-[13%]">ROLE</th>
                  <th className="py-0 px-4 font-extrabold w-[13%]">SHIFT</th>
                  <th className="py-0 px-4 font-extrabold w-[12%]">STATUS</th>
                  <th className="py-0 pr-5 pl-2 font-extrabold text-right w-[4%]" />
                </tr>
              </thead>
              <tbody ref={usersBodyRef} className="divide-y divide-[#EDF1FB]">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-5 text-center text-sm text-ink-muted font-medium">
                      Tidak ada pengguna yang cocok dengan filter.
                    </td>
                  </tr>
                ) : (
                  users.map((u, idx) => {
                    const initials = (u.nama || '?')
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();
                    const avatarTone = !u.aktif
                      ? 'bg-mist text-ink-muted'
                      : AVATAR_TONES[(u.id ?? idx) % AVATAR_TONES.length];
                    const subtitle = u.jabatan || u.departemen || '-';

                    return (
                      <tr
                        key={u.id}
                        data-anim-id={u.id}
                        onClick={() => navigate(`/admin/users/${u.id}`)}
                        className={`h-16 transition-colors cursor-pointer group whitespace-nowrap ${
                          u.aktif ? 'hover:bg-[#F7FAFF]' : 'hover:bg-[#FFF9F9] opacity-75'
                        }`}
                      >
                        <td className="px-5 py-2">
                          <div className="flex items-center gap-3">
                            {u.foto_profil_url ? (
                              <img
                                src={u.foto_profil_url}
                                alt={u.nama}
                                className="w-10 h-10 rounded-full object-cover shrink-0 ring-2 ring-white shadow-sm"
                              />
                            ) : (
                              <div
                                className={`w-10 h-10 rounded-full font-bold text-[13px] flex items-center justify-center shrink-0 ring-2 ring-white ${avatarTone}`}
                              >
                                {initials}
                              </div>
                            )}
                            <div className="flex flex-col min-w-0">
                              <span
                                className={`text-[14px] font-bold transition-colors truncate ${
                                  u.aktif
                                    ? 'text-ink group-hover:text-sky'
                                    : 'text-ink-muted group-hover:text-ink'
                                }`}
                              >
                                {u.nama}
                              </span>
                              <span
                                className={`text-[12px] truncate ${
                                  u.aktif ? 'text-ink-muted' : 'text-ink-muted/80'
                                }`}
                              >
                                {subtitle}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-2">
                          <div
                            className={`flex items-center gap-1.5 text-[13px] tabular-nums ${
                              u.aktif ? 'text-ink-soft' : 'text-ink-muted'
                            }`}
                          >
                            <Mail
                              className={`w-4 h-4 shrink-0 ${
                                u.aktif ? 'text-ink-muted' : 'text-ink-muted/70'
                              }`}
                            />
                            <span className="truncate">{u.nip_email}</span>
                          </div>
                        </td>
                        <td className="px-4 py-2">
                          <span
                            className={`inline-flex items-center text-[11px] font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                              u.role === 'admin'
                                ? 'bg-ink text-white shadow-[0_2px_0_rgba(14,26,68,0.2)]'
                                : u.aktif
                                  ? 'bg-sky-tint text-status-izin-text'
                                  : 'bg-border text-ink-muted'
                            }`}
                          >
                            {u.role === 'admin' ? 'ADMIN' : 'USER'}
                          </span>
                        </td>
                        <td className="px-4 py-2">
                          {u.nama_shift ? (
                            <span
                              className={`text-[13px] font-medium ${
                                u.aktif ? 'text-ink' : 'text-ink-muted'
                              }`}
                            >
                              {u.nama_shift}
                            </span>
                          ) : (
                            <span className="text-[13px] text-ink-muted font-bold">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2">
                          <span
                            className={`inline-flex items-center gap-1.5 text-[12px] font-extrabold px-3 py-1 rounded-full uppercase ${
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
                            <span>{u.aktif ? 'AKTIF' : 'NONAKTIF'}</span>
                          </span>
                        </td>
                        <td className="pr-5 pl-2 py-2 text-right">
                          <ChevronRight className="w-5 h-5 inline-block text-ink-muted group-hover:text-ink transition-transform group-hover:translate-x-0.5" />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {pagination.total > 0 && (
            <div className="h-[60px] px-5 bg-white border-t border-border flex items-center justify-between gap-4">
              <div className="text-[13px] text-ink-muted font-semibold tabular-nums">
                Menampilkan <span className="font-bold text-ink">{startEntry}-{endEntry}</span> dari{' '}
                <span className="font-bold text-ink">{pagination.total}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Halaman sebelumnya"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer border border-transparent hover:border-border disabled:opacity-30 disabled:cursor-default"
                >
                  <ChevronLeft className="w-[18px] h-[18px]" />
                </button>
                {pageNumbers.map((num, i) => {
                  const prevNum = pageNumbers[i - 1];
                  const showEllipsis = prevNum && num - prevNum > 1;
                  return (
                    <React.Fragment key={num}>
                      {showEllipsis && (
                        <span className="px-1 text-xs font-bold text-ink-muted">...</span>
                      )}
                      <button
                        type="button"
                        onClick={() => setPage(num)}
                        className={`w-9 h-9 rounded-full text-[13px] font-bold flex items-center justify-center transition-colors ${
                          num === pagination.page
                            ? 'bg-ink text-white shadow-[0_2px_0_rgba(14,26,68,0.2)] cursor-default'
                            : 'text-ink hover:bg-surface-subtle cursor-pointer border border-transparent hover:border-border'
                        }`}
                      >
                        {num}
                      </button>
                    </React.Fragment>
                  );
                })}
                <button
                  type="button"
                  aria-label="Halaman berikutnya"
                  disabled={page >= pagination.total_pages}
                  onClick={() => setPage((p) => Math.min(pagination.total_pages, p + 1))}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-ink hover:text-ink-soft hover:bg-surface-subtle transition-colors cursor-pointer border border-transparent hover:border-border disabled:opacity-30 disabled:text-ink-muted disabled:cursor-default"
                >
                  <ChevronRight className="w-[18px] h-[18px]" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
