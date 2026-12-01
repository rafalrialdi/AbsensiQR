import React from 'react';

const STATUS_STYLES = {
  Hadir: {
    bg: 'bg-status-hadir-bg',
    text: 'text-status-hadir-text',
    dot: 'bg-mint',
    border: '',
  },
  Terlambat: {
    bg: 'bg-status-terlambat-bg',
    text: 'text-status-terlambat-text',
    dot: 'bg-saffron',
    border: '',
  },
  Izin: {
    bg: 'bg-status-izin-bg',
    text: 'text-status-izin-text',
    dot: 'bg-sky',
    border: '',
  },
  Sakit: {
    bg: 'bg-status-sakit-bg',
    text: 'text-status-sakit-text',
    dot: 'bg-lilac',
    border: '',
  },
  Alpha: {
    bg: 'bg-status-alpha-bg',
    text: 'text-status-alpha-text',
    dot: 'bg-tomato',
    border: '',
  },
  Libur: {
    bg: 'bg-transparent',
    text: 'text-ink-soft',
    dot: 'bg-mist',
    border: 'border border-border-strong',
  },
  'Belum absen': {
    bg: 'bg-surface',
    text: 'text-ink-muted',
    dot: 'bg-mist',
    border: 'border-[1.5px] border-dashed border-mist',
  },
};

export const StatusBadge = React.memo(function StatusBadge({ status, solidAlpha = false }) {
  if (status === 'Alpha' && solidAlpha) {
    return (
      <span className="inline-flex items-center justify-center gap-1.5 w-[126px] px-3 py-1 rounded-full bg-tomato text-ink text-xs font-extrabold uppercase tracking-wide whitespace-nowrap">
        <span className="w-2 h-2 rounded-full bg-ink shrink-0" />
        Alpha
      </span>
    );
  }

  const style = STATUS_STYLES[status] || STATUS_STYLES['Belum absen'];

  return (
    <span
      className={`inline-flex items-center justify-center gap-1.5 w-[126px] px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide whitespace-nowrap ${style.bg} ${style.text} ${style.border}`}
    >
      <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} />
      {status || 'Belum absen'}
    </span>
  );
});
