import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';

interface CinemaIntroProps {
  onEnter: () => void;
}

const GOLDEN_DUST = [
  { left: '14%', top: '86%', size: 3, dur: '7.5s', delay: '0s', dx: '22px' },
  { left: '22%', top: '72%', size: 2, dur: '9s', delay: '1.1s', dx: '-18px' },
  { left: '31%', top: '90%', size: 4, dur: '8.2s', delay: '0.4s', dx: '30px' },
  { left: '39%', top: '66%', size: 2, dur: '6.8s', delay: '2.1s', dx: '-14px' },
  { left: '47%', top: '84%', size: 3, dur: '8.6s', delay: '0.9s', dx: '18px' },
  { left: '54%', top: '76%', size: 2, dur: '7.2s', delay: '1.6s', dx: '-24px' },
  { left: '61%', top: '88%', size: 4, dur: '9.4s', delay: '0.2s', dx: '26px' },
  { left: '69%', top: '68%', size: 2, dur: '7.9s', delay: '2.5s', dx: '-20px' },
  { left: '76%', top: '82%', size: 3, dur: '8.1s', delay: '1.3s', dx: '16px' },
  { left: '84%', top: '74%', size: 2, dur: '7.0s', delay: '0.7s', dx: '-28px' },
  { left: '27%', top: '52%', size: 2, dur: '10.2s', delay: '3.0s', dx: '12px' },
  { left: '72%', top: '48%', size: 3, dur: '9.8s', delay: '2.0s', dx: '-15px' },
];

