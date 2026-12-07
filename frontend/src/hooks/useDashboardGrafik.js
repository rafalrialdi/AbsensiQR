import React, { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

/**
 * Satu query untuk seluruh data grafik dashboard.
 * Key-nya diawali `['admin','dashboard']` supaya invalidasi realtime
 * (`attendance:new` di AdminLayout) ikut menyegarkan grafik tanpa
 * membuat koneksi WebSocket baru.
 */
export function useDashboardGrafik() {
  const query = useQuery({
    queryKey: ['admin', 'dashboard', 'grafik'],
    queryFn: () => api('/admin/dashboard/grafik'),
  });

  return {
    ...query,
    grafik: query.data?.data || null,
  };
}

/**
 * Animasi masuk hanya sekali per mount. Ref ini bertahan antar render
 * (termasuk saat refetch), jadi refetch tidak memutar ulang animasi.
 */
export function useOnceFlag() {
  const ref = useRef(false);
  return {
    get: () => ref.current,
    set: (v = true) => {
      ref.current = v;
    },
  };
}
