import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { DayPicker } from 'react-day-picker';
import { id as localeId } from 'react-day-picker/locale';
import 'react-day-picker/style.css';
import { Loader2, X } from 'lucide-react';
import { useAttendanceMonth } from '../../hooks/useAttendance';
import { fromDateKey, monthKeyOf, toDateKey } from '../../lib/format';

// Warna titik mengikuti token badge status di design system.
const STATUS_DOT = {
  Hadir: 'bg-mint',
  Terlambat: 'bg-saffron',
  Izin: 'bg-sky',
  Sakit: 'bg-lilac',
  Alpha: 'bg-tomato',
  Libur: 'bg-mist',
};

const MODIFIER_KEYS = {
  Hadir: 'hadir',
  Terlambat: 'terlambat',
  Izin: 'izin',
  Sakit: 'sakit',
  Alpha: 'alpha',
  Libur: 'libur',
};

const LEGEND = Object.keys(MODIFIER_KEYS).map((label) => ({
  label,
  dot: STATUS_DOT[label],
}));

// Navigasi bulan dikendalikan tombol di bawah (satu bulan = satu request),
// jadi panah bawaan day-picker disembunyikan agar tidak duplikat.
function EmptyCalendarNav() {
  return null;
}

function CalendarDayButton({ day: _day, modifiers: mods, children, ...props }) {
  const active = Object.keys(MODIFIER_KEYS).find((status) => mods[MODIFIER_KEYS[status]]);
  return (
    <button {...props} type="button">
      {children}
      {active && (
        <span
          aria-hidden="true"
          className={`attendance-calendar-dot ${STATUS_DOT[active] || 'bg-mist'}`}
        />
      )}
    </button>
  );
}

const CALENDAR_COMPONENTS = {
  Nav: EmptyCalendarNav,
  DayButton: CalendarDayButton,
};

function MonthMarkers({ bulan, tanggal, onSelect }) {
  // Satu request per bulan; hasil per bulan disimpan di cache TanStack Query.
  const { data } = useAttendanceMonth(bulan);
  const days = useMemo(() => data?.data?.days ?? [], [data]);

  const modifiers = useMemo(() => {
    const result = { hadir: [], terlambat: [], izin: [], sakit: [], alpha: [], libur: [] };
    days.forEach((day) => {
      const key = MODIFIER_KEYS[day.status];
      const date = fromDateKey(day.tanggal);
      if (key && date) result[key].push(date);
    });
    return result;
  }, [days]);

  const selectedDate = fromDateKey(tanggal);
  const monthDate = fromDateKey(`${bulan}-01`) || undefined;

  return (
    <DayPicker
      mode="single"
      locale={localeId}
      weekStartsOn={1}
      month={monthDate}
      showOutsideDays={false}
      fixedWeeks
      selected={selectedDate || undefined}
      onSelect={(day) => {
        if (day) onSelect(toDateKey(day));
      }}
      modifiers={modifiers}
      modifiersClassNames={{
        hadir: 'has-status',
        terlambat: 'has-status',
        izin: 'has-status',
        sakit: 'has-status',
        alpha: 'has-status',
        libur: 'has-status',
      }}
      components={CALENDAR_COMPONENTS}
      className="attendance-calendar"
    />
  );
}

function CalendarSkeleton() {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-ink-muted">
      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
      <p className="text-xs font-semibold">Memuat kalender...</p>
    </div>
  );
}

function CalendarSheet({ tanggal, onSelect, onClose }) {
  // Komponen ini hanya dipasang saat modal terbuka, jadi state bulan cukup
  // diinisialisasi sekali tanpa effect penyinkron.
  const [bulan, setBulan] = useState(() => monthKeyOf(tanggal));

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const monthDate = fromDateKey(`${bulan}-01`);

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center">
      <button
        type="button"
        aria-label="Tutup kalender"
        onClick={onClose}
        className="absolute inset-0 bg-ink/45 backdrop-blur-[2px] cursor-default"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pilih tanggal absensi"
        className="relative w-full sm:w-auto sm:min-w-[360px] bg-surface rounded-t-3xl sm:rounded-3xl border border-border shadow-[0_20px_50px_-16px_rgba(14,26,68,0.4)] p-4 sm:p-5 max-h-[92dvh] overflow-y-auto no-scrollbar"
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="font-display font-extrabold text-base text-ink">Pilih tanggal</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-9 h-9 rounded-full bg-surface-subtle text-ink flex items-center justify-center hover:bg-border/60 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <Suspense fallback={<CalendarSkeleton />}>
          <MonthMarkers
            key={bulan}
            bulan={bulan}
            tanggal={tanggal}
            onSelect={(next) => {
              onSelect(next);
              onClose();
            }}
          />
        </Suspense>

        {/* Navigasi bulan: satu bulan = satu request (dikendalikan dari sini). */}
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-border/70">
          <button
            type="button"
            onClick={() => {
              const prev = new Date(monthDate);
              prev.setMonth(prev.getMonth() - 1);
              setBulan(toDateKey(prev).slice(0, 7));
            }}
            className="h-9 px-3 rounded-full bg-surface-subtle text-ink text-xs font-extrabold hover:bg-border/60 transition-colors cursor-pointer"
          >
            Bulan lalu
          </button>
          <button
            type="button"
            onClick={() => {
              const next = new Date(monthDate);
              next.setMonth(next.getMonth() + 1);
              setBulan(toDateKey(next).slice(0, 7));
            }}
            className="h-9 px-3 rounded-full bg-surface-subtle text-ink text-xs font-extrabold hover:bg-border/60 transition-colors cursor-pointer"
          >
            Bulan depan
          </button>
        </div>

        <div className="mt-3 pt-3 border-t border-border/70">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted mb-2">
            Keterangan
          </p>
          <ul className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {LEGEND.map((item) => (
              <li key={item.label} className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${item.dot}`} aria-hidden="true" />
                <span className="text-[11px] font-semibold text-ink-soft">{item.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * Popover kalender bulanan penuh (PRD 6.2.1).
 * Di HP tampil sebagai bottom sheet agar mudah ditekan.
 */
export default function AttendanceCalendar({ open, tanggal, onSelect, onClose }) {
  if (!open) return null;
  return <CalendarSheet tanggal={tanggal} onSelect={onSelect} onClose={onClose} />;
}