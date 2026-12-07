import React from 'react';
import { Camera, Check, Navigation, RefreshCw, ShieldAlert, Trash2, VideoOff, X } from 'lucide-react';

const CHROME_STEPS = [
  'Ketuk ikon kunci / setelan di kiri alamat situs.',
  'Pilih "Izin situs" lalu aktifkan Kamera.',
  'Muat ulang halaman ini, lalu tekan "Coba lagi".',
];

const SAFARI_STEPS = [
  'Buka Setelan iPhone > Safari > Kamera.',
  'Pilih "Tanyakan" atau "Izinkan".',
  'Kembali ke halaman ini, muat ulang, lalu tekan "Coba lagi".',
];

function PermissionGuide() {
  return (
    <div className="mt-3 rounded-2xl bg-surface-subtle border border-border p-3.5 text-left">
      <div className="flex items-start gap-2 mb-2">
        <ShieldAlert className="w-4 h-4 text-status-terlambat-text shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-xs font-extrabold text-ink">Cara mengaktifkan izin kamera</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted mb-1">
            Chrome Android
          </p>
          <ol className="list-decimal list-inside space-y-0.5">
            {CHROME_STEPS.map((step) => (
              <li key={step} className="text-[11px] leading-relaxed text-ink-soft">
                {step}
              </li>
            ))}
          </ol>
        </div>
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted mb-1">
            Safari iPhone
          </p>
          <ol className="list-decimal list-inside space-y-0.5">
            {SAFARI_STEPS.map((step) => (
              <li key={step} className="text-[11px] leading-relaxed text-ink-soft">
                {step}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
        Dibuka dari aplikasi lain (WhatsApp, Instagram, dsb)? Ketuk menu lalu pilih
        <strong className="text-ink"> &ldquo;Buka di Chrome/Safari&rdquo;</strong>.
      </p>
    </div>
  );
}

/**
 * Kamera foto lokasi DI DALAM halaman (getUserMedia).
 * Tidak ada galeri / <input type="file"> / <input capture> sesuai PRD 6.2.
 */
export default function CameraCapture({
  videoRef,
  status,
  errorMessage,
  onStart,
  onStop,
  onCapture,
  foto,
  onRetry,
  onClear,
  disabled,
  capturing,
  gpsLabel,
  gpsReady = false,
  gpsStatus = 'idle',
}) {
  const isBusy = status === 'starting';
  const isLiveView = status === 'starting' || status === 'ready';

  if (foto) {
    const gpsWarning = gpsStatus === 'denied' || gpsStatus === 'error' || gpsStatus === 'unavailable';
    const gpsTitle = gpsReady
      ? 'GPS Terkunci Akurat'
      : gpsStatus === 'locating'
        ? 'Mengunci Lokasi GPS...'
        : gpsWarning
          ? 'Lokasi GPS Belum Aktif'
          : 'Foto Lokasi Siap';

    const bannerTone = gpsReady
      ? 'bg-status-hadir-bg/70 border-mint/20'
      : gpsWarning
        ? 'bg-status-terlambat-bg/70 border-saffron/30'
        : 'bg-surface border-border';

    const titleTone = gpsReady
      ? 'text-status-hadir-text'
      : gpsWarning
        ? 'text-status-terlambat-text'
        : 'text-ink-soft';

    return (
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-stretch bg-paper/50 p-4 rounded-2xl border border-border">
        <div className="sm:col-span-5 relative">
          <div className="relative w-full aspect-square rounded-[20px] overflow-hidden border-[1.5px] border-border shadow-(--shadow-btn-subtle) bg-ink">
            <img
              src={foto.previewUrl}
              alt="Foto verifikasi lokasi dan wajah"
              className="w-full h-full object-cover"
            />
            <span
              title="Foto terverifikasi siap dikirim"
              className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-mint text-white flex items-center justify-center shadow-md"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />
            </span>
          </div>
        </div>

        <div className="sm:col-span-7 flex flex-col gap-3 justify-center">
          <div className={`p-3 rounded-xl border ${bannerTone}`}>
            <div className={`flex items-center gap-1.5 mb-1 ${titleTone}`}>
              <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-extrabold text-xs uppercase tracking-wider">
                {gpsTitle}
              </span>
            </div>
            <p className="text-xs text-ink-soft leading-relaxed">
              {gpsLabel || 'Koordinat GPS akan diverifikasi server saat QR dipindai.'}
            </p>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onRetry}
              disabled={disabled}
              className="flex-1 h-10 px-4 bg-surface border border-border text-ink font-extrabold text-xs rounded-full shadow-(--shadow-btn-subtle) hover:bg-surface-subtle active:translate-y-0.5 transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Ambil Ulang Foto</span>
            </button>
            {onClear && (
              <button
                type="button"
                onClick={onClear}
                disabled={disabled}
                aria-label="Hapus foto"
                className="h-10 px-3 text-ink-muted hover:text-tomato rounded-full text-xs font-bold transition-colors inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Hapus</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (isLiveView) {
    return (
      <div className="bg-paper/50 p-4 sm:p-5 rounded-2xl border border-border flex flex-col gap-3">
        <div className="relative w-full aspect-square sm:aspect-[16/10] rounded-[20px] overflow-hidden border-[1.5px] border-border bg-ink">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            aria-label="Pratinjau kamera"
            className={`w-full h-full object-cover ${status === 'ready' ? 'opacity-100' : 'opacity-0'}`}
          />

          {isBusy && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
              <span className="w-14 h-14 rounded-full bg-white/10 border border-white/20 flex items-center justify-center">
                <RefreshCw className="w-6 h-6 text-white/80 animate-spin" aria-hidden="true" />
              </span>
              <p className="text-xs font-bold text-white/85">Membuka kamera...</p>
            </div>
          )}

          {status === 'ready' && (
            <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-ink/80 to-transparent">
              <p className="text-[11px] font-bold text-white/90 text-center">
                Posisikan wajah dan area sekitar dalam bingkai
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCapture}
            disabled={isBusy || disabled || capturing}
            aria-busy={capturing || isBusy}
            className="flex-1 inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft active:translate-y-0.5 active:shadow-none transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:translate-y-0"
          >
            <Camera className="w-4 h-4 text-butter" aria-hidden="true" />
            <span>{capturing ? 'Memproses foto...' : 'Ambil Foto'}</span>
          </button>
          {onStop && (
            <button
              type="button"
              onClick={onStop}
              disabled={disabled || capturing}
              aria-label="Tutup kamera"
              className="h-11 px-4 rounded-full bg-surface border border-border text-ink-soft text-xs font-extrabold hover:bg-surface-subtle transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Batal</span>
            </button>
          )}
        </div>

        {errorMessage && (
          <div role="alert" className="rounded-2xl bg-status-alpha-bg border border-tomato/25 p-3">
            <p className="text-xs font-semibold leading-relaxed text-status-alpha-text">
              {errorMessage}
            </p>
          </div>
        )}
      </div>
    );
  }

  const hasCamError = status === 'denied' || status === 'unavailable' || status === 'error';

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-paper/50 p-6 sm:p-8 rounded-2xl border border-border flex flex-col items-center justify-center text-center gap-4 min-h-[220px]">
        <button
          type="button"
          onClick={onStart}
          disabled={disabled}
          aria-label="Nyalakan kamera untuk mengambil foto"
          className="w-16 h-16 rounded-full bg-surface border-2 border-border shadow-(--shadow-btn-subtle) flex items-center justify-center text-ink group cursor-pointer hover:shadow-(--shadow-card) hover:border-ink/40 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {hasCamError ? (
            <VideoOff className="w-7 h-7 text-tomato transition-transform group-hover:scale-110" aria-hidden="true" />
          ) : (
            <Camera className="w-8 h-8 text-ink transition-transform group-hover:scale-110" aria-hidden="true" />
          )}
        </button>

        <div className="flex flex-col gap-1 max-w-sm">
          <h3 className="font-display font-extrabold text-lg text-ink leading-tight">
            {hasCamError ? 'Kamera Tidak Aktif' : 'Ambil Foto Lokasi & Wajah'}
          </h3>
          <p className="text-xs text-ink-muted font-medium leading-relaxed">
            {hasCamError
              ? 'Izinkan akses kamera pada browser Anda lalu tekan "Coba Lagi".'
              : 'Kamera akan mendeteksi wajah dan lokasi GPS secara otomatis'}
          </p>
        </div>

        <button
          type="button"
          onClick={onStart}
          disabled={disabled}
          className="h-10 px-5 bg-surface border border-border text-ink font-extrabold text-xs rounded-full shadow-(--shadow-btn-subtle) hover:bg-surface-subtle hover:border-ink/40 active:translate-y-0.5 transition-all inline-flex items-center justify-center gap-2 mt-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <Camera className="w-[18px] h-[18px] text-ink" aria-hidden="true" />
          <span>{hasCamError ? 'Coba Lagi' : 'Ambil Foto'}</span>
        </button>
      </div>

      {errorMessage && (
        <div role="alert" className="rounded-2xl bg-status-alpha-bg border border-tomato/25 p-3">
          <p className="text-xs font-semibold leading-relaxed text-status-alpha-text">
            {errorMessage}
          </p>
          {(status === 'denied' || status === 'unavailable') && <PermissionGuide />}
        </div>
      )}
    </div>
  );
}
