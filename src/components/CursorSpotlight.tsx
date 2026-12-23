import { useEffect, useRef } from 'react';

export function CursorSpotlight() {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (coarse || reduced) return;

    let raf = 0;
    let targetX = -999;
    let targetY = -999;
    let currX = -999;
    let currY = -999;
    let active = false;

    const render = () => {
      currX += (targetX - currX) * 0.16;
      currY += (targetY - currY) * 0.16;
      el.style.setProperty('--spot-x', `${currX}px`);
      el.style.setProperty('--spot-y', `${currY}px`);
      if (active && (Math.abs(targetX - currX) > 0.5 || Math.abs(targetY - currY) > 0.5)) {
        raf = requestAnimationFrame(render);
      } else {
        raf = 0;
      }
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (!active) {
        currX = e.clientX;
        currY = e.clientY;
        active = true;
      }
      targetX = e.clientX;
      targetY = e.clientY;
      if (!raf) raf = requestAnimationFrame(render);
    };

    const onLeave = () => {
      active = false;
      el.style.setProperty('--spot-x', `-999px`);
      el.style.setProperty('--spot-y', `-999px`);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return <div ref={ref} className="mm-cursor-spotlight" aria-hidden="true" />;
}
