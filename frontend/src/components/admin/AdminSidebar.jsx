import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CalendarOff,
  ChevronsUpDown,
  Clock,
  Contact,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  QrCode,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/Logo';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from '@/components/ui/sidebar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const MAIN_NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/rekap', label: 'Rekap Absensi', icon: CalendarDays },
  { to: '/admin/users', label: 'Manajemen User', icon: Users },
  { to: '/admin/chat', label: 'Chat', icon: MessageSquare, badgeKey: 'unread' },
];

const SETTINGS_NAV = [
  { to: '/admin/settings/locations', label: 'Lokasi & QR', icon: QrCode },
  { to: '/admin/settings/shifts', label: 'Shift', icon: Clock },
  { to: '/admin/settings/holidays', label: 'Hari Libur', icon: CalendarOff },
  { to: '/admin/settings/general', label: 'Umum', icon: Settings },
];

/** Posisi popover harus mengikuti mode drawer, bukan sekadar lebar layar awal. */
function useIsMobileSidebar() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 1023px)').matches : false
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 1023px)');
    const update = () => setIsMobile(mediaQuery.matches);
    update();
    mediaQuery.addEventListener('change', update);
    return () => mediaQuery.removeEventListener('change', update);
  }, []);

  return isMobile;
}

/**
 * Satu baris menu sidebar.
 *
 * - Terbuka: ikon + nama menu (+ badge) sejajar rapi.
 * - Menciut: hanya ikon di tengah, nama menu muncul sebagai tooltip saat hover.
 */
function SidebarNavItem({ item, badge = 0, onNavigate }) {
  const { expanded } = useSidebar();
  const Icon = item.icon;

  const link = (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      aria-label={expanded ? undefined : item.label}
      className={({ isActive }) =>
        cn(
          'group/nav relative flex h-11 w-full items-center gap-3 overflow-hidden rounded-xl',
          'text-[14px] font-bold text-white/55 outline-none transition-colors duration-150',
          'hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-white/30',
          isActive && 'bg-white/[0.10] text-white',
          // Lebar icon button dikunci pada mode kecil agar titik tengahnya sama
          // dengan logo dan avatar, bukan mengikuti lebar penuh area menu.
          expanded ? 'px-3' : 'mx-auto w-11 justify-center gap-0 px-0'
        )
      }
    >
      {({ isActive }) => (
        <>
          {/* Penanda menu aktif: garis tipis di kiri, tetap terlihat saat menciut. */}
          <span
            aria-hidden="true"
            className={cn(
              'absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-butter transition-opacity duration-150',
              isActive ? 'opacity-100' : 'opacity-0'
            )}
          />
          <Icon className="size-5 shrink-0" aria-hidden="true" />
          <span
            className={cn(
              'min-w-0 flex-1 truncate whitespace-nowrap text-left',
              !expanded && 'sr-only'
            )}
          >
            {item.label}
          </span>
          {badge > 0 && (
            <span
              className={cn(
                'shrink-0 rounded-full bg-tomato px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-ink',
                !expanded && 'sr-only'
              )}
            >
              {badge}
            </span>
          )}
          {/* Badge versi menciut: titik kecil di pojok ikon. */}
          {badge > 0 && !expanded && (
            <span
              aria-hidden="true"
              className="absolute right-2.5 top-2.5 size-1.5 rounded-full bg-tomato"
            />
          )}
        </>
      )}
    </NavLink>
  );

  return (
    <SidebarMenuItem>
      {expanded ? (
        link
      ) : (
        <Tooltip>
          <TooltipTrigger asChild>{link}</TooltipTrigger>
          <TooltipContent side="right" sideOffset={14}>
            {item.label}
            {badge > 0 && <span className="ml-1.5 text-tomato">({badge})</span>}
          </TooltipContent>
        </Tooltip>
      )}
    </SidebarMenuItem>
  );
}

