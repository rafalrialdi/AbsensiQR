import React, { useMemo } from 'react';
import {
  AlertCircle,
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  CalendarX2,
  CameraOff,
  ClipboardList,
  Clock,
  Clock4,
  Coffee,
  FilePlus2,
  FileText,
  Headset,
  Info,
  Lock,
  Mail,
  MessageSquare,
  ShieldQuestion,
  Umbrella,
  XCircle,
} from 'lucide-react';
import {
  addDaysKey,
  formatFullDate,
  formatTimeOnly,
  formatWeekday,
  fromDateKey,
} from '../../lib/format';
import { AnimatedHeading } from '../AnimatedHeading';

const HRD_EMAIL = 'rafalrialdi1@gmail.com';

const CONFIG = {
  future: {
    icon: Clock4,
    badge: 'TANGGAL MENDATANG',
    badgeClass: 'text-sky',
    tag: 'Belum Dibuka',
    title: 'Belum Dapat Melakukan Presensi',
    description: 'Presensi hanya dapat dilakukan tepat pada hari kerja yang bersangkutan.',
    lockedLabel: 'Presensi Belum Dibuka untuk Tanggal Ini',
    helpTitle: 'Ingin mengajukan izin untuk tanggal ini?',
    helpDesc: 'Sampaikan pemberitahuan izin lebih awal melalui Chat Admin.',
  },
  before_start: {
    icon: ShieldQuestion,
    badge: 'BELUM MASUK MASA KERJA',
    badgeClass: 'text-ink-soft',
    tag: 'Di Luar Periode',
    title: 'Belum Masuk Masa Kerja',
    description: 'Tanggal ini masih sebelum tanggal mulai kerja Anda yang tercatat di sistem.',
    lockedLabel: 'Presensi Belum Tersedia',
    helpTitle: 'Tanggal mulai kerja belum sesuai?',
    helpDesc: 'Hubungi admin untuk memperbarui data tanggal mulai kerja Anda.',
  },
  after_end: {
    icon: ShieldQuestion,
    badge: 'MASA KERJA BERAKHIR',
    badgeClass: 'text-ink-soft',
    tag: 'Di Luar Periode',
    title: 'Masa Kerja Telah Berakhir',
    description: 'Tanggal ini sudah melewati tanggal berhenti kerja Anda yang tercatat di sistem.',
    lockedLabel: 'Presensi Tidak Tersedia',
    helpTitle: 'Data masa kerja perlu diperbarui?',
    helpDesc: 'Hubungi admin lewat Chat Admin untuk konfirmasi status akun Anda.',
  },
  no_schedule: {
    icon: CalendarClock,
    badge: 'TANPA JADWAL KERJA',
    badgeClass: 'text-ink-soft',
    tag: 'Belum Diatur',
    title: 'Kamu Tidak Memiliki Jadwal Kerja',
    description: 'Akun ini belum memiliki jadwal kerja. Hubungi admin bila seharusnya ikut absen.',
    lockedLabel: 'Jadwal Kerja Belum Diatur',
    helpTitle: 'Seharusnya Anda ikut presensi?',
    helpDesc: 'Minta admin mengatur hari kerja dan shift default Anda melalui Chat Admin.',
  },
};

function parseWorkdays(hariKerja) {
  if (Array.isArray(hariKerja)) return hariKerja.map(Number).filter((n) => n >= 1 && n <= 7);
  if (typeof hariKerja === 'string') {
    try {
      const parsed = JSON.parse(hariKerja);
      if (Array.isArray(parsed)) return parsed.map(Number).filter((n) => n >= 1 && n <= 7);
    } catch {
      return [];
    }
  }
  return [];
}

function getNextWorkdayKey(tanggal, hariKerja) {
  const workdays = parseWorkdays(hariKerja);
  const validDays = workdays.length > 0 ? workdays : [1, 2, 3, 4, 5];
  for (let offset = 1; offset <= 14; offset += 1) {
    const candidate = addDaysKey(tanggal, offset);
    const d = fromDateKey(candidate);
    if (!d) continue;
    const isoDay = d.getDay() === 0 ? 7 : d.getDay();
    if (validDays.includes(isoDay)) return candidate;
  }
  return addDaysKey(tanggal, 1);
}

