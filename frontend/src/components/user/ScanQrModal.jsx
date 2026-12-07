import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { ArrowLeft, Camera, Loader2, X } from 'lucide-react';

/** Scanner QR native-browser. Di mobile tampil full screen agar kamera dan tombol kembali nyaman dijangkau. */
export default function ScanQrModal({
  open,
  onClose,
  onDetected,
  submitting,
  busyLabel,
  gpsLabel,
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(0);
  const doneRef = useRef(false);
  const requestIdRef = useRef(0);
  const onDetectedRef = useRef(onDetected);
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);
  const [status, setStatus] = useState('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const stopStream = useCallback(() => {
    requestIdRef.current += 1;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) stream.getTracks().forEach((track) => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const scanLoop = useCallback(() => {
    function tick() {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || doneRef.current) return;
      if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
        const width = video.videoWidth;
        const height = video.videoHeight;
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (context) {
          context.drawImage(video, 0, 0, width, height);
          const result = jsQR(context.getImageData(0, 0, width, height).data, width, height, {
            inversionAttempts: 'dontInvert',
          });
          if (result?.data) {
            doneRef.current = true;
            stopStream();
            onDetectedRef.current?.(result.data);
            return;
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    }
    tick();
  }, [stopStream]);

  const start = useCallback(async () => {
    stopStream();
    const requestId = requestIdRef.current;
    doneRef.current = false;
    setErrorMessage('');
    setStatus('starting');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setErrorMessage('Browser ini tidak mendukung kamera. Buka di Chrome atau Safari terbaru.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (requestId !== requestIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setStatus('ready');
      rafRef.current = requestAnimationFrame(scanLoop);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      const name = error?.name || '';
      setStatus('error');
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setErrorMessage('Izin kamera ditolak. Aktifkan izin kamera untuk situs ini, lalu tekan "Coba lagi".');
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        setErrorMessage('Kamera tidak ditemukan di perangkat ini. Hubungi admin untuk absen manual.');
      } else {
        setErrorMessage(error?.message || 'Kamera gagal dibuka. Tekan "Coba lagi".');
      }
    }
  }, [scanLoop, stopStream]);

  useEffect(() => {
    if (!open) return undefined;
    start();
    return () => stopStream();
    // Kamera dibuka satu kali per modal. Callback scanner berubah ketika GPS
    // diperbarui, tetapi pembaruan tersebut tidak boleh merestart stream.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose, submitting]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-0 sm:p-6" data-lenis-prevent>
      <div className="absolute inset-0 bg-ink/70 backdrop-blur-sm" aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Scan QR absensi"
        className="relative w-full max-w-lg h-[100dvh] sm:h-auto bg-ink sm:bg-surface sm:rounded-3xl sm:border sm:border-border shadow-[0_24px_60px_-20px_rgba(14,26,68,0.6)] overflow-hidden flex flex-col"
      >
        <header className="absolute inset-x-0 top-0 z-10 sm:static flex items-center justify-between gap-3 px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-4 sm:py-3 sm:bg-surface sm:border-b sm:border-border/70">
          <button type="button" onClick={onClose} disabled={submitting} aria-label="Kembali dari scanner" className="sm:hidden w-11 h-11 rounded-full bg-white text-ink flex items-center justify-center shadow-md active:scale-95 transition-transform cursor-pointer disabled:opacity-60">
            <ArrowLeft className="w-5 h-5 stroke-[2.8]" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1 sm:flex-none">
            <h2 className="font-display font-extrabold text-[22px] sm:text-base tracking-tight text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)] sm:drop-shadow-none sm:text-ink">Scan QR<span className="hidden sm:inline"> Absensi</span></h2>
            <p className="hidden sm:block text-[11px] font-semibold text-ink-muted">Arahkan kamera ke QR yang tertempel di lokasi kerja</p>
          </div>
          <button type="button" onClick={onClose} disabled={submitting} aria-label="Tutup scanner" className="hidden sm:flex w-9 h-9 rounded-full bg-surface-subtle text-ink items-center justify-center hover:bg-border/60 transition-colors cursor-pointer shrink-0 disabled:opacity-60">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <main className="relative flex-1 min-h-0 sm:flex-none sm:aspect-square bg-ink flex items-center justify-center px-6 sm:px-0">
          <video ref={videoRef} playsInline muted autoPlay aria-label="Pratinjau kamera scanner" className="absolute inset-0 w-full h-full object-cover" />
          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="relative w-[250px] sm:w-[62%] aspect-square rounded-[36px] sm:rounded-none sm:border-0 border-[3.5px] border-sky/70 bg-ink/30 sm:bg-transparent shadow-inner sm:shadow-none">
              <span className="absolute -top-1 sm:-top-0.5 -left-1 sm:-left-0.5 w-10 sm:w-9 h-10 sm:h-9 border-t-[3px] border-l-[3px] border-sky rounded-tl-[22px] sm:rounded-tl-2xl" />
              <span className="absolute -top-1 sm:-top-0.5 -right-1 sm:-right-0.5 w-10 sm:w-9 h-10 sm:h-9 border-t-[3px] border-r-[3px] border-sky rounded-tr-[22px] sm:rounded-tr-2xl" />
              <span className="absolute -bottom-1 sm:-bottom-0.5 -left-1 sm:-left-0.5 w-10 sm:w-9 h-10 sm:h-9 border-b-[3px] border-l-[3px] border-sky rounded-bl-[22px] sm:rounded-bl-2xl" />
              <span className="absolute -bottom-1 sm:-bottom-0.5 -right-1 sm:-right-0.5 w-10 sm:w-9 h-10 sm:h-9 border-b-[3px] border-r-[3px] border-sky rounded-br-[22px] sm:rounded-br-2xl" />
            </div>
          </div>
          {status === 'starting' && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2"><Loader2 className="w-7 h-7 text-white animate-spin" /><p className="text-xs font-bold text-white/85">Membuka kamera...</p></div>}
          {status === 'ready' && !submitting && <div className="absolute inset-x-5 sm:inset-x-3 bottom-5 sm:bottom-3 rounded-full bg-butter px-3 py-2 flex items-center justify-center gap-1.5"><Loader2 className="w-3.5 h-3.5 text-ink animate-spin" /><p className="text-[11px] font-extrabold text-ink text-center">Memindai... absen terkirim otomatis saat QR terbaca</p></div>}
          {submitting && <div className="absolute inset-0 bg-ink/75 flex flex-col items-center justify-center gap-2.5"><Loader2 className="w-8 h-8 text-butter animate-spin" /><p className="text-sm font-extrabold text-white">{busyLabel || 'Mengirim absensi...'}</p><p className="text-[11px] font-semibold text-white/70">Jangan tutup halaman ini</p></div>}
        </main>

        {status === 'error' && <div role="alert" className="bg-surface p-5 flex flex-col gap-3"><p className="text-xs font-semibold leading-relaxed text-status-alpha-text">{errorMessage}</p><button type="button" onClick={start} className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full bg-ink text-white text-xs font-extrabold shadow-(--shadow-btn) cursor-pointer"><Camera className="w-4 h-4" />Coba lagi</button></div>}

        <footer className="bg-surface rounded-t-[34px] sm:rounded-none px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3 border-t border-border/70 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-ink-muted min-w-0"><span className="w-1.5 h-1.5 rounded-full bg-sky shrink-0" aria-hidden="true" /><span className="truncate">{gpsLabel}</span></span>
          <button type="button" onClick={onClose} disabled={submitting} className="hidden sm:inline-flex items-center justify-center h-9 px-5 rounded-full bg-surface border border-border-strong text-ink text-xs font-extrabold leading-none shadow-(--shadow-btn-subtle) hover:bg-surface-subtle hover:border-ink/40 active:translate-y-0.5 transition-all cursor-pointer shrink-0">Batal</button>
        </footer>
      </div>
    </div>
  );
}
