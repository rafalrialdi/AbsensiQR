import React from 'react';
import { AlertCircle, MessageSquare, RefreshCw } from 'lucide-react';

/**
 * Pesan error absen yang spesifik + tombol "Ada kendala? Hubungi admin"
 * (PRD 6.2: semua pesan error absen wajib menyertakan jalan ke Chat Admin).
 */
export default function AttendanceErrorAlert({ message, onRetry, onContactAdmin, retrying }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="rounded-2xl border border-tomato/30 bg-status-alpha-bg p-4 flex flex-col gap-3"
    >
      <div className="flex items-start gap-2">
        <AlertCircle className="w-4 h-4 text-status-alpha-text shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-[13px] font-extrabold text-status-alpha-text">Absensi gagal dikirim</p>
          <p className="mt-0.5 text-xs font-semibold leading-relaxed text-status-alpha-text/90">
            {message}
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={onRetry}
          disabled={retrying}
          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full bg-surface border border-border-strong text-ink text-xs font-extrabold hover:bg-surface-subtle transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Scan ulang
        </button>
        <button
          type="button"
          onClick={onContactAdmin}
          className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full bg-ink text-white text-xs font-extrabold shadow-(--shadow-btn) hover:bg-ink/90 transition-colors cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
          Ada kendala? Hubungi admin
        </button>
      </div>
    </div>
  );
}