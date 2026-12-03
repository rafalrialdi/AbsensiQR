import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';

/**
 * Animates data rows inside a container using GSAP:
 * - direction: 'left' (x: -60), 'right' (x: 60), or 'top' (y: -60)
 * - When `resetKey` changes (e.g. pagination/filter/tab), clears tracked IDs and re-animates all rows.
 * - When data updates in-place (realtime), animates ONLY newly added rows.
 * - `ease` bisa diatur per halaman; default tetap `power3.out` agar perilaku lama tidak berubah.
 */
export function useRowAnimation(
  containerRef,
  {
    selector = '[data-anim-id]',
    attr = 'data-anim-id',
    direction = 'top',
    deps = [],
    resetKey = '',
    enabled = true,
    duration = 0.6,
    stagger = 0.1,
    ease = 'power3.out',
  } = {}
) {
  const animatedIdsRef = useRef(new Set());
  const prevResetKeyRef = useRef(resetKey);

  useLayoutEffect(() => {
    if (!enabled || !containerRef.current) return;

    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      animatedIdsRef.current.clear();
      gsap.killTweensOf(containerRef.current.querySelectorAll(selector));
    }

    const els = Array.from(containerRef.current.querySelectorAll(selector));
    const newEls = els.filter((el) => {
      const id = el.getAttribute(attr);
      return id && !animatedIdsRef.current.has(id);
    });

    if (newEls.length === 0) return;

    newEls.forEach((el) => animatedIdsRef.current.add(el.getAttribute(attr)));

    const fromVars =
      direction === 'left'
        ? { x: -60, opacity: 0 }
        : direction === 'right'
        ? { x: 60, opacity: 0 }
        : { y: -60, opacity: 0 };

    const toVars =
      direction === 'left' || direction === 'right'
        ? { x: 0, opacity: 1 }
        : { y: 0, opacity: 1 };

    gsap.fromTo(newEls, fromVars, {
      ...toVars,
      duration,
      stagger,
      ease,
      clearProps: 'transform,opacity',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, resetKey, ...deps]);
}
