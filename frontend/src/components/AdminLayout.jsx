import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Menu } from 'lucide-react';
import { api } from '../lib/api';
import { getAuthToken, getAuthUser, clearAuthSession } from '../lib/auth';
import { getSocket, disconnectSocket } from '../lib/socket';
import { ErrorBoundary } from './ErrorBoundary';
import { AnimatedHeading } from './AnimatedHeading';
import { DashboardSkeleton } from './SkeletonLoader';
import { AdminSidebar } from './admin/AdminSidebar';
import { SidebarProvider, SidebarTrigger, useSidebar } from './ui/sidebar';
import { TooltipProvider } from './ui/tooltip';

gsap.registerPlugin(ScrollTrigger);

const PAGE_TITLES = [
  { path: '/admin/rekap', title: 'Rekap Absensi' },
  { path: '/admin/users', title: 'Manajemen User' },
  {
    path: '/admin/settings/locations',
    title: 'Lokasi & QR',
    subtitle: 'Atur lokasi kerja dan QR absensi yang ditempel di lokasi.',
  },
  {
    path: '/admin/settings/shifts',
    title: 'Shift',
    subtitle: 'Atur jam kerja yang dipakai untuk menentukan status Hadir atau Terlambat.',
  },
  {
    path: '/admin/settings/holidays',
    title: 'Hari Libur',
    subtitle: 'Libur berlaku untuk semua karyawan. Pengecualian per orang diatur di Detail User.',
  },
  {
    path: '/admin/settings/general',
    title: 'Umum',
    subtitle: 'Atur aturan dasar absensi dan tampilan admin di chat.',
  },
  { path: '/admin/account', title: 'Pengaturan Akun' },
  { path: '/admin', title: 'Dashboard' },
];

export default function AdminLayout() {
  return (
    <TooltipProvider delayDuration={120}>
      <SidebarProvider defaultOpen={false}>
        <AdminLayoutContent />
      </SidebarProvider>
    </TooltipProvider>
  );
}

function AdminLayoutContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { open, openMobile, setOpenMobile } = useSidebar();

  const [chatConversationOpen, setChatConversationOpen] = useState(false);
  const lenisRef = useRef(null);

  const token = getAuthToken();
  const cachedUser = getAuthUser();
  const isAuthorizedAdmin = Boolean(token && cachedUser?.role === 'admin');

  // Wajib: useEffect cek token & role admin di seluruh halaman admin
  useEffect(() => {
    const currentToken = getAuthToken();
    const currentUser = getAuthUser();
    if (!currentToken || !currentUser?.role) {
      navigate('/login', { replace: true });
    } else if (currentUser.role !== 'admin') {
      navigate('/absensi', { replace: true });
    }
  }, [navigate, location.pathname]);

  // Reset scroll ke atas saat pindah halaman admin
  useEffect(() => {
    if (lenisRef.current) lenisRef.current.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);
  }, [location.pathname]);

  // Lenis smooth scroll + sinkronisasi GSAP ScrollTrigger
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

    const handleSessionUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'session'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    };

    socket.on('unread:update', handleUnreadUpdate);
    socket.on('message:new', handleNewMessage);
    socket.on('attendance:new', handleNewAttendance);
    socket.on('session:updated', handleSessionUpdated);

    return () => {
      socket.off('unread:update', handleUnreadUpdate);
      socket.off('message:new', handleNewMessage);
      socket.off('attendance:new', handleNewAttendance);
      socket.off('session:updated', handleSessionUpdated);
    };
  }, [token, cachedUser?.role, queryClient]);

  const adminUser = meRes?.data?.user || cachedUser || {};
  const unreadCount = unreadRes?.data?.unread ?? unreadRes?.data?.count ?? 0;

  const handleLogout = useCallback(async () => {
    disconnectSocket();
    await queryClient.cancelQueries();
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // Tetap lanjutkan logout lokal jika request gagal
    } finally {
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
  const pageSubtitle = matchedPage?.subtitle || '';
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

  if (!isAuthorizedAdmin) {
    return (
      <div className="min-h-screen bg-paper p-6 sm:p-10">
        <div className="max-w-5xl mx-auto">
          <DashboardSkeleton />
        </div>
      </div>
    );
  }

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
      {/* Overlay drawer mobile */}
      {openMobile && (
        <div
          className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-xs lg:hidden"
          onClick={() => setOpenMobile(false)}
        />
      )}

      <AdminSidebar
        adminUser={adminUser}
        unreadCount={unreadCount}
        onLogout={handleLogout}
      />

      {/* Main Container: offset hanya mengikuti state dipin, bukan hover */}
      <div
        className={`admin-main-offset flex-1 flex flex-col transition-[padding] duration-200 ${
          isChatRoute ? 'min-h-0 md:overflow-hidden' : 'min-h-screen'
        }`}
        style={{
          '--admin-sidebar-offset': `calc(0.75rem + ${open ? '16rem' : '4.5rem'} + 1rem)`,
        }}
      >
        {/* Topbar */}
        {matchedPage ? (
          <header className="sticky top-0 z-30 bg-paper/95 backdrop-blur-md no-print">
            <div className="h-18 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setOpenMobile(true)}
                  className="lg:hidden p-2 rounded-xl bg-surface border border-border text-ink hover:bg-surface-subtle cursor-pointer"
                  aria-label="Buka menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <SidebarTrigger className="hidden lg:inline-flex" />
                <div className="flex flex-col min-w-0">
                  <AnimatedHeading
                    text={pageTitle}
                    as="h1"
                    className="font-display font-extrabold text-2xl sm:text-[2rem] leading-[1.1] text-ink tracking-tight truncate"
                  />
                  <p className="mt-0.5 truncate text-xs font-semibold text-ink-muted tabular-nums">
                    {pageSubtitle || formattedToday}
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
                onClick={() => setOpenMobile(true)}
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
              ? 'flex-1 min-h-0 w-full flex flex-col px-0 py-0 md:px-6 lg:px-8 md:py-4 lg:py-6'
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