export function CinemaIntro({ onEnter }: CinemaIntroProps) {
  const [exiting, setExiting] = useState(false);

  const handleExit = () => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(() => {
      onEnter();
    }, 520);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        handleExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Movie Magic cinematic introduction"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#040208] px-6 text-center transition-all duration-500 ease-out ${
        exiting ? 'opacity-0 scale-[1.03]' : 'opacity-100 scale-100'
      }`}
    >
      {/* Dramatic Dual Cinema Spotlights */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {/* Top-left royal purple + gold beam */}
        <div
          className="mm-intro-spotlight-l absolute -top-[18%] left-[12%] h-[130vh] w-[36vw] min-w-[260px] max-w-[520px]"
          style={{
            background:
              'conic-gradient(from 168deg at 50% 0%, transparent 0deg, rgba(139,92,246,0.22) 10deg, rgba(212,175,55,0.26) 20deg, transparent 34deg)',
            filter: 'blur(18px)',
          }}
        />
        {/* Top-right warm gold + subtle crimson beam */}
        <div
          className="mm-intro-spotlight-r absolute -top-[18%] right-[12%] h-[130vh] w-[36vw] min-w-[260px] max-w-[520px]"
          style={{
            background:
              'conic-gradient(from 168deg at 50% 0%, transparent 0deg, rgba(212,175,55,0.26) 10deg, rgba(225,29,72,0.16) 22deg, transparent 34deg)',
            filter: 'blur(18px)',
          }}
        />
        {/* Soft center projector floor glow */}
        <div
          className="absolute left-1/2 top-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background:
              'radial-gradient(circle, rgba(124,58,237,0.2) 0%, rgba(212,175,55,0.08) 40%, transparent 72%)',
            filter: 'blur(40px)',
          }}
        />
        {/* Subtle bottom crimson velvet horizon reflection */}
        <div
          className="absolute inset-x-0 bottom-0 h-44"
          style={{
            background:
              'linear-gradient(0deg, rgba(225,29,72,0.12) 0%, rgba(109,40,217,0.06) 45%, transparent 100%)',
          }}
        />

        {/* Floating Golden Dust Particles */}
        {GOLDEN_DUST.map((d, i) => (
          <span
            key={i}
            className="mm-intro-dust absolute rounded-full"
            style={{
              left: d.left,
              top: d.top,
              width: d.size,
              height: d.size,
              backgroundColor: i % 3 === 0 ? '#F3D37A' : '#D4AF37',
              boxShadow: '0 0 8px rgba(212, 175, 55, 0.75)',
              ['--dust-dur' as string]: d.dur,
              ['--dust-delay' as string]: d.delay,
              ['--dust-dx' as string]: d.dx,
            }}
          />
        ))}
      </div>

      {/* Skip Intro Button */}
      <button
        type="button"
        onClick={handleExit}
        className="absolute right-5 top-5 z-20 rounded-md border border-[#D4AF37]/30 bg-[#120C1E]/80 px-3.5 py-2 text-xs font-medium text-[#E9DFC0] transition-colors hover:border-[#D4AF37] hover:text-[#FAF6EC] cursor-pointer"
      >
        Skip Intro
      </button>

      {/* Center Stage Composition */}
      <div className="relative z-10 flex w-full max-w-2xl flex-col items-center">
        {/* Rotating 3D Film Reel */}
        <div
          className="mm-intro-reel-wrap relative mb-7 flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32"
          aria-hidden="true"
        >
          <div
            className="absolute inset-0 rounded-full"
            style={{
              boxShadow:
                '0 0 42px rgba(212, 175, 55, 0.28), inset 0 0 24px rgba(139, 92, 246, 0.25)',
            }}
          />
          <svg
            viewBox="0 0 120 120"
            className="mm-intro-reel-spin h-full w-full drop-shadow-[0_10px_28px_rgba(0,0,0,0.85)]"
          >
            <defs>
              <linearGradient id="mm-reel-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#F6E2A2" />
                <stop offset="50%" stopColor="#D4AF37" />
                <stop offset="100%" stopColor="#8A6414" />
              </linearGradient>
              <radialGradient id="mm-reel-core" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#26163C" />
                <stop offset="80%" stopColor="#0E0818" />
                <stop offset="100%" stopColor="#05030A" />
              </radialGradient>
            </defs>
            {/* Outer Metallic Rim */}
            <circle cx="60" cy="60" r="55" fill="url(#mm-reel-core)" stroke="url(#mm-reel-gold)" strokeWidth="3.5" />
            <circle cx="60" cy="60" r="47" fill="none" stroke="rgba(212,175,55,0.32)" strokeWidth="1" strokeDasharray="3 5" />
            {/* 6 Cinema Reel Spoke Cutouts */}
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <g key={deg} transform={`rotate(${deg} 60 60)`}>
                <circle
                  cx="60"
                  cy="27"
                  r="11.5"
                  fill="#040208"
                  stroke="url(#mm-reel-gold)"
                  strokeWidth="1.6"
                />
                <circle cx="60" cy="27" r="4" fill="rgba(168,85,247,0.22)" />
              </g>
            ))}
            {/* Inner Hub & Crimson Jewel Center */}
            <circle cx="60" cy="60" r="14" fill="#170E26" stroke="url(#mm-reel-gold)" strokeWidth="2.2" />
            <circle cx="60" cy="60" r="5.5" fill="#E11D48" stroke="#F6E2A2" strokeWidth="1.2" />
          </svg>
        </div>

        {/* Animated Movie Magic Logo Reveal with Glowing Metallic Gold SVG Outline */}
        <div className="relative flex w-full max-w-xl flex-col items-center px-6 py-7 sm:px-10 sm:py-8">
          <svg
            viewBox="0 0 560 156"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="mm-gold-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#F6E2A2" />
                <stop offset="45%" stopColor="#D4AF37" />
                <stop offset="75%" stopColor="#A855F7" />
                <stop offset="100%" stopColor="#F6E2A2" />
              </linearGradient>
              <filter id="mm-gold-glow" x="-15%" y="-15%" width="130%" height="130%">
                <feGaussianBlur stdDeviation="3.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <rect
              x="4"
              y="4"
              width="552"
              height="148"
              rx="14"
              fill="rgba(11, 7, 20, 0.45)"
              stroke="url(#mm-gold-stroke)"
              strokeWidth="2"
              filter="url(#mm-gold-glow)"
              className="mm-intro-frame-path"
            />
            <rect
              x="12"
              y="12"
              width="536"
              height="132"
              rx="9"
              fill="none"
              stroke="rgba(212, 175, 55, 0.22)"
              strokeWidth="1"
            />
          </svg>

          <h1
            className="mm-intro-logo font-display text-4xl font-bold tracking-[0.06em] sm:text-6xl"
            style={{
              backgroundImage:
                'linear-gradient(110deg, #FBF4DC 0%, #D4AF37 38%, #F6E2A2 62%, #D4AF37 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter: 'drop-shadow(0 6px 24px rgba(212, 175, 55, 0.26))',
            }}
          >
            Movie Magic
          </h1>

          <p className="mm-intro-tagline mt-4 text-[11px] font-medium uppercase tracking-[0.22em] text-[#DDD3EE] sm:text-xs">
            Your Story. Your Screen. Your Magic.
          </p>
        </div>

        {/* Stylish ENTER THE CINEMA Button */}
        <div className="mm-intro-cta mt-9 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={handleExit}
            className="group relative inline-flex items-center gap-2.5 overflow-hidden rounded-lg border border-[#F6E2A2]/70 bg-gradient-to-r from-[#C89D28] via-[#E5C158] to-[#C89D28] px-8 py-3.5 text-xs font-bold tracking-[0.14em] text-[#140C04] shadow-[0_14px_40px_-10px_rgba(212,175,55,0.65)] transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_46px_-8px_rgba(212,175,55,0.82)] sm:text-sm cursor-pointer"
          >
            <span>ENTER THE CINEMA</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
          </button>
          <span className="h-[1px] w-24 bg-gradient-to-r from-transparent via-[#E11D48]/70 to-transparent" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
