import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { PanelLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

/**
 * Sidebar ala shadcn/ui (floating, collapsible="icon").
 *
 * Perbedaan dengan versi shadcn asli: lebar & inset di-hardcode di sini karena
 * proyek ini tidak memakai CSS variable sidebar. Perilaku yang dipertahankan:
 * - `open` = state "dipin" (klik trigger / Ctrl+B), disimpan di localStorage.
 * - `hovered` = pratinjau saat pointer masuk. Close diberi jeda pendek agar
 *   perpindahan lebar tidak memicu mouseleave/mouseenter berulang.
 * - `contentOpen` menahan sidebar tetap lebar ketika popover/dropdown di
 *   dalamnya terbuka, termasuk menu yang dirender di portal di luar <aside>.
 * - `expanded` = open || hovered || mobile || contentOpen; dipakai untuk label.
 */
export const SIDEBAR_WIDTH = '16rem';
export const SIDEBAR_WIDTH_ICON = '4.5rem';
export const SIDEBAR_INSET = '0.75rem';
export const SIDEBAR_STORAGE_KEY = 'absensi-admin-sidebar-open';

const SidebarContext = React.createContext(null);

export function useSidebar() {
  const context = React.useContext(SidebarContext);
  if (!context) {
    throw new Error('useSidebar harus dipakai di dalam <SidebarProvider>');
  }
  return context;
}

export function SidebarProvider({
  defaultOpen = false,
  open: openProp,
  onOpenChange,
  storageKey = SIDEBAR_STORAGE_KEY,
  className,
  children,
  ...props
}) {
  const [openState, setOpenState] = React.useState(() => {
    if (typeof window === 'undefined') return defaultOpen;
    try {
      const saved = window.localStorage.getItem(storageKey);
      return saved === null ? defaultOpen : saved === 'true';
    } catch {
      return defaultOpen;
    }
  });
  const [openMobile, setOpenMobile] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);
  const [contentOpen, setContentOpen] = React.useState(false);
  const hoverCloseTimerRef = React.useRef(null);

  const open = openProp ?? openState;

  const setOpen = React.useCallback(
    (value) => {
      const next = typeof value === 'function' ? value(open) : value;
      if (openProp === undefined) setOpenState(next);
      onOpenChange?.(next);
      try {
        window.localStorage.setItem(storageKey, String(next));
      } catch {
        // localStorage bisa diblokir; abaikan.
      }
    },
    [open, openProp, onOpenChange, storageKey]
  );

  const toggleSidebar = React.useCallback(() => {
    setOpen((prev) => !prev);
  }, [setOpen]);

  const cancelHoverClose = React.useCallback(() => {
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  }, []);

  const handlePointerEnter = React.useCallback(() => {
    cancelHoverClose();
    setHovered(true);
  }, [cancelHoverClose]);

  const handlePointerLeave = React.useCallback(() => {
    cancelHoverClose();
    // Jeda ini membuat sidebar tahan terhadap mouseleave sesaat ketika width
    // sedang ditransisikan, tanpa mengubah bentuk/desain sidebar yang terbuka.
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHovered(false);
      hoverCloseTimerRef.current = null;
    }, 140);
  }, [cancelHoverClose]);

  React.useEffect(
    () => () => {
      if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
    },
    []
  );

  // Shortcut standar shadcn: Ctrl/Cmd + B.
  React.useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'b' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleSidebar]);

  const value = React.useMemo(
    () => ({
      open,
      setOpen,
      toggleSidebar,
      openMobile,
      setOpenMobile,
      hovered,
      contentOpen,
      setContentOpen,
      handlePointerEnter,
      handlePointerLeave,
      expanded: open || hovered || openMobile || contentOpen,
    }),
    [
      open,
      setOpen,
      toggleSidebar,
      openMobile,
      hovered,
      contentOpen,
      handlePointerEnter,
      handlePointerLeave,
    ]
  );

  return (
    <SidebarContext.Provider value={value}>
      <div
        data-sidebar-wrapper=""
        className={cn('group/sidebar-wrapper', className)}
        {...props}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
}

export const Sidebar = React.forwardRef(
  ({ className, children, ...props }, ref) => {
    const { open, expanded, openMobile, handlePointerEnter, handlePointerLeave } = useSidebar();

    return (
      <aside
        ref={ref}
        data-state={expanded ? 'expanded' : 'collapsed'}
        data-pinned={open ? 'true' : 'false'}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        style={{
          width: expanded ? SIDEBAR_WIDTH : SIDEBAR_WIDTH_ICON,
          left: SIDEBAR_INSET,
        }}
        className={cn(
          // Floating: tidak menempel tepi layar, sudut membulat, hitam pekat.
          'fixed top-3 bottom-3 z-50 flex flex-col overflow-hidden rounded-[26px]',
          'border border-white/10 bg-[#0B0B0F] text-white/65 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.55)]',
          'select-none transition-[width,transform] duration-200 ease-out no-print',
          'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-40',
          'before:bg-gradient-to-b before:from-white/[0.07] before:to-transparent',
          openMobile ? 'translate-x-0' : '-translate-x-[calc(100%+1.5rem)] lg:translate-x-0',
          className
        )}
        {...props}
      >
        {children}
      </aside>
    );
  }
);
Sidebar.displayName = 'Sidebar';

