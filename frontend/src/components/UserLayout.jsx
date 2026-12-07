import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ChevronsUpDown, LayoutDashboard, LogOut, Menu, Settings, X } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);
import { api } from '../lib/api';
import { clearAuthSession, getAuthToken, getAuthUser } from '../lib/auth';
import { getSocket, disconnectSocket } from '../lib/socket';
import { initialsOf } from '../lib/format';
import { Logo } from './Logo';
import { ErrorBoundary } from './ErrorBoundary';
import { UserPageSkeleton } from './SkeletonLoader';

function Avatar({ src, name }) {
  return (
    <span className="relative inline-flex shrink-0">
      {src ? (
        <img
          src={src}
          alt={name ? `Foto profil ${name}` : 'Foto profil'}
          className="size-9 rounded-full border border-white/20 object-cover shrink-0"
        />
      ) : (
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-full border border-white/20 bg-butter font-display text-xs font-extrabold text-ink"
        >
          {initialsOf(name)}
        </span>
      )}
    </span>
  );
}

/**
 * Menu navbar user. Bentuknya mengikuti item sidebar admin: teks (tanpa ikon),
 * sudut membulat, dan latar tipis hanya saat pointer mengarah ke menu. Menu
 * aktif ditandai penanda butter yang diputar menjadi garis bawah karena navbar
 * disusun horizontal.
 */
