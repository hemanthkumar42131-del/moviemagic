import { useRef, type HTMLAttributes, type ReactNode } from 'react';

interface Tilt3DCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  maxTilt?: number;
  glare?: boolean;
  liftPx?: number;
}

export function Tilt3DCard({
  children,
  maxTilt = 8,
  glare = true,
  liftPx = 6,
  className = '',
  style,
  onMouseMove,
  onMouseLeave,
  ...rest
}: Tilt3DCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseMove?.(e);
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotY = (px - 0.5) * maxTilt * 2;
    const rotX = (0.5 - py) * maxTilt * 2;
    const gx = Math.round(px * 100);
    const gy = Math.round(py * 100);

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const angle = Math.round((Math.atan2(py - 0.5, px - 0.5) * 180) / Math.PI + 90);
      el.style.setProperty('--tilt-rx', `${rotX.toFixed(2)}deg`);
      el.style.setProperty('--tilt-ry', `${rotY.toFixed(2)}deg`);
      el.style.setProperty('--tilt-z', `${liftPx}px`);
      el.style.setProperty('--glare-x', `${gx}%`);
      el.style.setProperty('--glare-y', `${gy}%`);
      el.style.setProperty('--glare-angle', `${angle}deg`);
      el.style.setProperty('--glare-opacity', '1');
    });
  };

  const handleLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseLeave?.(e);
    const el = cardRef.current;
    if (!el) return;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
    el.style.setProperty('--tilt-z', '0px');
    el.style.setProperty('--glare-opacity', '0');
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`mm-tilt3d ${className}`}
      style={style}
      {...rest}
    >
      <div className="mm-tilt3d-inner">
        {children}
        {glare && (
          <>
            <span className="mm-tilt3d-glare" aria-hidden="true" />
            <span className="mm-tilt3d-prism" aria-hidden="true" />
          </>
        )}
      </div>
    </div>
  );
}
