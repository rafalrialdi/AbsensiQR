import React from 'react';

export function Logo({ variant = 'light', collapsed = false }) {
  const isDark = variant === 'dark';

  return (
    <div className="flex items-center gap-2.5 group select-none">
      <div className="grid grid-cols-2 gap-1 w-6 h-6 shrink-0 transition-transform group-hover:-translate-y-0.5">
        <div className={`w-2.5 h-2.5 rounded-sm ${isDark ? 'bg-mist' : 'bg-ink'}`} />
        <div className="w-2.5 h-2.5 rounded-sm bg-sky" />
        <div className="w-2.5 h-2.5 rounded-sm bg-sky" />
        <div className={`w-2.5 h-2.5 rounded-sm ${isDark ? 'bg-butter' : 'bg-ink'}`} />
      </div>
      {!collapsed && (
        <span
          className={`font-display font-extrabold text-[22px] tracking-tight leading-none ${
            isDark ? 'text-white' : 'text-ink'
          }`}
        >
          Absensi<span className="text-sky">QR</span>
        </span>
      )}
    </div>
  );
}
