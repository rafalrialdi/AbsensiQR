import React from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatFullDate, todayKey } from '../../lib/format';

/**
 * Pemilih tanggal: panah kiri/kanan (satu hari) + tombol tanggal yang membuka kalender.
 * Tanggal depan tetap bisa dipilih (PRD 6.2.1).
 * Mobile: container memenuhi lebar (w-full) agar tidak ada sisi kosong kanan.
 */
export default function DateNavigator({ tanggal, onChange, onOpenCalendar, calendarOpen }) {
  const isToday = tanggal === todayKey();

  return (
    <div className="flex w-full sm:w-auto sm:inline-flex items-center justify-between gap-1.5 bg-surface p-1.5 rounded-full border border-border shadow-(--shadow-btn-subtle)">
      <button
        type="button"
        onClick={() => onChange(-1)}
        aria-label="Hari sebelumnya"
        className="w-9 h-9 rounded-full flex items-center justify-center text-ink hover:bg-surface-subtle active:scale-95 transition-all cursor-pointer shrink-0"
      >
        <ChevronLeft className="w-5 h-5" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onOpenCalendar}
        aria-haspopup="dialog"
        aria-expanded={calendarOpen}
        className="flex-1 flex items-center justify-center gap-2 h-9 px-3 rounded-full bg-surface-subtle text-black hover:bg-surface-tint transition-colors cursor-pointer min-w-0"
      >
        <CalendarDays className="w-4 h-4 text-ink-soft shrink-0" aria-hidden="true" />
        <span className="font-extrabold text-[13px] sm:text-sm tabular-nums text-black truncate">
          {formatFullDate(tanggal)}
        </span>
        {isToday && (
          <span className="hidden sm:inline text-[10px] font-extrabold uppercase tracking-wider text-black bg-sky-tint px-2 py-0.5 rounded-full shrink-0">
            Hari ini
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={() => onChange(1)}
        aria-label="Hari berikutnya"
        className="w-9 h-9 rounded-full flex items-center justify-center text-ink hover:bg-surface-subtle active:scale-95 transition-all cursor-pointer shrink-0"
      >
        <ChevronRight className="w-5 h-5" aria-hidden="true" />
      </button>
    </div>
  );
}
