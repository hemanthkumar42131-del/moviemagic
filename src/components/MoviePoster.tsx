import { useState } from 'react';
import type { Movie } from '../types.ts';

interface MoviePosterProps {
  movie: Movie;
  className?: string;
  showTitleOverlay?: boolean;
}

function MotifArtwork({ motif, accent }: { motif: Movie['posterTheme']['motif']; accent: string }) {
  switch (motif) {
    case 'eclipse':
      return (
        <svg viewBox="0 0 300 400" className="h-full w-full" aria-hidden="true">
          <defs>
            <radialGradient id="mm-ec" cx="50%" cy="38%" r="45%">
              <stop offset="0%" stopColor={accent} stopOpacity="0.65" />
              <stop offset="55%" stopColor={accent} stopOpacity="0.1" />
              <stop offset="100%" stopColor="#09090D" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="300" height="400" fill="url(#mm-ec)" />
          <circle cx="150" cy="152" r="76" fill="none" stroke={accent} strokeOpacity="0.45" strokeWidth="1.2" />
          <circle cx="150" cy="152" r="56" fill="#0B0A10" stroke={accent} strokeOpacity="0.9" strokeWidth="1.5" />
          <ellipse cx="150" cy="152" rx="118" ry="20" transform="rotate(-14 150 152)" fill="none" stroke={accent} strokeOpacity="0.4" strokeWidth="1.2" />
          <line x1="28" y1="304" x2="272" y2="304" stroke={accent} strokeOpacity="0.18" />
        </svg>
      );
    case 'compass':
      return (
        <svg viewBox="0 0 300 400" className="h-full w-full" aria-hidden="true">
          <circle cx="150" cy="160" r="88" fill="none" stroke={accent} strokeOpacity="0.28" strokeWidth="1" />
          <circle cx="150" cy="160" r="64" fill="none" stroke={accent} strokeOpacity="0.45" strokeWidth="1" strokeDasharray="3 5" />
          <path d="M150 56 L160 148 L244 160 L160 172 L150 264 L140 172 L56 160 L140 148 Z" fill={accent} fillOpacity="0.22" stroke={accent} strokeOpacity="0.65" strokeWidth="1" />
          <circle cx="150" cy="160" r="6" fill={accent} />
        </svg>
      );
    case 'velocity':
      return (
        <svg viewBox="0 0 300 400" className="h-full w-full" aria-hidden="true">
          {Array.from({ length: 12 }).map((_, i) => (
            <line
              key={i}
              x1={-20 + i * 24}
              y1="300"
              x2={90 + i * 22}
              y2="55"
              stroke={accent}
              strokeOpacity={0.08 + (i % 4) * 0.11}
              strokeWidth={i % 3 === 0 ? 2 : 1}
            />
          ))}
          <path d="M0 280 Q150 210 300 250 L300 400 L0 400 Z" fill="#09090D" fillOpacity="0.55" />
          <path d="M0 280 Q150 210 300 250" fill="none" stroke={accent} strokeOpacity="0.7" strokeWidth="1.5" />
        </svg>
      );
    case 'waves':
      return (
        <svg viewBox="0 0 300 400" className="h-full w-full" aria-hidden="true">
          {Array.from({ length: 9 }).map((_, i) => (
            <path
              key={i}
              d={`M -10 ${110 + i * 24} Q 75 ${80 + i * 24} 150 ${110 + i * 24} T 310 ${110 + i * 24}`}
              fill="none"
              stroke={accent}
              strokeOpacity={0.12 + i * 0.055}
              strokeWidth={1.25}
            />
          ))}
          <circle cx="150" cy="106" r="24" fill={accent} fillOpacity="0.22" stroke={accent} strokeOpacity="0.6" />
        </svg>
      );
    case 'noir':
      return (
        <svg viewBox="0 0 300 400" className="h-full w-full" aria-hidden="true">
          <polygon points="150,20 265,360 35,360" fill={accent} fillOpacity="0.1" />
          <line x1="150" y1="20" x2="150" y2="360" stroke={accent} strokeOpacity="0.28" strokeDasharray="4 6" />
          <rect x="60" y="210" width="38" height="120" fill="#09090D" fillOpacity="0.65" />
          <rect x="112" y="160" width="48" height="170" fill="#09090D" fillOpacity="0.65" />
          <rect x="176" y="190" width="54" height="140" fill="#09090D" fillOpacity="0.65" />
        </svg>
      );
    case 'ember':
      return (
        <svg viewBox="0 0 300 400" className="h-full w-full" aria-hidden="true">
          <defs>
            <radialGradient id="mm-em-glow" cx="50%" cy="46%" r="52%">
              <stop offset="0%" stopColor={accent} stopOpacity="0.65" />
              <stop offset="48%" stopColor="#991B1B" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#09090D" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="mm-em-mist" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#09090D" stopOpacity="0" />
              <stop offset="70%" stopColor="#14080C" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#09090D" stopOpacity="0.92" />
            </linearGradient>
          </defs>
          <rect width="300" height="400" fill="url(#mm-em-glow)" />
          {/* Stylized red-sandalwood canopy trunks */}
          <path d="M22 0 L42 0 L52 400 L14 400 Z" fill="#0B0609" fillOpacity="0.88" />
          <path d="M74 0 L86 0 L92 400 L68 400 Z" fill="#13070B" fillOpacity="0.72" />
          <path d="M214 0 L228 0 L222 400 L206 400 Z" fill="#13070B" fillOpacity="0.74" />
          <path d="M254 0 L282 0 L292 400 L246 400 Z" fill="#0B0609" fillOpacity="0.9" />
          {/* Dramatic crimson eclipse disc */}
          <circle cx="150" cy="148" r="54" fill="none" stroke={accent} strokeOpacity="0.5" strokeWidth="1.2" />
          <circle cx="150" cy="148" r="42" fill="#DC2626" fillOpacity="0.22" stroke="#F59E0B" strokeOpacity="0.7" strokeWidth="1.1" />
          {/* Drifting molten embers */}
          <circle cx="118" cy="212" r="2.2" fill={accent} fillOpacity="0.9" />
          <circle cx="176" cy="196" r="1.8" fill="#FDE68A" fillOpacity="0.85" />
          <circle cx="142" cy="112" r="1.6" fill={accent} fillOpacity="0.75" />
          <circle cx="192" cy="126" r="2" fill="#F97316" fillOpacity="0.8" />
          <circle cx="104" cy="158" r="1.5" fill="#FDE68A" fillOpacity="0.7" />
          <circle cx="156" cy="242" r="2.4" fill="#FB923C" fillOpacity="0.85" />
          <circle cx="132" cy="264" r="1.4" fill={accent} fillOpacity="0.65" />
          <circle cx="188" cy="252" r="1.7" fill="#FDE68A" fillOpacity="0.72" />
          <circle cx="164" cy="90" r="1.4" fill="#F97316" fillOpacity="0.6" />
          <rect width="300" height="400" fill="url(#mm-em-mist)" />
        </svg>
      );
    case 'lantern':
    default:
      return (
        <svg viewBox="0 0 300 400" className="h-full w-full" aria-hidden="true">
          <defs>
            <radialGradient id="mm-lan" cx="50%" cy="42%" r="42%">
              <stop offset="0%" stopColor={accent} stopOpacity="0.7" />
              <stop offset="50%" stopColor={accent} stopOpacity="0.12" />
              <stop offset="100%" stopColor="#09090D" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="300" height="400" fill="url(#mm-lan)" />
          <rect x="122" y="132" width="56" height="82" rx="8" fill="none" stroke={accent} strokeOpacity="0.75" strokeWidth="1.5" />
          <line x1="150" y1="0" x2="150" y2="132" stroke={accent} strokeOpacity="0.35" strokeWidth="1" />
          <path d="M90 278 Q150 258 210 278" fill="none" stroke={accent} strokeOpacity="0.3" strokeWidth="1.2" />
          <path d="M110 296 Q150 282 190 296" fill="none" stroke={accent} strokeOpacity="0.22" strokeWidth="1" />
        </svg>
      );
  }
}

