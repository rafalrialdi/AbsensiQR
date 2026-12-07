import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Pengambilan GPS untuk absensi.
 * - `watch`: ambil posisi terbaik (accuracy terkecil) selama jendela waktu tertentu.
 * - Akurasi buruk bukan alasan berhenti: nilai terbaik tetap dikirim agar server
 *   yang memutuskan (sesuai validasi gps_accuracy_max_m).
 *
 * status: 'idle' | 'locating' | 'ready' | 'denied' | 'unavailable' | 'error'
 */
export function useGeolocation({ timeout = 15000, desiredAccuracy = 30 } = {}) {
  const watchIdRef = useRef(null);
  const timerRef = useRef(null);
  const bestRef = useRef(null);
  const [status, setStatus] = useState('idle');
  const [position, setPosition] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  // Pembaca posisi terbaru untuk pemanggil async (mis. setelah QR terbaca).
  const positionRef = useRef(null);
  const waitersRef = useRef([]);

  const publish = useCallback((next) => {
    positionRef.current = next;
    setPosition(next);
    const waiters = waitersRef.current;
    waitersRef.current = [];
    waiters.forEach((resolve) => resolve(next));
  }, []);

  // Lepas semua penunggu tanpa posisi (GPS ditolak / gagal / waktu habis).
  const releaseWaiters = useCallback(() => {
    const waiters = waitersRef.current;
    waitersRef.current = [];
    waiters.forEach((resolve) => resolve(positionRef.current));
  }, []);

  const clear = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined') {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clear, [clear]);

  const start = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatus('unavailable');
      setErrorMessage('Perangkat ini tidak mendukung GPS. Hubungi admin untuk absen manual.');
      return;
    }

    clear();
    bestRef.current = null;
    positionRef.current = null;
    setPosition(null);
    setStatus('locating');
    setErrorMessage('');

    const finish = () => {
      clear();
      const best = bestRef.current;
      if (best) {
        publish(best);
        setStatus('ready');
      } else {
        setStatus('error');
        setErrorMessage('Lokasi belum terbaca. Pastikan GPS aktif lalu coba lagi.');
      }
      releaseWaiters();
    };

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const next = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        if (!bestRef.current || next.accuracy < bestRef.current.accuracy) {
          bestRef.current = next;
          publish(next);
        }
        // Sudah cukup akurat: tidak perlu menunggu jendela waktu habis.
        if (next.accuracy <= desiredAccuracy) finish();
      },
      (error) => {
        clear();
        if (bestRef.current) {
          publish(bestRef.current);
          setStatus('ready');
          releaseWaiters();
          return;
        }
        releaseWaiters();
        if (error?.code === 1) {
          setStatus('denied');
          setErrorMessage(
            'Izin lokasi ditolak. Aktifkan izin lokasi untuk situs ini di pengaturan browser, lalu coba lagi.'
          );
        } else if (error?.code === 2) {
          setStatus('error');
          setErrorMessage('Sinyal GPS lemah. Pindah ke area terbuka lalu coba lagi.');
        } else {
          setStatus('error');
          setErrorMessage('Lokasi tidak terbaca (waktu habis). Coba lagi di area terbuka.');
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout }
    );

    timerRef.current = setTimeout(finish, timeout);
  }, [clear, desiredAccuracy, timeout, publish, releaseWaiters]);

  /**
   * Tunggu posisi GPS tersedia (maks `ms`). Dipakai setelah QR terbaca:
   * QR bisa terdeteksi dalam milidetik, sedangkan GPS butuh beberapa detik.
   * Mengembalikan posisi atau null bila belum ada.
   */
  const waitForPosition = useCallback(
    (ms = 10000) => {
      if (positionRef.current) return Promise.resolve(positionRef.current);
      return new Promise((resolve) => {
        let settled = false;
        const finish = (value) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          waitersRef.current = waitersRef.current.filter((fn) => fn !== onPosition);
          resolve(value);
        };
        const onPosition = (next) => finish(next);
        const timer = setTimeout(() => finish(positionRef.current), ms);
        waitersRef.current.push(onPosition);
      });
    },
    []
  );

  return { status, position, errorMessage, start, stop: clear, waitForPosition };
}