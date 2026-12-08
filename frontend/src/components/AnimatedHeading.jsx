import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export const AnimatedHeading = React.memo(function AnimatedHeading({
  text,
  as: Tag = 'h1',
  className = '',
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chars = el.querySelectorAll('.gsap-char');
    if (chars.length === 0) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        chars,
        { y: 16, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.4,
          stagger: 0.025,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 95%',
            once: true,
          },
        }
      );
    }, containerRef);

    return () => ctx.revert();
  }, [text]);

  const wordList = String(text || '').split(' ');

  return (
    <Tag ref={containerRef} className={className} aria-label={text}>
      {wordList.map((word, wIdx) => (
        <React.Fragment key={wIdx}>
          <span className="inline-block whitespace-nowrap">
            {Array.from(word).map((char, cIdx) => (
              <span key={cIdx} className="gsap-char inline-block" aria-hidden="true">
                {char}
              </span>
            ))}
          </span>
          {wIdx < wordList.length - 1 ? ' ' : null}
        </React.Fragment>
      ))}
    </Tag>
  );
});