export function MoviePoster({ movie, className = '', showTitleOverlay = false }: MoviePosterProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(movie.posterUrl) && !imgFailed;

  return (
    <div
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-[var(--mm-surface)] ${className}`}
      style={{
        background: `linear-gradient(165deg, ${movie.posterTheme.from} 0%, ${movie.posterTheme.via} 55%, ${movie.posterTheme.to} 100%)`,
      }}
    >
      {showImage ? (
        <img
          src={movie.posterUrl}
          alt={`${movie.title} movie poster`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
        />
      ) : (
        <div className="relative h-full w-full">
          <MotifArtwork motif={movie.posterTheme.motif} accent={movie.posterTheme.accent} />
          <div className="absolute inset-x-5 bottom-6 flex flex-col gap-1.5">
            <span className="text-[11px] font-medium tracking-[0.14em] text-[#F3D37A]">
              {movie.language} · {movie.certificate}
            </span>
            <h3 className="font-display text-2xl font-semibold leading-tight text-[#FAF6EC]">
              {movie.title}
            </h3>
            <p className="text-xs leading-relaxed text-[#D7CEE4]/85 line-clamp-2">
              {movie.tagline}
            </p>
          </div>
          <div className="pointer-events-none absolute inset-3 rounded border border-white/15" />
        </div>
      )}

      {showTitleOverlay && showImage && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#09090D]/95 via-[#09090D]/55 to-transparent p-4 pt-16">
          <p className="font-display text-lg font-semibold leading-snug text-[#FAF6EC]">
            {movie.title}
          </p>
          <p className="mt-0.5 text-xs text-[#D7CEE4]">
            {movie.language} · {movie.genres.slice(0, 2).join(', ')}
          </p>
        </div>
      )}
    </div>
  );
}