function formatShiftName(shift) {
  if (!shift?.nama) return 'Shift Kerja';
  return shift.nama.toLowerCase().startsWith('shift') ? shift.nama : `Shift ${shift.nama}`;
}

function formatShiftFull(shift) {
  const name = formatShiftName(shift);
  if (shift?.jam_masuk && shift?.jam_pulang) {
    return `${name} (${formatTimeOnly(shift.jam_masuk)} – ${formatTimeOnly(shift.jam_pulang)} WIB)`;
  }
  return name;
}

function buildMailto(subject, body) {
  return `mailto:${HRD_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * Panel kondisi non-form: alpha / libur / future / before_start / after_end / tanpa jadwal.
 */
export default function AttendanceConditionPanel({
  condition,
  tanggal,
  reason,
  shift,
  hariKerja,
  onContactAdmin,
}) {
  const fullDate = formatFullDate(tanggal);

  const nextWorkdayKey = useMemo(
    () => getNextWorkdayKey(tanggal, hariKerja),
    [tanggal, hariKerja]
  );

  // =========================================================================
  // STATE: ALPHA (Tidak Hadir) — mengikuti desain Stitch Alpha
  // =========================================================================
  if (condition === 'alpha') {
    const shiftName = shift?.nama ? formatShiftName(shift) : null;
    const shiftFull = formatShiftFull(shift);
    const mailtoHref = buildMailto(
      `Sanggahan Presensi Alpha - ${fullDate}`,
      `Halo HRD,\n\nSaya ingin mengajukan sanggahan/klarifikasi presensi Alpha pada tanggal ${fullDate} (${shiftFull}).\n\nAlasan:\n`
    );

    return (
      <div className="bg-surface rounded-[24px] border-[1.5px] border-border p-5 sm:p-8 shadow-(--shadow-card) flex flex-col gap-6 relative transition-all">
        {/* Status Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-border/70">
          <div className="inline-flex items-center gap-2">
            <span className="font-extrabold text-xs uppercase tracking-wide text-tomato">
              ALPHA (Tidak Hadir)
            </span>
            {shiftName && <span className="text-xs font-medium text-ink-muted">{shiftName}</span>}
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-tomato">
            <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">Batas Sesi: (Terlewat)</span>
          </div>
        </div>

        {/* Big Visual Disabled / Alert Box */}
        <div className="p-5 sm:p-6 rounded-2xl bg-paper/50 border border-border flex flex-col sm:flex-row items-center gap-5">
          <div className="w-24 h-24 rounded-2xl border-2 border-dashed border-border-strong bg-white flex flex-col items-center justify-center text-center p-2 shrink-0 shadow-sm">
            <CameraOff className="w-8 h-8 text-ink-muted" aria-hidden="true" />
            <span className="text-[10px] font-extrabold text-ink-muted mt-1 leading-tight">
              Sesi QR Ditutup
            </span>
          </div>

          <div className="flex flex-col gap-1.5 text-center sm:text-left min-w-0">
            <AnimatedHeading
              text="Tidak Ditemukan Catatan Presensi"
              as="h2"
              className="font-display font-extrabold text-lg text-ink leading-tight"
            />
            <p className="text-xs text-ink-soft leading-relaxed">
              Tidak ditemukan catatan scan QR maupun rekaman biometrik pada sesi kerja{' '}
              <strong className="text-ink font-bold">{fullDate}</strong>. Sesi presensi tanggal ini
              telah ditutup permanen.
            </p>
            <div className="flex items-center justify-center sm:justify-start gap-2 pt-1 text-[11px] text-ink-muted">
              <AlertCircle className="w-3.5 h-3.5 text-tomato shrink-0" aria-hidden="true" />
              <span>Kamera &amp; Sesi Scan Dinonaktifkan Otomatis</span>
            </div>
          </div>
        </div>

        {/* Locked Form Status */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
              Status Formulir Presensi
            </span>
          </div>
          <div className="w-full min-h-[52px] px-4 py-2 bg-surface-subtle border-2 border-border/80 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-ink-muted select-none opacity-80">
            <div className="flex items-center gap-3 min-w-0">
              <Lock className="w-5 h-5 text-ink-muted shrink-0" aria-hidden="true" />
              <span className="font-bold text-sm text-ink-muted truncate">{shiftFull}</span>
            </div>
            <span className="text-tomato font-extrabold text-xs uppercase tracking-wide shrink-0">
              ALPHA (Tidak Hadir)
            </span>
          </div>
        </div>

        {/* Disabled Primary CTA Button */}
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            disabled
            className="w-full h-14 px-4 bg-border text-ink-muted/80 rounded-full font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-not-allowed select-none border border-border-strong/50"
          >
            <Lock className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="truncate">Sesi Presensi Telah Ditutup (Terkunci)</span>
          </button>
          <p className="text-[11px] text-ink-muted text-center flex items-center justify-center gap-1 font-medium">
            <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Data presensi tanggal ini telah diarsipkan oleh server dan terkunci secara permanen.
            </span>
          </p>
        </div>

        {/* Warm Objection / Sanggahan Block */}
        <div className="p-5 bg-butter/30 border border-butter/70 rounded-2xl flex flex-col gap-3.5">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-full bg-butter border border-ink/10 flex items-center justify-center text-ink shrink-0 shadow-sm">
              <ClipboardList className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col min-w-0">
              <h4 className="font-extrabold text-sm text-ink">
                Ada Kendala atau Sedang Dinas Luar?
              </h4>
              <p className="text-xs text-ink-soft leading-relaxed mt-0.5">
                Jika Anda sebenarnya hadir di lapangan atau berhalangan sakit namun belum sempat
                lapor, ajukan sanggahan sebelum rekapitulasi gaji bulanan.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1 sm:pl-[54px]">
            <button
              type="button"
              onClick={onContactAdmin}
              className="w-full sm:w-auto px-5 py-2.5 bg-ink text-white rounded-full text-xs font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft hover:-translate-y-0.5 active:translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-butter shrink-0" aria-hidden="true" />
              <span>Chat Admin</span>
            </button>
            <a
              href={mailtoHref}
              className="w-full sm:w-auto px-4 py-2.5 bg-white border border-border text-ink rounded-full text-xs font-extrabold shadow-(--shadow-btn-subtle) hover:bg-surface-subtle active:translate-y-0.5 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Mail className="w-4 h-4 text-sky shrink-0" aria-hidden="true" />
              <span>Hubungi HRD via Email</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // STATE: LIBUR — mengikuti desain Stitch Libur
  // =========================================================================
  if (condition === 'libur') {
    const liburBadge =
      reason === 'holiday'
        ? 'HARI LIBUR NASIONAL'
        : reason === 'exception_libur'
          ? 'LIBUR KHUSUS'
          : 'LIBUR AKHIR PEKAN';

    const jamMasuk = shift?.jam_masuk ? `${formatTimeOnly(shift.jam_masuk)} WIB` : '08:00 WIB';
    const nextDateFull = `${formatFullDate(nextWorkdayKey)} (${jamMasuk})`;
    const nextDateShort = `${formatWeekday(nextWorkdayKey)}, ${jamMasuk}`;
    const mailtoHref = buildMailto(
      `Pengajuan SPKL / Lembur Hari Libur - ${fullDate}`,
      `Halo HRD,\n\nSaya ingin mengajukan konfirmasi lembur / tugas khusus (SPKL) untuk hari libur tanggal ${fullDate}.\n\nDetail penugasan:\n`
    );

    return (
      <div className="bg-surface rounded-[24px] border-[1.5px] border-border p-5 sm:p-8 shadow-(--shadow-card) flex flex-col gap-6 relative transition-all">
        {/* Status Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-border/70">
          <div className="inline-flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-status-libur-bg text-status-libur-text border border-border-strong font-extrabold text-xs uppercase tracking-wide">
              {liburBadge}
            </span>
            <span className="text-xs font-semibold text-ink-muted">HARI TENANG</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-ink-soft">
            <Coffee className="w-4 h-4 text-sky shrink-0" aria-hidden="true" />
            <span className="tabular-nums">Presensi: Nonaktif</span>
          </div>
        </div>

        {/* Big Visual Libur / Rest Box */}
        <div className="p-5 sm:p-6 rounded-2xl bg-paper/50 border border-border flex flex-col sm:flex-row items-center gap-5">
          <div className="w-24 h-24 rounded-2xl border-2 border-border-strong bg-status-libur-bg flex flex-col items-center justify-center text-center p-2 shrink-0 shadow-sm">
            <Umbrella className="w-9 h-9 text-ink-soft" aria-hidden="true" />
            <span className="text-[10px] font-extrabold text-ink-soft mt-1 leading-tight">
              Hari Libur
            </span>
          </div>

          <div className="flex flex-col gap-1.5 text-center sm:text-left min-w-0">
            <AnimatedHeading
              text="Selamat Beristirahat! Hari Ini Libur"
              as="h2"
              className="font-display font-extrabold text-lg text-ink leading-tight"
            />
            <p className="text-xs text-ink-soft leading-relaxed">
              Sistem presensi tidak aktif untuk hari ini. Kantor beroperasi dalam status nonaktif
              dan presensi mandiri ditiadakan. Nikmati waktu libur Anda bersama keluarga dan orang
              terdekat.
            </p>
            <div className="flex items-center justify-center sm:justify-start gap-2 pt-1 text-[11px] text-ink-muted">
              <Clock className="w-3.5 h-3.5 text-sky shrink-0" aria-hidden="true" />
              <span>
                Presensi otomatis dibuka kembali:{' '}
                <strong className="text-ink font-bold">{nextDateFull}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Operational Summary Info Badges */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 bg-surface-subtle border border-border rounded-xl flex flex-col gap-1">
            <span className="text-[10px] font-extrabold text-ink-muted uppercase tracking-wider">
              Status Anda
            </span>
            <span className="text-xs font-extrabold text-ink flex items-center gap-1">LIBUR</span>
          </div>
          <div className="p-3 bg-surface-subtle border border-border rounded-xl flex flex-col gap-1">
            <span className="text-[10px] font-extrabold text-ink-muted uppercase tracking-wider">
              Shift Kerja
            </span>
            <span className="text-xs font-extrabold text-ink">Off / Libur (0 Jam)</span>
          </div>
          <div className="p-3 bg-surface-subtle border border-border rounded-xl flex flex-col gap-1">
            <span className="text-[10px] font-extrabold text-ink-muted uppercase tracking-wider">
              Jadwal Masuk Berikutnya
            </span>
            <span className="text-xs font-extrabold text-ink tabular-nums">{nextDateShort}</span>
          </div>
        </div>

        {/* Disabled Button State */}
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            disabled
            className="w-full h-14 px-4 bg-surface-subtle text-ink-muted rounded-full font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 cursor-not-allowed select-none border border-border"
          >
            <CalendarCheck2 className="w-5 h-5 text-ink-soft shrink-0" aria-hidden="true" />
            <span className="truncate">Presensi Tidak Diperlukan Hari Ini</span>
          </button>
          <p className="text-[11px] text-ink-muted text-center flex items-center justify-center gap-1 font-medium">
            <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              Presensi online akan dibuka kembali secara otomatis pada hari kerja berikutnya.
            </span>
          </p>
        </div>

        {/* Lembur / SPKL Block */}
        <div className="p-5 bg-butter/30 border border-butter/70 rounded-2xl flex flex-col gap-3.5">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-full bg-butter border border-ink/10 flex items-center justify-center text-ink shrink-0 shadow-sm">
              <CalendarPlus className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col min-w-0">
              <h4 className="font-extrabold text-sm text-ink">
                Ada Lembur Mendadak atau Tugas Khusus?
              </h4>
              <p className="text-xs text-ink-soft leading-relaxed mt-0.5">
                Jika Anda ditugaskan dinas akhir pekan atau lembur darurat, ajukan formulir SPKL
                untuk pencatatan kehadiran resmi.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1 sm:pl-[54px]">
            <button
              type="button"
              onClick={onContactAdmin}
              className="w-full sm:w-auto px-5 py-2.5 bg-ink text-white rounded-full text-xs font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft hover:-translate-y-0.5 active:translate-y-0.5 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4 text-butter shrink-0" aria-hidden="true" />
              <span>Chat Admin</span>
            </button>
            <a
              href={mailtoHref}
              className="w-full sm:w-auto px-4 py-2.5 bg-white border border-border text-ink rounded-full text-xs font-extrabold shadow-(--shadow-btn-subtle) hover:bg-surface-subtle active:translate-y-0.5 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Mail className="w-4 h-4 text-sky shrink-0" aria-hidden="true" />
              <span>Hubungi HRD via Email</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // OTHER STATES: future / before_start / after_end / no_schedule
  // =========================================================================
  const config = CONFIG[condition] || CONFIG[reason] || {
    icon: CalendarX2,
    badge: 'TIDAK TERJADWAL',
    badgeClass: 'text-ink-soft',
    tag: 'Tidak Aktif',
    title: 'Presensi Tidak Tersedia',
    description: 'Presensi tidak dapat dilakukan pada tanggal ini.',
    lockedLabel: 'Formulir Presensi Dinonaktifkan',
    helpTitle: 'Ada kendala jadwal?',
    helpDesc: 'Konfirmasikan ke admin melalui Chat Admin.',
  };
  const Icon = config.icon;

  return (
    <div className="bg-surface rounded-[24px] border-[1.5px] border-border p-5 sm:p-8 shadow-(--shadow-card) flex flex-col gap-5">
      {/* Top Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border/70">
        <span className={`font-extrabold text-xs uppercase tracking-wider ${config.badgeClass}`}>
          {config.badge}
        </span>
        <span className="text-xs font-bold text-ink-muted tabular-nums">{fullDate}</span>
      </div>

      {/* Visual Info Box */}
      <div className="p-5 sm:p-6 rounded-2xl border bg-paper/50 border-border flex flex-col sm:flex-row items-center gap-5">
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-2 border-dashed border-border-strong bg-white flex flex-col items-center justify-center text-center p-2 shrink-0 shadow-sm">
          <Icon className="w-7 h-7 sm:w-8 sm:h-8 text-ink-muted" aria-hidden="true" />
          <span className="text-[10px] font-extrabold text-ink-muted mt-1 leading-tight">
            {config.tag}
          </span>
        </div>

        <div className="flex flex-col gap-1.5 text-center sm:text-left min-w-0">
          <AnimatedHeading
            text={config.title}
            as="h2"
            className="font-display font-extrabold text-lg text-ink leading-tight"
          />
          <p className="text-xs sm:text-[13px] text-ink-soft leading-relaxed">
            {config.description}
          </p>
        </div>
      </div>

      {/* Locked State Indicator */}
      <div className="w-full h-12 px-4 bg-surface-subtle text-ink-muted rounded-full font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 border border-border select-none">
        <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{config.lockedLabel}</span>
      </div>

      {/* Warm Help / Objection Block */}
      <div className="p-4 sm:p-5 bg-butter/30 border border-butter/70 rounded-2xl flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-full bg-butter border border-ink/10 flex items-center justify-center text-ink shrink-0 shadow-sm">
            <Headset className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-extrabold text-sm text-ink">{config.helpTitle}</p>
            <p className="text-xs text-ink-soft leading-relaxed mt-0.5">{config.helpDesc}</p>
          </div>
        </div>
        <div className="sm:pl-[52px]">
          <button
            type="button"
            onClick={onContactAdmin}
            className="w-full sm:w-auto px-5 h-10 bg-ink text-white rounded-full text-xs font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft active:translate-y-0.5 transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-butter" aria-hidden="true" />
            <span>Ada kendala? Hubungi admin</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function AttendanceHelpCard({ onContactAdmin }) {
  return (
    <div className="p-4 bg-butter/30 border border-butter/60 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div className="flex items-center gap-3 text-left min-w-0">
        <span className="w-9 h-9 rounded-full bg-butter border border-ink/10 flex items-center justify-center text-ink shrink-0 shadow-sm">
          <Headset className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-extrabold text-xs text-ink">
            Izin dan berhalangan kerja atau kamera rusak?
          </p>
          <p className="text-xs text-ink-soft leading-relaxed">
            Ajukan dispensasi surat sakit atau kendala teknis lewat Chat Admin.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onContactAdmin}
        className="w-full sm:w-auto shrink-0 h-9 px-4 rounded-full bg-surface border border-border text-ink text-xs font-extrabold uppercase tracking-wider shadow-(--shadow-btn-subtle) hover:bg-surface-subtle transition-all cursor-pointer"
      >
        Hubungi Admin
      </button>
    </div>
  );
}