export function AdminSidebar({ adminUser, unreadCount = 0, onLogout }) {
  const navigate = useNavigate();
  const { expanded, setOpenMobile, setContentOpen } = useSidebar();
  const isMobileSidebar = useIsMobileSidebar();

  // Menu profil terbuka langsung saat pointer diarahkan (desktop), sama seperti
  // dropdown profil pada navbar halaman user. Di layar sentuh tetap lewat klik.
  const [profileOpen, setProfileOpen] = useState(false);
  const profileHoverTimer = useRef(null);

  const cancelProfileClose = useCallback(() => {
    if (profileHoverTimer.current) {
      window.clearTimeout(profileHoverTimer.current);
      profileHoverTimer.current = null;
    }
  }, []);

  const openProfileOnHover = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    cancelProfileClose();
    setProfileOpen(true);
  }, [cancelProfileClose]);

  const closeProfileOnHoverOut = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    cancelProfileClose();
    profileHoverTimer.current = window.setTimeout(() => setProfileOpen(false), 160);
  }, [cancelProfileClose]);

  useEffect(
    () => () => {
      if (profileHoverTimer.current) window.clearTimeout(profileHoverTimer.current);
    },
    []
  );

  useEffect(() => {
    setContentOpen(profileOpen);
  }, [profileOpen, setContentOpen]);

  const initials = useMemo(
    () =>
      (adminUser?.nama || 'AD')
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
    [adminUser?.nama]
  );

  const closeMobile = () => {
    setContentOpen(false);
    setOpenMobile(false);
  };

  const avatar = adminUser?.foto_profil_url ? (
    <img
      src={adminUser.foto_profil_url}
      alt=""
      className="size-9 shrink-0 rounded-full border border-white/20 object-cover"
    />
  ) : (
    <div className="grid size-9 shrink-0 place-items-center rounded-full bg-butter font-display text-xs font-extrabold text-ink">
      {initials}
    </div>
  );

  return (
    <Sidebar>
      <SidebarHeader>
        <div
          className={cn(
            'flex h-12 items-center gap-2',
            expanded ? 'justify-between px-1' : 'justify-center'
          )}
        >
          <button
            type="button"
            onClick={() => {
              closeMobile();
              navigate('/admin');
            }}
            className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            aria-label="Ke Dashboard"
          >
            <Logo variant="dark" collapsed />
            <span
              className={cn(
                'truncate font-display text-[17px] font-extrabold leading-none tracking-tight text-white',
                !expanded && 'sr-only'
              )}
            >
              Absensi<span className="text-sky">QR</span>
            </span>
          </button>

          <button
            type="button"
            onClick={closeMobile}
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl text-white/60 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="size-5" />
          </button>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Menu</SidebarGroupLabel>
          <SidebarMenu>
            {MAIN_NAV.map((item) => (
              <SidebarNavItem
                key={item.to}
                item={item}
                badge={item.badgeKey === 'unread' ? unreadCount : 0}
                onNavigate={closeMobile}
              />
            ))}
          </SidebarMenu>
        </SidebarGroup>

        <SidebarSeparator />

        <SidebarGroup>
          <SidebarGroupLabel>Pengaturan</SidebarGroupLabel>
          <SidebarMenu>
            {SETTINGS_NAV.map((item) => (
              <SidebarNavItem key={item.to} item={item} onNavigate={closeMobile} />
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      {/* Profil: tanpa kotak latar, hanya pemisah tipis lalu baris akun. */}
      <SidebarFooter>
        <div className="h-px w-full bg-white/10" />
        <DropdownMenu open={profileOpen} onOpenChange={setProfileOpen} modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onMouseEnter={openProfileOnHover}
              onMouseLeave={closeProfileOnHoverOut}
              className={cn(
                'group/profile mt-2 flex w-full cursor-pointer items-center gap-3 rounded-xl p-1.5 text-left outline-none transition-colors',
                'hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-white/25',
                !expanded && 'justify-center'
              )}
              aria-label="Menu akun"
            >
              {avatar}
              <span
                className={cn(
                  'flex min-w-0 flex-1 flex-col leading-tight',
                  !expanded && 'sr-only'
                )}
              >
                <span className="truncate text-sm font-bold text-white">
                  {adminUser?.nama || 'Admin'}
                </span>
                <span className="mt-0.5 truncate text-[11px] font-semibold text-white/45">
                  Admin
                </span>
              </span>
              <ChevronsUpDown
                className={cn(
                  'size-4 shrink-0 text-white/40 transition-colors group-hover/profile:text-white',
                  !expanded && 'hidden'
                )}
              />
            </button>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            // Di desktop menu keluar ke kanan dan tepi bawahnya sejajar dengan
            // tepi bawah sidebar (kompensasi pb-3 + border sidebar = 13px).
            // Pada drawer mobile, menu naik ke atas dan tetap di dalam lebar drawer.
            side={isMobileSidebar ? 'top' : 'right'}
            align={isMobileSidebar ? 'start' : 'end'}
            sideOffset={isMobileSidebar ? 8 : 14}
            alignOffset={isMobileSidebar ? 0 : -13}
            onMouseEnter={cancelProfileClose}
            onMouseLeave={closeProfileOnHoverOut}
            className="w-[calc(100vw-2rem)] max-w-[14.5rem] lg:w-56 lg:max-w-none"
          >
            <DropdownMenuItem
              onSelect={() => {
                closeMobile();
                navigate('/absensi');
              }}
            >
              <Contact className="size-4" />
              Halaman User
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={onLogout}
              className="text-tomato hover:bg-tomato/15 hover:text-tomato focus:bg-tomato/15 focus:text-tomato"
            >
              <LogOut className="size-4" />
              Keluar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
