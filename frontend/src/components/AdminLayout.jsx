import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Lenis from 'lenis';
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  MessageSquare,
  QrCode,
  Clock,
  CalendarOff,
  Settings,
  ChevronsUpDown,
  LogOut,
  Menu,
  X,
  Contact,
} from 'lucide-react';
import { api } from '../lib/api';
import { getAuthToken, getAuthUser, clearAuthSession } from '../lib/auth';
import { getSocket, disconnectSocket } from '../lib/socket';
import { Logo } from './Logo';
import { ErrorBoundary } from './ErrorBoundary';
import { AnimatedHeading } from './AnimatedHeading';

const PAGE_TITLES = [
  { path: '/admin/rekap', title: 'Rekap Absensi' },
  { path: '/admin/users', title: 'Manajemen User' },
  { path: '/admin/settings/locations', title: 'Lokasi & QR' },
  { path: '/admin/settings/shifts', title: 'Pengaturan Shift' },
  { path: '/admin/settings/holidays', title: 'Hari Libur' },
  { path: '/admin/settings/general', title: 'Pengaturan Umum' },
  { path: '/admin/account', title: 'Pengaturan Akun' },
  { path: '/admin', title: 'Dashboard' },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [isHovered, setIsHovered] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [chatConversationOpen, setChatConversationOpen] = useState(false);
  const sidebarScrollRef = useRef(null);

  const collapsed = !mobileOpen && !isHovered;

  // Auto-scroll sidebar ke bawah saat dropdown profil dibuka agar seluruh menu terlihat
  useEffect(() => {
    if (profileMenuOpen && !collapsed && sidebarScrollRef.current) {
      requestAnimationFrame(() => {
        sidebarScrollRef.current?.scrollTo({
          top: sidebarScrollRef.current.scrollHeight,
          behavior: 'smooth',
        });
      });
    }
  }, [profileMenuOpen, collapsed]);

  const token = getAuthToken();
  const cachedUser = getAuthUser();

  // Wajib: useEffect cek token & role admin di seluruh halaman admin
  useEffect(() => {
    const currentToken = getAuthToken();
    const currentUser = getAuthUser();
    if (!currentToken || currentUser?.role !== 'admin') {
      if (currentToken && currentUser?.role !== 'admin') {
        clearAuthSession();
      }
      navigate('/login', { replace: true });
    }
  }, [navigate, location.pathname]);

  // Reset scroll ke atas saat pindah halaman admin
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Lenis smooth scroll
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.0,
      smoothWheel: true,
      allowNestedScroll: 'smooth',
      prevent: (node) => Boolean(node?.closest?.('[data-lenis-prevent], [role="dialog"]')),
    });
    let rafId;
    function raf(time) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  // Fetch current admin profile
  const { data: meRes } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => api('/auth/me'),
    enabled: Boolean(token && cachedUser?.role === 'admin'),
  });

  // Fetch unread chat count
  const { data: unreadRes } = useQuery({
    queryKey: ['admin', 'chat', 'unread'],
    queryFn: () => api('/admin/chat/unread'),
    enabled: Boolean(token && cachedUser?.role === 'admin'),
  });

  // Socket.IO realtime listener for unread & new attendance
  useEffect(() => {
    if (!token || cachedUser?.role !== 'admin') return;
    const socket = getSocket();
    if (!socket) return;

    const handleUnreadUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'chat', 'unread'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'conversations'] });
    };

    const handleNewMessage = () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'chat', 'unread'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'conversations'] });
    };

    const handleNewAttendance = () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    };

    socket.on('unread:update', handleUnreadUpdate);
    socket.on('message:new', handleNewMessage);
    socket.on('attendance:new', handleNewAttendance);

    return () => {
      socket.off('unread:update', handleUnreadUpdate);
      socket.off('message:new', handleNewMessage);
      socket.off('attendance:new', handleNewAttendance);
    };
  }, [token, cachedUser?.role, queryClient]);

  const adminUser = meRes?.data?.user || cachedUser || {};
  const unreadCount = unreadRes?.data?.unread ?? unreadRes?.data?.count ?? 0;

  const handleLogout = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // Tetap lanjutkan logout lokal jika request gagal
    } finally {
      disconnectSocket();
      clearAuthSession();
      queryClient.clear();
      navigate('/login', { replace: true });
    }
  }, [navigate, queryClient]);

  const normalizedPath = location.pathname.replace(/\/+$/, '') || '/';
  const matchedPage = useMemo(
    () => PAGE_TITLES.find((item) => item.path === normalizedPath) || null,
    [normalizedPath]
  );
  const pageTitle = matchedPage?.title || '';
  const isChatRoute = normalizedPath === '/admin/chat';

  useEffect(() => {
    const handleConversationChange = (event) => {
      setChatConversationOpen(Boolean(event.detail?.open));
    };
    window.addEventListener('chat:conversation-open', handleConversationChange);
    return () => window.removeEventListener('chat:conversation-open', handleConversationChange);
  }, []);

  const formattedToday = useMemo(() => {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());
  }, []);

  const mainNav = useMemo(
    () => [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/admin/rekap', label: 'Rekap Absensi', icon: CalendarDays },
      { to: '/admin/users', label: 'Manajemen User', icon: Users },
      { to: '/admin/chat', label: 'Chat', icon: MessageSquare, badge: unreadCount },
    ],
    [unreadCount]
  );

  const settingsNav = useMemo(
    () => [
      { to: '/admin/settings/locations', label: 'Lokasi & QR', icon: QrCode },
      { to: '/admin/settings/shifts', label: 'Shift', icon: Clock },
      { to: '/admin/settings/holidays', label: 'Hari Libur', icon: CalendarOff },
      { to: '/admin/settings/general', label: 'Umum', icon: Settings },
    ],
    []
  );

  const renderNavLink = (item) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        onClick={() => setMobileOpen(false)}
        title={collapsed ? item.label : undefined}
        className={({ isActive }) =>
          `flex items-center ${
            collapsed ? 'justify-center px-2.5' : 'justify-between px-3.5'
          } py-2.5 rounded-xl text-sm transition-all ${
            isActive
              ? 'bg-butter text-ink font-extrabold shadow-[0_4px_0_rgba(14,26,68,0.2)]'
              : 'text-mist font-bold hover:bg-ink-soft hover:text-white'
          }`
        }
      >
        <div className="flex items-center gap-3 min-w-0">
          <Icon className="w-5 h-5 shrink-0" />
          {!collapsed && <span className="truncate">{item.label}</span>}
        </div>
        {item.badge > 0 && (
          <span
            className={`${
              collapsed ? 'absolute -top-1 -right-1 px-1.5 py-0' : 'px-2 py-0.5'
            } rounded-full bg-tomato text-ink text-xs font-extrabold tabular-nums shadow-[0_2px_0_rgba(14,26,68,0.15)]`}
          >
            {item.badge}
          </span>
        )}
      </NavLink>
    );
  };

  const initials = (adminUser?.nama || 'AD')
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className={`bg-paper text-ink flex flex-col ${
        isChatRoute
          ? chatConversationOpen
            ? 'h-[100dvh] overflow-hidden'
            : 'min-h-[100dvh] md:h-[100dvh] md:overflow-hidden'
          : 'min-h-screen'
      }`}
    >
      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-ink/40 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          setProfileMenuOpen(false);
        }}
        className={`fixed left-0 top-0 h-screen bg-ink text-mist z-50 flex flex-col justify-between select-none shadow-[4px_0_0_rgba(14,26,68,0.06)] transition-all duration-200 no-print ${
          collapsed ? 'w-[84px]' : 'w-[260px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div
          ref={sidebarScrollRef}
          className="flex flex-col flex-1 overflow-y-auto px-3.5 pt-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {/* Logo */}
          <div
            className={`flex items-center ${
              collapsed ? 'justify-center' : 'justify-between px-1.5'
            } mb-7`}
          >
            <Logo variant="dark" collapsed={collapsed} />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 rounded-xl text-mist hover:text-white hover:bg-ink-soft cursor-pointer"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Main Nav */}
          <nav className="flex flex-col gap-1.5 relative">
            {mainNav.map((item) => (
              <div key={item.to} className="relative">
                {renderNavLink(item)}
              </div>
            ))}
          </nav>

          {/* Settings Label */}
          {!collapsed ? (
            <div className="pt-6 pb-2 px-3">
              <span className="text-[11px] font-extrabold uppercase text-mist/60 tracking-widest">
                PENGATURAN
              </span>
            </div>
          ) : (
            <div className="my-4 border-t border-mist/15" />
          )}

          {/* Settings Nav */}
          <nav className="flex flex-col gap-1.5">{settingsNav.map(renderNavLink)}</nav>

          {/* Profile Card + Dropdown (inline below Settings Nav, matching Stitch) */}
          <div className="mt-4 pt-3 border-t border-mist/20 px-1 pb-6">
            <button
              type="button"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center p-2' : 'justify-between p-2.5'
              } rounded-full bg-ink-soft/40 hover:bg-ink-soft border border-mist/20 transition-all cursor-pointer group`}
            >
              <div className="flex items-center gap-3 min-w-0">
                {adminUser?.foto_profil_url ? (
                  <img
                    src={adminUser.foto_profil_url}
                    alt={adminUser.nama}
                    className="w-9 h-9 rounded-full object-cover shrink-0 border border-mist/30"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-butter text-ink font-display font-extrabold text-xs flex items-center justify-center shrink-0">
                    {initials}
                  </div>
                )}
                {!collapsed && (
                  <div className="flex flex-col text-left min-w-0">
                    <span className="text-sm font-bold text-white truncate leading-tight group-hover:text-butter transition-colors">
                      {adminUser?.nama || 'Admin'}
                    </span>
                    <span className="text-xs text-mist leading-tight mt-0.5">Admin</span>
                  </div>
                )}
              </div>
              {!collapsed && (
                <ChevronsUpDown className="w-4 h-4 text-mist group-hover:text-white transition-colors shrink-0 mr-1" />
              )}
            </button>

            {profileMenuOpen && !collapsed && (
              <div className="mt-2.5 rounded-[26px] bg-ink-soft/50 border border-mist/20 overflow-hidden shadow-[0_8px_20px_rgba(0,0,0,0.2)]">
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setMobileOpen(false);
                    navigate('/absensi');
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-bold text-white hover:bg-ink-soft transition-colors cursor-pointer"
                >
                  <Contact className="w-4 h-4 text-mist shrink-0" />
                  <span>Halaman User</span>
                </button>
                <div className="border-t border-mist/15 mx-3" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-bold text-tomato hover:bg-ink-soft transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Keluar</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div
        className={`flex-1 flex flex-col transition-all duration-200 ${
          collapsed ? 'lg:pl-[84px]' : 'lg:pl-[260px]'
        } ${isChatRoute ? 'min-h-0 md:overflow-hidden' : 'min-h-screen'}`}
      >
        {/* Topbar */}
        {matchedPage ? (
          <header className="sticky top-0 z-30 bg-paper/95 backdrop-blur-md no-print">
            <div className="h-18 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  className="lg:hidden p-2 rounded-xl bg-surface border border-border text-ink hover:bg-surface-subtle cursor-pointer"
                  aria-label="Buka menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="flex flex-col min-w-0">
                  <AnimatedHeading
                    text={pageTitle}
                    as="h1"
                    className="font-display font-extrabold text-2xl sm:text-[2rem] leading-[1.1] text-ink tracking-tight truncate"
                  />
                  <p className="text-xs font-semibold text-ink-muted mt-0.5 tabular-nums">
                    {formattedToday}
                  </p>
                </div>
              </div>
            </div>
          </header>
        ) : (
          <header className={`lg:hidden z-30 bg-paper/95 backdrop-blur-md no-print ${isChatRoute ? '' : 'sticky top-0'} ${isChatRoute && chatConversationOpen ? 'hidden' : ''}`}>
            <div className={`${isChatRoute ? 'h-16' : 'h-14'} px-4 sm:px-6 flex items-center gap-3`}>
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className={`${isChatRoute ? 'w-11 h-11 rounded-full' : 'p-2 rounded-xl'} bg-surface border border-border text-ink hover:bg-surface-subtle cursor-pointer flex items-center justify-center`}
                aria-label="Buka menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              {isChatRoute && (
                <h1 className="font-display text-[22px] font-extrabold tracking-tight text-ink">
                  Percakapan
                </h1>
              )}
            </div>
          </header>
        )}

        {/* Page Content */}
        <main
          className={
            isChatRoute
               ? `flex-1 min-h-0 w-full flex flex-col ${chatConversationOpen ? 'px-0 py-0 md:px-6 lg:px-8 md:py-4 lg:py-6' : 'px-0 py-0 md:px-6 lg:px-8 md:py-4 lg:py-6'}`
              : 'flex-1 w-full px-4 sm:px-6 lg:px-8 py-6'
          }
        >
          <div
            className={
              isChatRoute
                ? `max-w-[1440px] mx-auto w-full flex-1 min-h-0 flex flex-col ${chatConversationOpen ? 'md:rounded-2xl md:overflow-hidden' : ''}`
                : 'max-w-[1440px] mx-auto'
            }
          >
            <ErrorBoundary resetKeys={[location.pathname]}>
              <Outlet />
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}
