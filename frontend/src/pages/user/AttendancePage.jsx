import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  Clock,
  Info,
  Loader2,
  Lock,
  QrCode,
  Timer,
  TrendingUp,
} from 'lucide-react';
import { api, ApiError } from '../../lib/api';
import {
  addDaysKey,
  formatClock,
  formatMonthLabel,
  formatShortDate,
  formatTimeOnly,
  formatWeekday,
  initialsOf,
  monthKeyOf,
  todayKey,
} from '../../lib/format';
import { captureFrame } from '../../lib/image';
import { useAttendanceDay, useAttendanceMonth, useActiveShifts } from '../../hooks/useAttendance';
import { useCamera } from '../../hooks/useCamera';
import { useGeolocation } from '../../hooks/useGeolocation';
import { useRowAnimation } from '../../hooks/useRowAnimation';
import { Skeleton } from '../../components/SkeletonLoader';
import { AnimatedHeading } from '../../components/AnimatedHeading';
import { AnimatedCounter } from '../../components/AnimatedCounter';
import DateNavigator from '../../components/user/DateNavigator';
import AttendanceCalendar from '../../components/user/AttendanceCalendar';
import CameraCapture from '../../components/user/CameraCapture';
import ScanQrModal from '../../components/user/ScanQrModal';
import AttendanceResultCard from '../../components/user/AttendanceResultCard';
import AttendanceConditionPanel, { AttendanceHelpCard } from '../../components/user/AttendanceConditionPanel';
import AttendanceErrorAlert from '../../components/user/AttendanceErrorAlert';

/**
 * Terjemahkan error server menjadi pesan spesifik sesuai PRD 6.2.
 * Server tetap sumber kebenaran; ini hanya memperjelas.
 */
function describeAttendanceError(error) {
  const raw = error?.message || '';
  const lower = raw.toLowerCase();

  if (error instanceof ApiError) {
    if (lower.includes('kode qr') || lower.includes('qr tidak valid')) {
      return `${raw} QR mungkin sudah diganti. Hubungi admin.`;
    }
    if (lower.includes('radius')) return raw;
    if (lower.includes('akurasi gps') || lower.includes('gps')) return raw;
    if (lower.includes('sesi absensi belum dibuka') || lower.includes('sudah berakhir')) {
      return `${raw}. Tunggu admin membuka sesi, lalu scan ulang.`;
    }
    if (lower.includes('sudah melakukan absensi')) {
      return 'Anda sudah absen hari ini. Muat ulang halaman untuk melihat kartu absensi.';
    }
    if (lower.includes('tidak dijadwalkan')) return raw;
    if (lower.includes('peserta absensi')) return raw;
    if (error.status >= 500) {
      return 'Server sedang bermasalah. Coba lagi beberapa saat, atau hubungi admin.';
    }
    return raw;
  }

  if (lower.includes('koneksi') || lower.includes('network') || lower.includes('fetch')) {
    return 'Koneksi terputus. Periksa jaringan Anda, lalu scan ulang.';
  }
  return raw || 'Absensi gagal dikirim. Coba scan ulang atau hubungi admin.';
}

function DaySkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      <div className="lg:col-span-7 flex flex-col gap-5">
        <Skeleton className="h-[460px] rounded-[24px]" />
      </div>
      <div className="lg:col-span-5 flex flex-col gap-5">
        <Skeleton className="h-44 rounded-[24px]" />
        <Skeleton className="h-72 rounded-[24px]" />
      </div>
    </div>
  );
}

const ACTIVITY_DOT = {
  Hadir: 'bg-mint',
  Terlambat: 'bg-saffron',
  Izin: 'bg-sky',
  Sakit: 'bg-lilac',
  Alpha: 'bg-tomato',
};

const ACTIVITY_PILL = {
  Hadir: 'bg-status-hadir-bg text-status-hadir-text',
  Terlambat: 'bg-status-terlambat-bg text-status-terlambat-text',
  Izin: 'bg-status-izin-bg text-status-izin-text',
  Sakit: 'bg-status-sakit-bg text-status-sakit-text',
  Alpha: 'bg-status-alpha-bg text-status-alpha-text',
};

