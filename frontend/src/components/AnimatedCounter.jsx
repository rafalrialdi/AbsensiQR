import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

export const AnimatedCounter = React.memo(function AnimatedCounter({
  value = 0,
  duration = 0.9,
  className = '',
}) {
  const spanRef = useRef(null);
  const counterRef = useRef({ val: 0 });
  const target = Number(value) || 0;

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    counterRef.current.val = 0;
    const tween = gsap.to(counterRef.current, {
      val: target,
      duration,
      ease: 'power2.out',
      onUpdate: () => {
        if (spanRef.current) {
          spanRef.current.textContent = String(Math.round(counterRef.current.val));
        }
      },
    });

    return () => tween.kill();
  }, [target, duration]);

  return (
    <span ref={spanRef} className={className}>
      0
    </span>
  );
});
