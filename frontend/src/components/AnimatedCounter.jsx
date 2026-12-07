import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

/**
 * AnimatedCounter: animasi angka menghitung dari 0 -> target menggunakan GSAP.
 */
export const AnimatedCounter = React.memo(function AnimatedCounter({
  value = 0,
  duration = 1.0,
  decimals = 0,
  className = '',
}) {
  const numRef = useRef(null);
  const counterRef = useRef({ val: 0 });
  const target = Number(value) || 0;

  useEffect(() => {
    const numEl = numRef.current;
    if (!numEl) return;

    counterRef.current.val = 0;
    const factor = 10 ** decimals;

    const tween = gsap.to(counterRef.current, {
      val: target,
      duration,
      ease: 'power2.out',
      onUpdate: () => {
        if (!numRef.current) return;
        const rounded = Math.round(counterRef.current.val * factor) / factor;
        numRef.current.textContent = rounded.toFixed(decimals);
      },
    });

    return () => tween.kill();
  }, [target, duration, decimals]);

  const displayVal = (0).toFixed(decimals);

  return (
    <span ref={numRef} className={`tabular-nums ${className}`} aria-live="polite">
      {displayVal}
    </span>
  );
});