/** Ringkasan bulan berjalan: memakai satu query bulan yang sama dengan kalender. */
function MonthSummary({ bulan }) {
  const { data } = useAttendanceMonth(bulan);
  const days = useMemo(() => data?.data?.days ?? [], [data]);
  const today = todayKey();
  const activityRef = useRef(null);

  const counts = useMemo(() => {
    const result = { Hadir: 0, Terlambat: 0, Alpha: 0, Izin: 0, Sakit: 0 };
    days.forEach((day) => {
      if (result[day.status] !== undefined) result[day.status] += 1;
    });
    return result;
  }, [days]);

  const recentDays = useMemo(() => {
    return days
      .filter(
        (day) =>
          day.tanggal <= today &&
          ['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpha'].includes(day.status)
      )
      .sort((a, b) => (a.tanggal < b.tanggal ? 1 : -1))
      .slice(0, 3);
  }, [days, today]);

  const total = counts.Hadir + counts.Terlambat + counts.Alpha;
  const onTimeNum = total > 0 ? (counts.Hadir / total) * 100 : 0;
  const lateNum = total > 0 ? (counts.Terlambat / total) * 100 : 0;
  const onTimeLabel = onTimeNum.toFixed(1);
  const monthName = formatMonthLabel(bulan).split(' ')[0] || 'Bulan Ini';

  const perfLabel =
    total === 0
      ? 'Belum ada catatan'
      : onTimeNum >= 90
        ? 'Performa Sangat Baik'
        : onTimeNum >= 75
          ? 'Cukup Baik'
          : 'Perlu Ditingkatkan';

  const perfTone =
    total === 0
      ? 'text-ink-muted'
      : onTimeNum >= 90
        ? 'text-mint'
        : onTimeNum >= 75
          ? 'text-status-terlambat-text'
          : 'text-status-alpha-text';

  useRowAnimation(activityRef, {
    selector: '[data-activity-day]',
    attr: 'data-activity-day',
    direction: 'right',
    deps: [recentDays],
    resetKey: bulan,
    duration: 0.45,
    stagger: 0.06,
    ease: 'power2.out',
  });

  return (
    <div className="bg-surface rounded-[24px] border-[1.5px] border-border p-5 sm:p-6 shadow-(--shadow-card) flex flex-col gap-5">
      <div className="flex items-center justify-between gap-2">
        <AnimatedHeading
          text={`Rekap ${monthName}`}
          as="h2"
          className="font-display font-extrabold text-lg sm:text-[20px] text-ink"
        />
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted bg-surface-subtle px-2.5 py-1 rounded-full border border-border shrink-0">
          Bulan Berjalan
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="bg-status-hadir-bg border border-mint/20 py-3 px-2 rounded-2xl flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-extrabold text-status-hadir-text uppercase tracking-wider">
            Hadir
          </span>
          <AnimatedCounter
            value={counts.Hadir}
            className="font-display font-extrabold text-3xl text-status-hadir-text tabular-nums my-0.5"
          />
          <span className="text-[11px] font-bold text-status-hadir-text/75">Hari</span>
        </div>

        <div className="bg-status-terlambat-bg border border-saffron/20 py-3 px-2 rounded-2xl flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-extrabold text-status-terlambat-text uppercase tracking-wider">
            Telat
          </span>
          <AnimatedCounter
            value={counts.Terlambat}
            className="font-display font-extrabold text-3xl text-status-terlambat-text tabular-nums my-0.5"
          />
          <span className="text-[11px] font-bold text-status-terlambat-text/75">Hari</span>
        </div>

        <div className="bg-status-alpha-bg border border-tomato/20 py-3 px-2 rounded-2xl flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-extrabold text-status-alpha-text uppercase tracking-wider">
            Alpha
          </span>
          <AnimatedCounter
            value={counts.Alpha}
            className="font-display font-extrabold text-3xl text-status-alpha-text tabular-nums my-0.5"
          />
          <span className="text-[11px] font-bold text-status-alpha-text/75">Hari</span>
        </div>
      </div>

      {(counts.Izin > 0 || counts.Sakit > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold">
          {counts.Izin > 0 && (
            <span className="px-3 py-1 rounded-full bg-status-izin-bg text-status-izin-text">
              Izin: {counts.Izin} hari
            </span>
          )}
          {counts.Sakit > 0 && (
            <span className="px-3 py-1 rounded-full bg-status-sakit-bg text-status-sakit-text">
              Sakit: {counts.Sakit} hari
            </span>
          )}
        </div>
      )}

      <div className="bg-surface-subtle p-3.5 rounded-2xl border border-border flex flex-col gap-2">
        <div className="flex justify-between items-center gap-2">
          <span className="text-xs font-bold text-ink">Ketepatan Waktu Presensi</span>
          <span className="text-sm font-extrabold text-mint tabular-nums">
            <AnimatedCounter value={onTimeNum} decimals={1} />%
          </span>
        </div>
        <div className="w-full bg-border h-2.5 rounded-full overflow-hidden flex">
          {onTimeNum > 0 && (
            <div
              className="bg-mint h-full transition-[width]"
              style={{ width: `${onTimeNum}%` }}
              title={`Tepat Waktu: ${onTimeLabel}%`}
            />
          )}
          {lateNum > 0 && (
            <div
              className="bg-saffron h-full transition-[width]"
              style={{ width: `${lateNum}%` }}
              title={`Terlambat: ${lateNum.toFixed(1)}%`}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted pt-0.5">
          <span>Target Minimal: &ge; 90%</span>
          <span className={`font-extrabold flex items-center gap-1 ${perfTone}`}>
            <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
            {perfLabel}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 pt-1">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
          Aktivitas 3 Hari Terakhir
        </span>
        {recentDays.length === 0 ? (
          <p className="text-xs font-medium text-ink-muted py-2">
            Belum ada catatan presensi pada bulan ini.
          </p>
        ) : (
          <div ref={activityRef} className="flex flex-col">
            {recentDays.map((item, idx) => {
              const scanTime = item.waktu_scan ? formatClock(item.waktu_scan) : '';
              return (
                <div
                  key={item.tanggal}
                  data-activity-day={item.tanggal}
                  className={`flex items-center justify-between py-2 text-xs gap-2 ${
                    idx < recentDays.length - 1 ? 'border-b border-border/70' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${ACTIVITY_DOT[item.status] || 'bg-mist'}`}
                      aria-hidden="true"
                    />
                    <span className="text-ink font-semibold truncate">
                      {formatWeekday(item.tanggal)}, {formatShortDate(item.tanggal)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                    {scanTime && <span className="text-ink font-bold">{scanTime} WIB</span>}
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                        ACTIVITY_PILL[item.status] || 'bg-surface-subtle text-ink-soft'
                      }`}
                    >
                      {item.status === 'Hadir'
                        ? 'Tepat Waktu'
                        : item.status === 'Terlambat'
                          ? 'Terlambat'
                          : item.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function AttendanceForm({ day, me, onSuccess, onContactAdmin }) {
  const queryClient = useQueryClient();
  const { data: shiftRes } = useActiveShifts();
  const shifts = useMemo(() => shiftRes?.data?.shifts ?? [], [shiftRes]);

  const { videoRef, status: camStatus, errorMessage: camError, start: startCamera, stop: stopCamera } =
    useCamera();
  const geo = useGeolocation();

  const [foto, setFoto] = useState(null);
  const [capturing, setCapturing] = useState(false);
  const [shiftId, setShiftId] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [fotoError, setFotoError] = useState('');
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleStartCamera = useCallback(() => {
    geo.start();
    startCamera();
  }, [startCamera, geo]);

  // Shift default otomatis terisi (PRD 6.2 langkah 2). Diturunkan saat render:
  // begitu pengguna memilih sendiri, pilihan itu yang dipakai.
  const defaultShiftId = useMemo(() => {
    const preferred = day?.shift?.id || day?.record?.shift_id;
    if (preferred) return String(preferred);
    if (shifts.length === 1) return String(shifts[0].id);
    return '';
  }, [day?.shift?.id, day?.record?.shift_id, shifts]);

  const effectiveShiftId = shiftId || defaultShiftId;
  const selectedShift =
    shifts.find((s) => String(s.id) === String(effectiveShiftId)) || day?.shift || null;

  // Bersihkan object URL pratinjau saat foto diganti / komponen dilepas.
  const previewRef = useRef(null);
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    []
  );

  const handleCapture = useCallback(async () => {
    if (!videoRef.current || capturing) return;
    setCapturing(true);
    setFotoError('');
    try {
      const file = await captureFrame(videoRef.current);
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      const previewUrl = URL.createObjectURL(file);
      previewRef.current = previewUrl;
      setFoto({ file, previewUrl });
      // Foto sudah tersimpan; stream tidak lagi dibutuhkan.
      stopCamera();
      // Jangan reset kunci GPS jika sudah siap atau sedang mencari
      if (geo.status !== 'ready' && geo.status !== 'locating') {
        geo.start();
      }
    } catch (error) {
      setFotoError(error?.message || 'Foto gagal diambil. Coba lagi.');
    } finally {
      setCapturing(false);
    }
  }, [videoRef, capturing, stopCamera, geo]);

  const handleRetryPhoto = useCallback(() => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setFoto(null);
    setFotoError('');
    geo.start();
    startCamera();
  }, [startCamera, geo]);

  const handleClearPhoto = useCallback(() => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setFoto(null);
    setFotoError('');
    stopCamera();
  }, [stopCamera]);

  const submitMut = useMutation({
    mutationFn: (formData) => api('/attendance', { method: 'POST', body: formData }),
    onSuccess: (res) => {
      const record = res?.data?.record || null;
      queryClient.invalidateQueries({ queryKey: ['attendance', 'day'] });
      queryClient.invalidateQueries({ queryKey: ['attendance', 'month'] });
      setScanOpen(false);
      setErrorMsg('');
      onSuccess?.(record);
    },
    onError: (error) => {
      setScanOpen(false);
      setErrorMsg(describeAttendanceError(error));
      // Foto TETAP tersimpan agar user cukup scan ulang (PRD 6.2 alur kirim).
    },
  });

  // QR tidak boleh dibuka sebelum browser sudah memberikan koordinat beserta
  // nilai akurasinya. Ini menghindari QR terbaca lebih dulu lalu pengguna
  // terjebak menunggu/error GPS di dalam scanner.
  // `watchPosition` bisa memperoleh posisi awal sebelum jendela penguncian
  // selesai. Jangan aktifkan scanner pada posisi antara tersebut: pengguna
  // harus menunggu state hook benar-benar `ready` / "GPS Terkunci Akurat".
  const gpsReady =
    geo.status === 'ready' &&
    Boolean(geo.position) &&
    Number.isFinite(Number(geo.position?.accuracy));
  const canSubmit =
    Boolean(foto) && Boolean(effectiveShiftId) && gpsReady && !submitMut.isPending && !locating;

  const handleOpenScan = useCallback(() => {
    if (!foto || !effectiveShiftId || submitMut.isPending || locating) return;
    setErrorMsg('');
    // Jika GPS belum siap, tetap lanjutkan pencarian tetapi jangan membuka
    // scanner. Tombol akan aktif otomatis saat akurasinya tersedia.
    if (!gpsReady) {
      geo.start();
      return;
    }
    setScanOpen(true);
  }, [foto, effectiveShiftId, submitMut.isPending, locating, gpsReady, geo]);

  const handleQrDetected = useCallback(
    async (kode) => {
      if (submitMut.isPending || locating || !foto || !effectiveShiftId) return;

      // QR bisa terbaca dalam milidetik, sedangkan GPS butuh beberapa detik.
      // Tunggu posisi terbaik (maks 10 dtk) sebelum menyusun request.
      setLocating(true);
      let pos = geo.position;
      try {
        if (!pos) pos = await geo.waitForPosition(10000);
      } finally {
        setLocating(false);
      }

      if (!pos) {
        setScanOpen(false);
        setErrorMsg(
          geo.status === 'denied'
            ? 'Izin lokasi ditolak. Aktifkan izin lokasi untuk situs ini, lalu tekan "Scan ulang".'
            : 'Lokasi belum terbaca. Aktifkan GPS dan izinkan akses lokasi, lalu tekan "Scan ulang".'
        );
        return;
      }

      const formData = new FormData();
      formData.append('kode_qr', String(kode).trim());
      formData.append('shift_id', String(effectiveShiftId));
      formData.append('latitude', String(pos.latitude));
      formData.append('longitude', String(pos.longitude));
      formData.append('accuracy', String(pos.accuracy));
      formData.append('foto', foto.file, foto.file.name || 'foto-absen.jpg');

      // Satu request multipart (PRD 6.2 alur kirim langkah 2).
      submitMut.mutate(formData);
    },
    [submitMut, foto, effectiveShiftId, geo, locating]
  );

  const gpsLabel = useMemo(() => {
    if (geo.status === 'ready' && geo.position) {
      const loc = me?.lokasi;
      if (loc?.latitude != null && loc?.longitude != null) {
        const jarak = Math.round(
          haversineMeters(
            geo.position.latitude,
            geo.position.longitude,
            Number(loc.latitude),
            Number(loc.longitude)
          )
        );
        const radius = loc.radius ?? 50;
        const namaLokasi = loc.nama_lokasi || day?.session?.lokasi_nama || 'Kantor';
        if (jarak <= radius) {
          return `Terdeteksi ${jarak} meter dari titik koordinat ${namaLokasi} (Radius aman < ${radius} meter).`;
        }
        return `Terdeteksi ${jarak} meter dari ${namaLokasi} (Radius kantor ${radius} meter · akurasi ±${Math.round(geo.position.accuracy)}m).`;
      }
      return `Koordinat GPS terkunci akurat (±${Math.round(geo.position.accuracy)} meter). Siap diverifikasi server saat scan QR.`;
    }
    if (geo.status === 'denied') {
      return 'Izin lokasi ditolak. Aktifkan izin lokasi browser agar absensi dapat diverifikasi.';
    }
    if (geo.status === 'locating') return 'Mengunci koordinat GPS secara otomatis...';
    if (geo.status === 'error' || geo.status === 'unavailable') {
      return 'Lokasi GPS belum terbaca. Pastikan GPS aktif lalu scan ulang.';
    }
    return 'Lokasi GPS akan diambil dan diverifikasi server saat scan QR.';
  }, [geo.status, geo.position, me?.lokasi, day?.session?.lokasi_nama]);

  const shiftDotClass = useMemo(() => {
    const nama = selectedShift?.nama?.toLowerCase() || '';
    if (!effectiveShiftId) return 'bg-mist';
    if (nama.includes('siang')) return 'bg-sky';
    if (nama.includes('malam')) return 'bg-lilac';
    return 'bg-mint';
  }, [effectiveShiftId, selectedShift?.nama]);

  return (
    <div className="bg-surface rounded-[24px] border-[1.5px] border-border shadow-(--shadow-card) p-5 sm:p-8 flex flex-col gap-6">
      {/* Status banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border/70">
        <div className="inline-flex items-center gap-2">
          <Clock className="w-4 h-4 text-ink-muted" aria-hidden="true" />
          <span className="font-extrabold text-xs uppercase tracking-wider text-ink-muted">
            Belum Absen Masuk
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <span className="text-ink-muted font-semibold">Koneksi Karyawan:</span>
          <span className={isOnline ? 'text-mint font-extrabold' : 'text-status-alpha-text font-extrabold'}>
            {isOnline ? 'Aktif & Stabil' : 'Terputus'}
          </span>
        </div>
      </div>

      {/* Langkah 1: foto */}
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-ink text-white font-extrabold text-xs flex items-center justify-center shrink-0">
            1
          </span>
          <AnimatedHeading
            text="Ambil Foto Lokasi & Wajah"
            as="h2"
            className="font-display font-extrabold text-lg text-ink"
          />
        </div>

        <CameraCapture
          videoRef={videoRef}
          status={camStatus}
          errorMessage={camError || fotoError}
          onStart={handleStartCamera}
          onStop={stopCamera}
          onCapture={handleCapture}
          foto={foto}
          onRetry={handleRetryPhoto}
          onClear={handleClearPhoto}
          disabled={submitMut.isPending}
          capturing={capturing}
          gpsLabel={gpsLabel}
          gpsReady={geo.status === 'ready' && Boolean(geo.position)}
          gpsStatus={geo.status}
        />
      </div>

      {/* Langkah 2: shift */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-ink text-white font-extrabold text-xs flex items-center justify-center shrink-0">
            2
          </span>
          <AnimatedHeading
            text="Pilih Shift Kerja Hari Ini"
            as="h2"
            className="font-display font-extrabold text-lg text-ink"
          />
        </div>

        <div className="relative">
          <span
            aria-hidden="true"
            className={`w-3 h-3 rounded-full absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none ${shiftDotClass}`}
          />
          <select
            id="shift_id"
            value={effectiveShiftId}
            onChange={(event) => setShiftId(event.target.value)}
            disabled={submitMut.isPending}
            aria-label="Pilih shift kerja"
            className="w-full h-[52px] pl-10 pr-11 bg-surface border-2 border-border rounded-2xl shadow-(--shadow-btn-subtle) text-sm font-extrabold text-ink appearance-none hover:border-ink/40 focus:border-ink focus:outline-none transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <option value="">Pilih shift kerja</option>
            {shifts.map((shift) => {
              const label = shift.nama.toLowerCase().startsWith('shift')
                ? shift.nama
                : `Shift ${shift.nama}`;
              return (
                <option key={shift.id} value={shift.id}>
                  {label} ({formatTimeOnly(shift.jam_masuk)} – {formatTimeOnly(shift.jam_pulang)} WIB)
                </option>
              );
            })}
          </select>
          <ChevronDown
            aria-hidden="true"
            className="w-5 h-5 text-ink-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
          />
        </div>

        {selectedShift && (
          <p className="text-xs font-semibold text-ink-muted flex items-center gap-1.5">
            <Timer className="w-3.5 h-3.5 text-ink-soft" aria-hidden="true" />
            Toleransi keterlambatan {selectedShift.toleransi_menit ?? 0} menit
          </p>
        )}
      </div>

      {/* Error */}
      {errorMsg && (
        <AttendanceErrorAlert
          message={errorMsg}
          onRetry={handleOpenScan}
          onContactAdmin={() => onContactAdmin(selectedShift?.nama)}
          retrying={submitMut.isPending}
        />
      )}

      {/* Langkah 3: kirim */}
      <div className="flex flex-col gap-2.5 pt-1">
        <button
          type="button"
          onClick={handleOpenScan}
          disabled={!canSubmit}
          aria-busy={submitMut.isPending || locating}
          className="w-full h-14 rounded-full bg-ink text-white font-extrabold text-[15px] sm:text-base tracking-wide shadow-(--shadow-btn) hover:bg-ink-soft hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-(--shadow-btn-subtle) transition-all flex items-center justify-center gap-3 group cursor-pointer disabled:hover:bg-ink disabled:hover:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitMut.isPending ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              <span>Mengirim absensi...</span>
            </>
          ) : (
            <>
              <span className="w-8 h-8 rounded-full bg-butter text-ink flex items-center justify-center shrink-0 group-hover:rotate-12 transition-transform">
                <QrCode className="w-4 h-4" aria-hidden="true" />
              </span>
              <span>Scan QR untuk Kirim Absensi</span>
              <ArrowRight
                className="w-5 h-5 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </>
          )}
        </button>

        <p className="text-xs text-ink-muted text-center flex items-center justify-center gap-1 font-medium">
          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Koordinat GPS terenkripsi otomatis langsung ke server presensi.
        </p>

        {!foto || !effectiveShiftId || !gpsReady ? (
          <div className="flex flex-col items-center gap-2">
            <p className="text-[11px] font-semibold text-ink-muted text-center">
              {!foto && !effectiveShiftId
                ? 'Ambil foto dan pilih shift untuk mengaktifkan tombol.'
                : !foto
                  ? 'Ambil foto lokasi untuk mengaktifkan tombol.'
                  : !effectiveShiftId
                    ? 'Pilih shift kerja untuk mengaktifkan tombol.'
                    : geo.status === 'locating'
                      ? 'Memuat akurasi GPS untuk mengaktifkan tombol scan QR.'
                      : 'Akurasi GPS belum tersedia. Aktifkan lokasi lalu coba lagi.'}
            </p>
            {foto && effectiveShiftId && !gpsReady && geo.status !== 'locating' && (
              <button
                type="button"
                onClick={() => geo.start()}
                className="h-9 px-4 rounded-full bg-surface-subtle border border-border text-ink text-xs font-extrabold hover:bg-surface-tint transition-colors cursor-pointer"
              >
                Coba Kunci GPS Lagi
              </button>
            )}
          </div>
        ) : null}
      </div>

      <AttendanceHelpCard onContactAdmin={() => onContactAdmin(selectedShift?.nama)} />

      <ScanQrModal
        open={scanOpen}
        onClose={() => {
          if (submitMut.isPending) return;
          setScanOpen(false);
        }}
        onDetected={handleQrDetected}
        submitting={submitMut.isPending || locating}
        busyLabel={locating ? 'Mengambil lokasi GPS...' : 'Mengirim absensi...'}
        gpsLabel={gpsLabel}
      />
    </div>
  );
}

function AttendanceContent({ tanggal, onTanggalChange, onOpenCalendar, calendarOpen }) {
  const navigate = useNavigate();
  const { me } = useOutletContext() || {};
  const [justSubmitted, setJustSubmitted] = useState(null);
  const profileRowsRef = useRef(null);

  const { data: dayRes } = useAttendanceDay(tanggal);
  const day = dayRes?.data || null;
  const bulan = monthKeyOf(tanggal);

  const condition = day?.condition || 'libur';
  const record =
    justSubmitted && justSubmitted.tanggal === tanggal ? justSubmitted.record : day?.record;

  useRowAnimation(profileRowsRef, {
    selector: '[data-profile-row]',
    attr: 'data-profile-row',
    direction: 'left',
    deps: [me?.id, me?.departemen, me?.penempatan, me?.atasan_langsung],
    duration: 0.4,
    stagger: 0.06,
    ease: 'power2.out',
  });

  const handleContactAdmin = useCallback(
    (shiftName) => {
      const template = `Halo admin, saya ada kendala absen tanggal ${tanggal}${
        shiftName ? ` (shift ${shiftName})` : ''
      }.`;
      navigate('/chat', { state: { draft: template } });
    },
    [navigate, tanggal]
  );

  return (
    <div className="max-w-[1240px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-9 flex flex-col gap-6 sm:gap-8">
      {/* Header + pemilih tanggal */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="min-w-0">
          <AnimatedHeading
            text="Presensi Harian"
            as="h1"
            className="font-display font-extrabold text-[clamp(1.75rem,4vw,2.25rem)] leading-tight text-ink tracking-tight"
          />
        </div>
        <div className="md:self-end w-full md:w-auto">
          <DateNavigator
            tanggal={tanggal}
            onChange={onTanggalChange}
            onOpenCalendar={onOpenCalendar}
            calendarOpen={calendarOpen}
          />
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Kolom kiri */}
        <div className="lg:col-span-7 flex flex-col gap-5 min-w-0">
          {(condition === 'card' || justSubmitted?.tanggal === tanggal) && record ? (
            <AttendanceResultCard record={record} tanggal={tanggal} />
          ) : condition === 'form' ? (
            <AttendanceForm
              day={day}
              me={me}
              onSuccess={(created) => setJustSubmitted({ tanggal, record: created })}
              onContactAdmin={handleContactAdmin}
            />
          ) : (
            <AttendanceConditionPanel
              condition={condition}
              reason={day?.reason}
              tanggal={tanggal}
              shift={day?.shift || me?.shift}
              hariKerja={me?.hari_kerja}
              onContactAdmin={() => handleContactAdmin()}
            />
          )}

          {condition === 'card' && (
            <AttendanceHelpCard onContactAdmin={() => handleContactAdmin()} />
          )}
        </div>

        {/* Kolom kanan */}
        <div className="lg:col-span-5 flex flex-col gap-6 min-w-0">
          {/* Kartu Profil Karyawan Mini */}
          <div className="bg-surface rounded-[24px] border-[1.5px] border-border p-5 sm:p-6 shadow-(--shadow-card) flex flex-col gap-4">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                {me?.foto_profil_url ? (
                  <img
                    src={me.foto_profil_url}
                    alt={me?.nama ? `Foto ${me.nama}` : 'Foto profil'}
                    className="w-16 h-16 rounded-full object-cover border-2 border-border shadow-(--shadow-btn-subtle)"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-butter border-2 border-ink/10 flex items-center justify-center font-display font-extrabold text-xl text-ink">
                    {initialsOf(me?.nama)}
                  </div>
                )}
              </div>
              <div className="flex flex-col min-w-0">
                <h3 className="font-display font-extrabold text-xl text-ink leading-tight truncate">
                  {me?.nama || 'Karyawan'}
                </h3>
                <span className="text-xs font-semibold text-ink-soft truncate">
                  {me?.jabatan || 'Karyawan'}
                </span>
                <span className="text-[11px] font-extrabold text-ink-muted tabular-nums mt-0.5 tracking-wider truncate">
                  NIK: {me?.nik || '-'}
                </span>
              </div>
            </div>

            <div className="h-[1.5px] bg-border/60" />

            <div ref={profileRowsRef} className="flex flex-col gap-2 text-xs">
              <div
                data-profile-row="departemen"
                className="flex justify-between items-center gap-3 py-0.5"
              >
                <span className="text-ink-muted font-medium">Departemen</span>
                <span className="text-ink font-extrabold text-right truncate">
                  {me?.departemen || '-'}
                </span>
              </div>
              <div
                data-profile-row="penempatan"
                className="flex justify-between items-center gap-3 py-0.5"
              >
                <span className="text-ink-muted font-medium">Penempatan</span>
                <span className="text-ink font-extrabold text-right truncate">
                  {me?.penempatan || '-'}
                </span>
              </div>
              <div
                data-profile-row="atasan"
                className="flex justify-between items-center gap-3 py-0.5"
              >
                <span className="text-ink-muted font-medium">Atasan Langsung</span>
                <span className="text-ink font-extrabold text-right truncate">
                  {me?.atasan_langsung || '-'}
                </span>
              </div>
            </div>
          </div>

          <MonthSummary bulan={bulan} />

          {day?.session?.terbuka && (
            <div className="rounded-2xl border border-mint/25 bg-status-hadir-bg/70 p-4 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-status-hadir-text shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs font-semibold text-status-hadir-text leading-relaxed">
                Sesi absensi sedang dibuka di <strong>{day.session.lokasi_nama}</strong>. Scan QR
                yang tertempel di lokasi tersebut.
              </p>
            </div>
          )}

          {day?.status && condition !== 'form' && condition !== 'card' && (
            <div className="rounded-2xl border border-border bg-surface-subtle p-4 flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
              <p className="text-xs font-semibold text-ink-soft">
                Status tercatat: <strong>{day.status}</strong>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * State tanggal disimpan di luar Suspense agar pindah tanggal tidak
 * mengembalikan pilihan ke hari ini saat data dimuat.
 */
export default function AttendancePage() {
  const [tanggal, setTanggal] = useState(todayKey);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const shiftDay = useCallback((delta) => setTanggal((prev) => addDaysKey(prev, delta)), []);

  return (
    <>
      <React.Suspense
        fallback={
          <div className="max-w-[1240px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
            <DaySkeleton />
          </div>
        }
      >
        <AttendanceContent
          tanggal={tanggal}
          onTanggalChange={shiftDay}
          onOpenCalendar={() => setCalendarOpen(true)}
          calendarOpen={calendarOpen}
        />
      </React.Suspense>

      <AttendanceCalendar
        open={calendarOpen}
        tanggal={tanggal}
        onSelect={setTanggal}
        onClose={() => setCalendarOpen(false)}
      />
    </>
  );
}