export const SidebarHeader = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('relative flex shrink-0 flex-col px-3 pt-4', className)} {...props} />
));
SidebarHeader.displayName = 'SidebarHeader';

export const SidebarContent = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'relative flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-2',
      '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
      className
    )}
    {...props}
  />
));
SidebarContent.displayName = 'SidebarContent';

export const SidebarFooter = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('relative mt-auto shrink-0 px-3 pb-3 pt-2', className)} {...props} />
));
SidebarFooter.displayName = 'SidebarFooter';

export const SidebarGroup = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('relative flex w-full min-w-0 flex-col py-1', className)} {...props} />
));
SidebarGroup.displayName = 'SidebarGroup';

export const SidebarGroupLabel = React.forwardRef(
  ({ className, ...props }, ref) => {
    const { expanded } = useSidebar();
    return (
      <div
        ref={ref}
        className={cn(
          'shrink-0 overflow-hidden px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/35',
          'flex items-center whitespace-nowrap transition-all duration-200',
          // Saat menciut label tidak memakan ruang, jadi ikon tetap rapat ke atas.
          expanded ? 'h-8 opacity-100' : 'h-0 opacity-0',
          className
        )}
        {...props}
      />
    );
  }
);
SidebarGroupLabel.displayName = 'SidebarGroupLabel';

export const SidebarMenu = React.forwardRef(({ className, ...props }, ref) => (
  <ul ref={ref} className={cn('flex w-full min-w-0 flex-col gap-1', className)} {...props} />
));
SidebarMenu.displayName = 'SidebarMenu';

export const SidebarMenuItem = React.forwardRef(({ className, ...props }, ref) => (
  <li ref={ref} className={cn('group/menu-item relative', className)} {...props} />
));
SidebarMenuItem.displayName = 'SidebarMenuItem';

const menuButtonStyles =
  'peer/menu-button relative flex h-11 w-full items-center gap-3 overflow-hidden rounded-xl px-3 text-[14px] font-bold text-white/60 outline-none transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/30 data-[active=true]:bg-white/10 data-[active=true]:text-white [&>svg]:size-5 [&>svg]:shrink-0';

export const SidebarMenuButton = React.forwardRef(
  ({ asChild = false, isActive = false, className, children, ...props }, ref) => {
    const { expanded } = useSidebar();
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        data-active={isActive ? 'true' : 'false'}
        className={cn(
          menuButtonStyles,
          expanded ? 'justify-start' : 'justify-center px-0',
          className
        )}
        {...props}
      >
        {children}
      </Comp>
    );
  }
);
SidebarMenuButton.displayName = 'SidebarMenuButton';

/** Label menu: ikut memudar saat sidebar menciut, tetap satu baris. */
export const SidebarMenuLabel = React.forwardRef(
  ({ className, ...props }, ref) => {
    const { expanded } = useSidebar();
    return (
      <span
        ref={ref}
        className={cn(
          'min-w-0 flex-1 truncate whitespace-nowrap text-left transition-opacity duration-150',
          expanded ? 'opacity-100' : 'opacity-0',
          className
        )}
        {...props}
      />
    );
  }
);
SidebarMenuLabel.displayName = 'SidebarMenuLabel';

export const SidebarMenuBadge = React.forwardRef(
  ({ className, ...props }, ref) => {
    const { expanded } = useSidebar();
    return (
      <span
        ref={ref}
        className={cn(
          'ml-auto shrink-0 rounded-full bg-tomato px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-ink transition-opacity duration-150',
          expanded ? 'opacity-100' : 'pointer-events-none absolute right-1 top-1 px-1.5 py-0 text-[10px] opacity-100',
          className
        )}
        {...props}
      />
    );
  }
);
SidebarMenuBadge.displayName = 'SidebarMenuBadge';

export const SidebarSeparator = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('mx-2 my-2 h-px shrink-0 bg-white/10', className)} {...props} />
));
SidebarSeparator.displayName = 'SidebarSeparator';

/** Area klik tipis di tepi kanan sidebar untuk buka/tutup (shadcn SidebarRail). */
export const SidebarRail = React.forwardRef(({ className, ...props }, ref) => {
  const { toggleSidebar } = useSidebar();
  return (
    <button
      ref={ref}
      type="button"
      aria-label="Ubah lebar sidebar"
      title="Ubah lebar sidebar (Ctrl+B)"
      onClick={toggleSidebar}
      className={cn(
        'absolute inset-y-0 -right-1 z-20 hidden w-2 cursor-w-resize bg-transparent lg:block',
        'after:absolute after:inset-y-10 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:rounded-full',
        'after:bg-transparent after:transition-colors hover:after:bg-white/25',
        className
      )}
      {...props}
    />
  );
});
SidebarRail.displayName = 'SidebarRail';

export const SidebarTrigger = React.forwardRef(({ className, onClick, ...props }, ref) => {
  const { toggleSidebar } = useSidebar();
  return (
    <Button
      ref={ref}
      variant="ghost"
      size="icon-sm"
      className={cn('shrink-0 rounded-xl text-ink-muted hover:text-ink', className)}
      onClick={(event) => {
        onClick?.(event);
        toggleSidebar();
      }}
      title="Buka/tutup sidebar (Ctrl+B)"
      aria-label="Buka/tutup sidebar"
      {...props}
    >
      <PanelLeft className="size-5" />
    </Button>
  );
});
SidebarTrigger.displayName = 'SidebarTrigger';
