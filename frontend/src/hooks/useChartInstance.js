import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveChart } from '../components/dashboard/chartTheme';

/**
 * Menyimpan instance Chart.js sekaligus memberi sinyal "siap" ke React.
 *
 * Kenapa perlu: `react-chartjs-2` membuat instance Chart di dalam `useEffect`
 * (setelah layout effect), jadi pada render pertama instance belum ada.
 * Tanpa sinyal ini, animasi GSAP tidak pernah jalan karena effect pertama
 * hanya melihat `null`.
 */
export function useChartInstance() {
  const chartRef = useRef(null);
  const lastChartRef = useRef(null);
  const mountedRef = useRef(true);
  const [ready, setReady] = useState(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const setChartRef = useCallback((instance) => {
    const chart = resolveChart(instance);
    chartRef.current = instance;

    if (chart) {
      if (chart !== lastChartRef.current) {
        lastChartRef.current = chart;
        // Jangan setState saat unmount (react-chartjs-2 memanggil ref(null)
        // dari cleanup-nya sendiri).
        if (mountedRef.current) setReady((n) => n + 1);
      }
      return;
    }
    lastChartRef.current = null;
  }, []);

  const getChart = useCallback(() => resolveChart(chartRef.current), []);

  return { chartRef, setChartRef, getChart, ready };
}