function NavItem({ to, children, badge = 0 }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `relative inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-3 sm:px-4 text-[13px] sm:text-sm font-bold whitespace-nowrap outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-white/30 ${
          isActive
            ? 'bg-white/[0.10] text-white'
            : 'text-white/55 hover:bg-white/[0.08] hover:text-white'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            aria-hidden="true"
            className={`absolute bottom-0 left-1/2 h-[3px] w-5 -translate-x-1/2 rounded-full bg-butter transition-opacity duration-150 ${
              isActive ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <span>{children}</span>
          {badge > 0 && (
            <span
              aria-label={`${badge} pesan belum dibaca`}
              className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-tomato px-1.5 text-[11px] font-extrabold leading-tight tabular-nums text-ink"
            >
              {badge > 99 ? '99+' : badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

/**
 * Layout semua halaman user: navbar + badge chat + dropdown profil.
 * Koneksi WebSocket dibuka di sini (bukan per halaman) dan tidak diputus saat
 * berpindah halaman, sesuai PRD 9.1.
 */
export default function UserLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const token = getAuthToken();
  const cachedUser = getAuthUser();
  const isAdmin = cachedUser?.role === 'admin';

  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const hoverTimer = useRef(null);
  const lenisRef = useRef(null);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileNavOpen]);

  const hasSession = Boolean(token && cachedUser);

  useEffect(() => {
    if (!hasSession) navigate('/login', { replace: true });
  }, [hasSession, navigate, location.pathname]);

  // Lenis smooth scroll, sama seperti halaman admin.
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.0,
      smoothWheel: true,
      allowNestedScroll: 'smooth',
      prevent: (node) => Boolean(node?.closest?.('[data-lenis-prevent], [role="dialog"]')),
    });
    lenisRef.current = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    let rafId;
    function raf(time) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (lenisRef.current) lenisRef.current.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);
  }, [location.pathname]);

  // Profil dipakai untuk navbar (foto/nama/jabatan).
  // Bukan useSuspenseQuery: navbar harus langsung tampil dari sesi tersimpan.
  const { data: meRes } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => api('/auth/me'),
    enabled: hasSession,
  });

  // Menu Chat Admin disembunyikan untuk admin di halaman user (PRD 3 & 6)
  const { data: unreadRes } = useQuery({
    queryKey: ['user', 'chat', 'unread'],
    queryFn: () => api('/chat/unread'),
    enabled: hasSession && !isAdmin,
  });

  const me = meRes?.data?.user || cachedUser || {};
  const unreadCount = Number(unreadRes?.data?.unread ?? 0);
  const isChatPage = location.pathname === '/chat';

  // Badge & pesan baru realtime (koneksi dibagi seluruh halaman user).
  useEffect(() => {
    if (!hasSession) return;
    const socket = getSocket();
    if (!socket) return;

    const handleUnread = (payload) => {
      // Admin menerima dua jenis event di room yang sama: hitungan pribadinya
      // dan total unread seluruh percakapan (room `admins`). Untuk admin,
      // cukup muat ulang agar badge menampilkan angka percakapan pribadinya.
      if (isAdmin) {
        queryClient.invalidateQueries({ queryKey: ['user', 'chat', 'unread'] });
        return;
      }
      if (typeof payload?.unread === 'number') {
        queryClient.setQueryData(['user', 'chat', 'unread'], (old) => ({
          ...(old || { status: 'success' }),
          data: { ...(old?.data || {}), unread: payload.unread },
        }));
      } else {
        queryClient.invalidateQueries({ queryKey: ['user', 'chat', 'unread'] });
      }
    };

    const handleNewMessage = (msg) => {
      // Pesan yang dikirim sendiri dari halaman ini sudah tampil optimistis.
      if (msg?.pengirim_role === 'admin') {
        queryClient.invalidateQueries({ queryKey: ['user', 'chat', 'messages'] });
      }
    };

    const handleSessionUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['attendance', 'day'] });
    };

    const handleAdminChatUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['user', 'chat', 'messages'] });
    };

    socket.on('unread:update', handleUnread);
    socket.on('message:new', handleNewMessage);
    socket.on('session:updated', handleSessionUpdated);
    socket.on('settings:admin_chat_updated', handleAdminChatUpdated);

    return () => {
      socket.off('unread:update', handleUnread);
      socket.off('message:new', handleNewMessage);
      socket.off('session:updated', handleSessionUpdated);
      socket.off('settings:admin_chat_updated', handleAdminChatUpdated);
    };
  }, [hasSession, isAdmin, queryClient]);

  const handleLogout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // Tetap logout lokal walau request gagal.
    } finally {
      disconnectSocket();
      clearAuthSession();
      queryClient.clear();
      navigate('/login', { replace: true });
    }
  }, [navigate, queryClient]);

  const openOnHover = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    setMenuOpen(true);
  }, []);

  const closeOnHoverOut = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    hoverTimer.current = setTimeout(() => setMenuOpen(false), 160);
  }, []);

  useEffect(() => () => hoverTimer.current && clearTimeout(hoverTimer.current), []);

  const displayName = me?.nama || cachedUser?.nama || 'Karyawan';
  const subLabel = useMemo(() => {
    if (isAdmin) return 'Admin';
    return me?.jabatan || 'Karyawan';
  }, [isAdmin, me?.jabatan]);

  // Belum ada sesi: cukup tampilkan kerangka, jangan jalankan query terproteksi.
  if (!hasSession) {
    return (
      <div className="min-h-screen bg-paper">
        <UserPageSkeleton />
      </div>
    );
  }

  return (
    <div
      className={`bg-paper text-ink flex flex-col selection:bg-butter selection:text-ink ${
        isChatPage ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
      }`}
    >
      {/* Mobile Navbar (bentuk floating pill hitam seperti desktop + dropdown hitam baris dari atas) */}
      {!isChatPage && (
        <header className="sticky top-0 z-50 sm:hidden bg-paper px-3 pb-2 pt-3">
          <button
            type="button"
            aria-label="Tutup menu navigasi"
            aria-hidden={!mobileNavOpen}
            tabIndex={mobileNavOpen ? 0 : -1}
            onClick={() => setMobileNavOpen(false)}
            className={`fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px] transition-opacity duration-300 ease-out ${
              mobileNavOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
          />

          <div className="relative z-50">
            <div className="flex h-16 items-center justify-between gap-2 rounded-[26px] border border-white/10 bg-[#0B0B0F] px-3 text-white/65 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)]">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen((prev) => !prev)}
                  aria-label={mobileNavOpen ? 'Tutup menu' : 'Buka menu'}
                  aria-expanded={mobileNavOpen}
                  className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.08] border border-white/10 text-white hover:bg-white/[0.14] active:scale-95 transition-all cursor-pointer shrink-0"
                >
                  <Menu
                    className={`w-5 h-5 transition-all duration-200 ${
                      mobileNavOpen ? 'scale-75 rotate-90 opacity-0' : 'scale-100 rotate-0 opacity-100'
                    }`}
                    aria-hidden="true"
                  />
                  <X
                    className={`w-5 h-5 absolute transition-all duration-200 ${
                      mobileNavOpen ? 'scale-100 rotate-0 opacity-100' : 'scale-75 -rotate-90 opacity-0'
                    }`}
                    aria-hidden="true"
                  />
                </button>
                <NavLink
                  to="/absensi"
                  aria-label="AbsensiQR"
                  className="inline-flex h-10 shrink-0 items-center px-1 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                >
                  <span className="inline-flex items-center -translate-y-[1px]">
                    <Logo variant="dark" />
                  </span>
                </NavLink>
              </div>

              <button
                type="button"
                onClick={() => navigate('/setting')}
                aria-label={`Profil ${displayName}`}
                className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/30 cursor-pointer"
              >
                <Avatar src={me?.foto_profil_url} name={displayName} />
              </button>
            </div>

            <nav
              aria-label="Navigasi mobile"
              aria-hidden={!mobileNavOpen}
              inert={!mobileNavOpen || undefined}
              className={`absolute inset-x-0 top-full mt-2 z-50 grid origin-top rounded-[24px] border bg-[#0B0B0F] text-white/70 overflow-hidden transition-[grid-template-rows,opacity,transform,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                mobileNavOpen
                  ? 'grid-rows-[1fr] opacity-100 translate-y-0 border-white/10 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.65)] pointer-events-auto'
                  : 'grid-rows-[0fr] opacity-0 -translate-y-2 border-transparent shadow-none pointer-events-none'
              }`}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="flex flex-col p-2 gap-1">
                  <NavLink
                    to="/absensi"
                    onClick={() => setMobileNavOpen(false)}
                    className={({ isActive }) =>
                      `relative flex items-center justify-between px-4 py-3 rounded-2xl text-[15px] font-bold transition-colors ${
                        isActive
                          ? 'bg-white/[0.10] text-white'
                          : 'text-white/65 hover:bg-white/[0.08] hover:text-white'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className="flex items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className={`h-4 w-[3px] rounded-full bg-butter transition-opacity ${
                              isActive ? 'opacity-100' : 'opacity-0'
                            }`}
                          />
                          <span>Absensi</span>
                        </span>
                      </>
                    )}
                  </NavLink>

                  {!isAdmin && (
                    <NavLink
                      to="/chat"
                      onClick={() => setMobileNavOpen(false)}
                      className={({ isActive }) =>
                        `relative flex items-center justify-between px-4 py-3 rounded-2xl text-[15px] font-bold transition-colors ${
                          isActive
                            ? 'bg-white/[0.10] text-white'
                            : 'text-white/65 hover:bg-white/[0.08] hover:text-white'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span className="flex items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={`h-4 w-[3px] rounded-full bg-butter transition-opacity ${
                                isActive ? 'opacity-100' : 'opacity-0'
                              }`}
                            />
                            <span>Chat Admin</span>
                          </span>
                          {unreadCount > 0 && (
                            <span className="inline-flex h-5 min-w-[22px] items-center justify-center rounded-full bg-tomato px-1.5 text-[11px] font-extrabold tabular-nums text-ink">
                              {unreadCount > 99 ? '99+' : unreadCount}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  )}

                  <NavLink
                    to="/setting"
                    onClick={() => setMobileNavOpen(false)}
                    className={({ isActive }) =>
                      `relative flex items-center justify-between px-4 py-3 rounded-2xl text-[15px] font-bold transition-colors ${
                        isActive
                          ? 'bg-white/[0.10] text-white'
                          : 'text-white/65 hover:bg-white/[0.08] hover:text-white'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <span className="flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`h-4 w-[3px] rounded-full bg-butter transition-opacity ${
                            isActive ? 'opacity-100' : 'opacity-0'
                          }`}
                        />
                        <span>Setting</span>
                      </span>
                    )}
                  </NavLink>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileNavOpen(false);
                        navigate('/admin');
                      }}
                      className="flex items-center gap-2.5 px-4 py-3 rounded-2xl text-[15px] font-bold text-white/65 hover:bg-white/[0.08] hover:text-white transition-colors text-left cursor-pointer"
                    >
                      <LayoutDashboard className="size-4 shrink-0" aria-hidden="true" />
                      <span>Kembali ke Admin</span>
                    </button>
                  )}

                  <div className="my-1 h-px bg-white/10 mx-2" />

                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      handleLogout();
                    }}
                    className="flex items-center gap-2.5 px-4 py-3 rounded-2xl text-[15px] font-bold text-tomato hover:bg-tomato/15 transition-colors text-left cursor-pointer"
                  >
                    <LogOut className="size-4 shrink-0" aria-hidden="true" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            </nav>
          </div>
        </header>
      )}

      {/* Desktop Navbar (tetap floating pill dark) */}
      <header className="hidden sm:block sticky top-0 z-50 bg-paper px-4 pb-2 pt-3">
        <div className="mx-auto w-full max-w-[1240px]">
          <div className="flex h-[68px] items-center justify-between gap-2 rounded-[26px] border border-white/10 bg-[#0B0B0F] px-3 text-white/65 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)]">
            <div className="flex min-w-0 items-center gap-3">
              <NavLink
                to="/absensi"
                aria-label="AbsensiQR"
                className="inline-flex h-10 shrink-0 items-center px-1.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/30"
              >
                <span className="inline-flex items-center -translate-y-[1px]">
                  <Logo variant="dark" />
                </span>
              </NavLink>

              <nav
                className="flex min-w-0 items-center gap-1"
                aria-label="Navigasi utama"
              >
                <NavItem to="/absensi">Absensi</NavItem>
                {!isAdmin && (
                  <NavItem to="/chat" badge={unreadCount}>
                    Chat Admin
                  </NavItem>
                )}
              </nav>
            </div>

            <DropdownMenu.Root open={menuOpen} onOpenChange={setMenuOpen} modal={false}>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  onMouseEnter={openOnHover}
                  onMouseLeave={closeOnHoverOut}
                  aria-label={`Menu profil ${displayName}`}
                  className={`group/profile flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl p-1.5 text-left outline-none transition-colors sm:pr-2 ${
                    menuOpen ? 'bg-white/[0.10]' : 'hover:bg-white/[0.08]'
                  }`}
                >
                  <Avatar src={me?.foto_profil_url} name={displayName} />
                  <span className="hidden max-w-[140px] flex-col leading-tight sm:flex">
                    <span className="truncate text-sm font-bold text-white">{displayName}</span>
                    <span className="mt-0.5 truncate text-[11px] font-semibold text-white/45">
                      {subLabel}
                    </span>
                  </span>
                  <ChevronsUpDown
                    aria-hidden="true"
                    className="hidden size-4 shrink-0 text-white/40 transition-colors group-hover/profile:text-white sm:block"
                  />
                </button>
              </DropdownMenu.Trigger>

              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={10}
                  onMouseEnter={() => hoverTimer.current && clearTimeout(hoverTimer.current)}
                  onMouseLeave={closeOnHoverOut}
                  className="z-[60] flex w-60 flex-col gap-1 rounded-2xl border border-white/10 bg-[#0B0B0F] p-1.5 text-white/70 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.6)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
                >
                  <div className="mb-1 border-b border-white/10 px-3 py-2">
                    <p className="truncate text-sm font-bold text-white">{displayName}</p>
                    <p className="truncate text-[11px] font-semibold text-white/45">{subLabel}</p>
                  </div>

                  <DropdownMenu.Item
                    onSelect={() => navigate('/setting')}
                    className="flex cursor-pointer select-none items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-bold outline-none transition-colors hover:bg-white/10 hover:text-white focus:bg-white/10 focus:text-white"
                  >
                    <Settings className="size-4 shrink-0" aria-hidden="true" />
                    <span>Setting</span>
                  </DropdownMenu.Item>

                  {isAdmin && (
                    <DropdownMenu.Item
                      onSelect={() => navigate('/admin')}
                      className="flex cursor-pointer select-none items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-bold outline-none transition-colors hover:bg-white/10 hover:text-white focus:bg-white/10 focus:text-white"
                    >
                      <LayoutDashboard className="size-4 shrink-0" aria-hidden="true" />
                      <span>Kembali ke Admin</span>
                    </DropdownMenu.Item>
                  )}

                  <DropdownMenu.Separator className="my-1 h-px bg-white/10" />

                  <DropdownMenu.Item
                    onSelect={handleLogout}
                    className="flex cursor-pointer select-none items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-bold text-tomato outline-none transition-colors hover:bg-tomato/15 hover:text-tomato focus:bg-tomato/15 focus:text-tomato"
                  >
                    <LogOut className="size-4 shrink-0" aria-hidden="true" />
                    <span>Logout</span>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </div>
      </header>

      <main
        className={`flex w-full min-w-0 flex-1 flex-col ${
          isChatPage ? 'min-h-0 overflow-hidden' : ''
        }`}
      >
        <ErrorBoundary resetKeys={[location.pathname]}>
          <Suspense fallback={<UserPageSkeleton />}>
            <Outlet context={{ me, isAdmin }} />
          </Suspense>
        </ErrorBoundary>
      </main>

      {!isChatPage && (
        <footer className="w-full border-t border-border/80 bg-paper py-5 sm:py-6">
          <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-between gap-2 px-4 text-center text-xs text-ink-muted sm:flex-row sm:px-6 sm:text-left lg:px-8">
            <p>
              &copy; 2026 AbsensiQR &middot; Sistem Absensi Berbasis GPS &amp; Scan QR Terverifikasi
            </p>
            <div className="flex items-center gap-3 sm:gap-4">
              <NavLink
                to="/kebijakan-privasi"
                className="font-bold text-ink-soft transition-colors hover:text-ink"
              >
                Kebijakan Privasi
              </NavLink>
              <span aria-hidden="true" className="text-border-strong">
                &middot;
              </span>
              <NavLink
                to="/syarat-layanan"
                className="font-bold text-ink-soft transition-colors hover:text-ink"
              >
                Syarat Layanan
              </NavLink>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
