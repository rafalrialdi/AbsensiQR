import { useSuspenseQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

/**
 * GET /api/attendance/day?tanggal=YYYY-MM-DD
 * Satu query per tanggal. `condition` dari server menentukan tampilan:
 * 'form' | 'card' | 'alpha' | 'libur' | 'future' | 'before_start'
 */
export function useAttendanceDay(tanggal) {
  return useSuspenseQuery({
    queryKey: ['attendance', 'day', tanggal],
    queryFn: () => api(`/attendance/day?tanggal=${encodeURIComponent(tanggal)}`),
  });
}

/**
 * GET /api/attendance/month?bulan=YYYY-MM
 * Satu request per bulan (dilarang per tanggal). Dipakai penanda kalender.
 */
export function useAttendanceMonth(bulan) {
  return useSuspenseQuery({
    queryKey: ['attendance', 'month', bulan],
    queryFn: () => api(`/attendance/month?bulan=${encodeURIComponent(bulan)}`),
  });
}

/**
 * GET /api/attendance/shifts — shift aktif untuk dropdown form absen.
 */
export function useActiveShifts() {
  return useSuspenseQuery({
    queryKey: ['attendance', 'shifts'],
    queryFn: () => api('/attendance/shifts'),
  });
}

/**
 * GET /api/auth/me — profil lengkap (read-only di halaman Setting).
 */
export function useMe() {
  return useSuspenseQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => api('/auth/me'),
  });
}