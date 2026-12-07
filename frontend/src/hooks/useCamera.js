import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Kamera di dalam halaman (getUserMedia) khusus foto absen.
 * Tidak ada pilihan galeri / <input capture> sesuai PRD 6.2.
 *
 * status: 'idle' | 'starting' | 'ready' | 'denied' | 'unavailable' | 'error'
 */
export function useCamera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const requestIdRef = useRef(0);
  const [status, setStatus] = useState('idle');
  const [errorMessage, setErrorMessage] = useState('');

  /**
   * Hentikan stream dan kembalikan UI ke keadaan awal. Sebelumnya stop hanya
   * mematikan track tetapi `status` tetap "ready". Saat foto dihapus, UI lalu
   * tetap merender video yang sudah tidak mempunyai stream dan pengguna macet
   * pada pratinjau kosong.
   */
  const stop = useCallback(({ resetStatus = true } = {}) => {
    requestIdRef.current += 1;
    const stream = streamRef.current;
    streamRef.current = null;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (resetStatus) {
      setStatus('idle');
      setErrorMessage('');
    }
  }, []);

  const start = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setStatus('unavailable');
      setErrorMessage(
        'Browser ini tidak mendukung kamera di halaman. Buka halaman ini di Chrome atau Safari terbaru.'
      );
      return false;
    }

    let requestId = null;
    try {
      // Batalkan request/stream sebelumnya. Token ini juga menghindari stream
      // "terlambat" menempel lagi setelah pengguna menekan Batal.
      stop({ resetStatus: false });
      requestId = requestIdRef.current;
      setStatus('starting');
      setErrorMessage('');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });

      if (requestId !== requestIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        // iOS Safari butuh play() eksplisit setelah srcObject di-set.
        await videoRef.current.play().catch(() => {});
      }
      setStatus('ready');
      return true;
    } catch (error) {
      // Request lama yang baru gagal setelah tombol Batal ditekan tidak boleh
      // mengubah kembali state UI yang sudah di-reset.
      if (requestId !== null && requestId !== requestIdRef.current) return false;
      const name = error?.name || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setStatus('denied');
        setErrorMessage(
          'Izin kamera ditolak. Tanpa izin kamera Anda tidak bisa absen sendiri. Ikuti cara mengaktifkan izin kamera di bawah, lalu tekan "Coba lagi".'
        );
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        setStatus('unavailable');
        setErrorMessage(
          'Kamera tidak ditemukan di perangkat ini. Hubungi admin agar absen Anda dicatat manual.'
        );
      } else if (name === 'NotReadableError' || name === 'AbortError') {
        setStatus('error');
        setErrorMessage(
          'Kamera sedang dipakai aplikasi lain atau tidak dapat dibuka. Tutup aplikasi lain, lalu tekan "Coba lagi".'
        );
      } else {
        setStatus('error');
        setErrorMessage(
          error?.message || 'Kamera gagal dibuka. Tekan "Coba lagi" atau hubungi admin.'
        );
      }
      return false;
    }
  }, [stop]);

  // Pastikan srcObject tetap terpasang bila elemen <video> baru di-mount saat ready.
  useEffect(() => {
    if (
      status === 'ready' &&
      videoRef.current &&
      streamRef.current &&
      videoRef.current.srcObject !== streamRef.current
    ) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [status]);

  // Lepas kamera saat komponen dilepas / halaman ditinggalkan.
  useEffect(() => () => stop({ resetStatus: false }), [stop]);

  return { videoRef, status, errorMessage, start, stop };
}
