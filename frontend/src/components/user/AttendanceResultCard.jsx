import React, { useRef } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  LogIn,
  MapPin,
  Navigation,
  QrCode,
  Timer,
} from 'lucide-react';
import { AnimatedHeading } from '../AnimatedHeading';
import { useRowAnimation } from '../../hooks/useRowAnimation';
import { formatClock, formatFullDate, formatTimeOnly, orDash } from '../../lib/format';

/**
 * Kartu absensi setelah record tersimpan (kondisi `card` dari server).
 */
export default function AttendanceResultCard({ record, tanggal }) {
  const detailRef = useRef(null);

  // Rincian presensi muncul berurutan seperti baris data pada halaman admin.
  useRowAnimation(detailRef, {
    selector: '[data-detail-row]',
    attr: 'data-detail-row',
    direction: 'left',
    deps: [record?.id, record?.status],
    duration: 0.4,
    stagger: 0.06,
    ease: 'power2.out',
  });

  if (!record) return null;

  const jamMasuk = record.waktu_scan ? formatClock(record.waktu_scan) : null;
  const shiftHours =
    record.jam_masuk && record.jam_pulang
      ? `${formatTimeOnly(record.jam_masuk)}–${formatTimeOnly(record.jam_pulang)}`
      : null;
  const isManual = record.sumber === 'manual';

  const statusTone =
    record.status === 'Hadir'
      ? 'bg-status-hadir-bg text-status-hadir-text'
      : record.status === 'Terlambat'
        ? 'bg-status-terlambat-bg text-status-terlambat-text'
        : record.status === 'Sakit'
          ? 'bg-status-sakit-bg text-status-sakit-text'
          : 'bg-status-izin-bg text-status-izin-text';

  return (
    <div className="bg-surface rounded-[24px] border-[1.5px] border-border shadow-(--shadow-card) p-5 sm:p-8 flex flex-col gap-6">
      {/* Header status */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-border/70">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${statusTone}`}
          >
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <AnimatedHeading
              text={isManual ? 'Absensi Dicatat Admin' : 'Presensi Berhasil Tercatat'}
              as="p"
              className="font-display font-extrabold text-lg text-ink leading-tight truncate"
            />
            <p className="text-xs font-semibold text-ink-muted truncate">
              {formatFullDate(tanggal)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {jamMasuk && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-status-hadir-bg text-status-hadir-text font-bold text-xs sm:text-sm tabular-nums shadow-sm">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              {jamMasuk} WIB
            </span>
          )}
        </div>
      </div>

      {/* Photo Preview & GPS Validation */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-stretch bg-paper/50 p-4 rounded-2xl border border-border">
        <div className="sm:col-span-5 relative">
          <div className="relative w-full aspect-square rounded-[20px] overflow-hidden border-[1.5px] border-border shadow-(--shadow-btn-subtle) bg-ink">
            {record.foto_lokasi_url ? (
              <img
                src={record.foto_lokasi_url}
                alt="Foto lokasi saat absen"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/75 bg-ink">
                <QrCode className="w-9 h-9 text-butter" aria-hidden="true" />
                <p className="text-xs font-bold text-center px-4">
                  {isManual ? 'Absen manual tanpa foto' : 'Foto lokasi tidak tersedia'}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="sm:col-span-7 flex flex-col py-1 justify-center gap-3.5">
          <div className="bg-status-hadir-bg/70 p-3.5 rounded-xl border border-mint/20 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-status-hadir-text">
              <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-extrabold text-xs uppercase tracking-wider">
                {isManual ? 'Validasi Manual Admin' : 'Validasi Server Kantor'}
              </span>
            </div>
            <p className="text-xs text-ink-soft leading-relaxed">
              {isManual ? (
                <>
                  Kehadiran status <strong className="text-ink font-extrabold">{record.status}</strong>{' '}
                  dicatat oleh admin
                  {record.lokasi_nama ? (
                    <>
                      {' '}
                      untuk lokasi <strong className="text-ink font-extrabold">{record.lokasi_nama}</strong>
                    </>
                  ) : null}
                  .
                </>
              ) : (
                <>
                  Terdeteksi di{' '}
                  <strong className="text-ink font-extrabold">{orDash(record.lokasi_nama)}</strong>
                  {record.jarak_meter !== null && record.jarak_meter !== undefined ? (
                    <>
                      , jarak{' '}
                      <strong className="text-ink font-extrabold tabular-nums">
                        {Math.round(Number(record.jarak_meter))} meter
                      </strong>
                    </>
                  ) : null}
                  {record.accuracy ? (
                    <>
                      {' '}
                      (akurasi GPS{' '}
                      <strong className="text-ink font-extrabold tabular-nums">
                        {Math.round(Number(record.accuracy))} meter
                      </strong>
                      )
                    </>
                  ) : null}
                  .
                </>
              )}
            </p>
          </div>

          <div className="flex items-center justify-between text-[11px] text-ink-muted font-medium">
            <span className="flex items-center gap-1">
              <Check className="w-3.5 h-3.5 text-mint" aria-hidden="true" />
              {isManual ? 'Tercatat dalam sistem absensi' : 'Autentifikasi berhasil diproses'}
            </span>
          </div>
        </div>
      </div>

      {/* Attendance Details Breakdown Grid */}
      <div className="flex flex-col gap-2.5">
        <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
          Rincian Data Presensi
        </span>
        <div ref={detailRef} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {/* Jam Masuk */}
          <div
            data-detail-row="jam-masuk"
            className="p-3 bg-surface-subtle rounded-xl border border-border flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-status-hadir-bg text-status-hadir-text flex items-center justify-center shrink-0">
                <LogIn className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-ink-muted font-medium">Jam Masuk</span>
                <span className="font-extrabold text-ink tabular-nums text-sm truncate">
                  {jamMasuk ? `${jamMasuk} WIB` : 'Tidak tercatat'}
                </span>
              </div>
            </div>
            <span className={`px-2 py-0.5 rounded-full font-extrabold text-[11px] shrink-0 ${statusTone}`}>
              {record.status}
            </span>
          </div>

          {/* Shift Kerja */}
          <div
            data-detail-row="shift"
            className="p-3 bg-surface-subtle rounded-xl border border-border flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-sky-tint text-sky flex items-center justify-center shrink-0">
                <Timer className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-ink-muted font-medium">Shift Kerja</span>
                <span className="font-extrabold text-ink text-sm truncate">
                  {orDash(record.shift_nama)}
                </span>
              </div>
            </div>
            {shiftHours && (
              <span className="text-ink-muted font-semibold tabular-nums text-[11px] shrink-0">
                {shiftHours}
              </span>
            )}
          </div>

          {/* Metode Presensi */}
          <div
            data-detail-row="metode"
            className="p-3 bg-surface-subtle rounded-xl border border-border flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-butter/40 text-ink flex items-center justify-center shrink-0">
                <QrCode className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-ink-muted font-medium">Metode Presensi</span>
                <span className="font-extrabold text-ink text-sm truncate">
                  {isManual ? 'Manual (Admin)' : 'QR + GPS'}
                </span>
              </div>
            </div>
            {record.accuracy ? (
              <span className="text-mint font-extrabold text-[11px] tabular-nums shrink-0">
                Akurat {Math.round(Number(record.accuracy))}m
              </span>
            ) : (
              <span className="text-ink-muted font-semibold text-[11px] shrink-0">Valid</span>
            )}
          </div>

          {/* Lokasi Kerja */}
          <div
            data-detail-row="lokasi"
            className="p-3 bg-surface-subtle rounded-xl border border-border flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-ink/5 text-ink flex items-center justify-center shrink-0">
                <MapPin className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-ink-muted font-medium">Lokasi Kerja</span>
                <span className="font-extrabold text-ink text-sm truncate">
                  {orDash(record.lokasi_nama)}
                </span>
              </div>
            </div>
            {record.jarak_meter !== null && record.jarak_meter !== undefined && (
              <span className="text-ink-muted font-semibold tabular-nums text-[11px] shrink-0">
                {Math.round(Number(record.jarak_meter))} m
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
