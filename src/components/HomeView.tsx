import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Heart, MapPin, PlayCircle, Search, SlidersHorizontal, TicketPercent, X } from 'lucide-react';
import { HERO_BANNER_URL } from '../data/seed.ts';
import { apiRequest, formatDateShort, formatDuration } from '../lib/api.ts';
import type {
  AIRecommendation,
  AISearchResult,
  Coupon,
  Movie,
  MovieLanguage,
  Theatre,
  UserPublic,
} from '../types.ts';
import { MoviePoster } from './MoviePoster.tsx';
import { Tilt3DCard } from './Tilt3DCard.tsx';
import { LiveBookMyShowSection } from './LiveBookMyShowSection.tsx';
import { ScrollReveal } from './ScrollReveal.tsx';

interface HomeViewProps {
  movies: Movie[];
  theatres: Theatre[];
  coupons?: Coupon[];
  user: UserPublic | null;
  token: string | null;
  recommendations: AIRecommendation[];
  recsLoading: boolean;
  recsError: string | null;
  onRefreshRecs: () => void;
  onSelectMovie: (movie: Movie) => void;
  onToggleFavourite: (movieId: string) => void;
  onOpenTheatres: (city?: string) => void;
  onOpenOffers?: () => void;
  onRequireAuth: (msg: string) => void;
}

const LANGUAGES: ('All' | MovieLanguage)[] = [
  'All',
  'Telugu',
  'Hindi',
  'Tamil',
  'Malayalam',
  'English',
];

const QUICK_AI_PROMPTS = [
  'High-rated Telugu or Tamil sci-fi and historical epics',
  'Atmospheric Hindi or Malayalam thrillers after 4.5 stars',
  'New December 2026 English dramas in Dolby Atmos',
];

const HERO_DUST = [
  { left: '18%', top: '72%', size: 3, dur: '11s', delay: '0s' },
  { left: '42%', top: '80%', size: 2, dur: '13s', delay: '1.2s' },
  { left: '66%', top: '68%', size: 3, dur: '10s', delay: '0.6s' },
  { left: '82%', top: '76%', size: 2, dur: '12s', delay: '2s' },
];

export function HomeView({
  movies,
  theatres,
  coupons = [],
  user,
  recommendations,
  recsLoading,
  recsError,
  onRefreshRecs,
  onSelectMovie,
  onToggleFavourite,
  onOpenTheatres,
  onOpenOffers,
  onRequireAuth,
}: HomeViewProps) {
  const [languageFilter, setLanguageFilter] = useState<'All' | MovieLanguage>('All');
  const [genreFilter, setGenreFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'trending' | 'rating' | 'release'>('trending');
  const [searchText, setSearchText] = useState('');
  const [aiSearching, setAiSearching] = useState(false);
  const [aiSearchResult, setAiSearchResult] = useState<AISearchResult | null>(null);
  const [aiSearchError, setAiSearchError] = useState<string | null>(null);
  const heroBgRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = heroBgRef.current;
      if (!el) return;
      const y = Math.min(window.scrollY, 640);
      el.style.transform = `translate3d(0, ${(y * 0.2).toFixed(1)}px, 0)`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const heroMovie =
    movies.find((m) => m.id === 'mov-kalki') ||
    movies.find((m) => m.id === 'mov-deccan') ||
    movies[0];
  const activeCoupons = coupons.filter((c) => c.active).slice(0, 3);
  const allGenres = ['All', ...Array.from(new Set(movies.flatMap((m) => m.genres))).sort()];

  const runSmartSearch = async (rawQuery: string) => {
    const query = rawQuery.trim();
    if (!query) {
      setAiSearchResult(null);
      setAiSearchError(null);
      return;
    }
    setAiSearching(true);
    setAiSearchError(null);
    try {
      const res = await apiRequest<AISearchResult>('/api/ai/search', {
        method: 'POST',
        body: { query },
      });
      setAiSearchResult(res);
    } catch (err) {
      setAiSearchError(err instanceof Error ? err.message : 'Smart search failed.');
    } finally {
      setAiSearching(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    runSmartSearch(searchText);
  };

  const clearSearch = () => {
    setSearchText('');
    setAiSearchResult(null);
    setAiSearchError(null);
  };

  const filteredMovies = (() => {
    let base = [...movies];
    if (aiSearchResult) {
      const rank = new Map<string, number>();
      aiSearchResult.matchedMovieIds.forEach((id, i) => {
        if (!rank.has(id)) rank.set(id, i);
      });
      base = base
        .filter((m) => rank.has(m.id))
        .sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99));
      return base;
    }
    if (languageFilter !== 'All') {
      base = base.filter((m) => m.language === languageFilter);
    }
    if (genreFilter !== 'All') {
      base = base.filter((m) => m.genres.includes(genreFilter));
    }
    if (sortBy === 'rating') base.sort((a, b) => b.rating - a.rating);
    else if (sortBy === 'release') base.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate));
    else base.sort((a, b) => b.trendingScore - a.trendingScore);
    const seen = new Set<string>();
    return base.filter((m) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
  })();

  const recommendedCards = (() => {
    const seen = new Set<string>();
    const out: (AIRecommendation & { movie: Movie })[] = [];
    for (const rec of recommendations) {
      if (seen.has(rec.movieId)) continue;
      const movie = movies.find((m) => m.id === rec.movieId);
      if (movie) {
        seen.add(rec.movieId);
        out.push({ ...rec, movie });
      }
    }
    return out;
  })();

  return (
    <div className="pb-20">
      {/* Animated Parallax Hero Banner */}
      <section
        className="relative overflow-hidden border-b"
        style={{ borderColor: 'var(--mm-border)' }}
      >
        <div
          ref={heroBgRef}
          className="absolute inset-0 overflow-hidden will-change-transform"
        >
          <img
            src={HERO_BANNER_URL}
            alt="Luxury cinema auditorium bathed in projector light"
            referrerPolicy="no-referrer"
            className="animate-mm-ken-burns h-full w-full object-cover object-center opacity-50"
          />
          <div
            className="absolute inset-0 transition-colors duration-700"
            style={{
              background:
                'linear-gradient(95deg, rgba(6,4,11,0.92) 8%, rgba(12,7,22,0.74) 55%, rgba(10,6,18,0.34) 100%)',
            }}
          />
          <div
            className="absolute inset-0 transition-colors duration-700"
            style={{
              background:
                'linear-gradient(0deg, rgba(7,5,11,0.95) 0%, transparent 48%, rgba(4,2,8,0.45) 100%)',
            }}
          />
          {HERO_DUST.map((d, i) => (
            <span
              key={i}
              aria-hidden="true"
              className="animate-mm-mote absolute rounded-full"
              style={{
                left: d.left,
                top: d.top,
                width: d.size,
                height: d.size,
                backgroundColor: '#F3D37A',
                opacity: 0.45,
                ['--mote-dur' as string]: d.dur,
                ['--mote-delay' as string]: d.delay,
              }}
            />
          ))}
        </div>

        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="max-w-2xl animate-mm-fade-up">
            <p className="text-xs font-medium tracking-[0.18em] text-[#F3D37A]">
              Your Story · Your Screen · Your Magic
            </p>
            <h1 className="mt-3 font-display text-4xl font-semibold leading-[1.1] tracking-tight text-[#FAF6EC] sm:text-5xl lg:text-6xl">
              Cinema curated for the big screen
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#CFC5DE]">
              Find nearby theatres on an interactive map, get personalised film picks, preview seats in 3D, pre-order snacks, and carry one verified QR ticket.
            </p>

            {/* AI Natural Language Smart Search */}
            <form onSubmit={handleSearchSubmit} className="mt-7 flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B9AEC9]" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Try: “Pushpa 2, Kalki, or Guntur Kaaram” or “Telugu IMAX”"
                  className="w-full rounded-md border border-[#D4AF37]/25 bg-[#120C1E]/85 py-3 pl-10 pr-10 text-sm text-[#FAF6EC] placeholder:text-[#9689AD] backdrop-blur-md focus:border-[#D4AF37] focus:outline-none transition-colors"
                />
                {searchText && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={clearSearch}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B9AEC9] hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={aiSearching}
                className="mm-btn-primary rounded-md px-5 py-3 text-sm font-semibold disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {aiSearching ? 'Searching…' : 'Smart Search'}
              </button>
            </form>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#C7BBD8]">
              {QUICK_AI_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setSearchText(sample);
                    runSmartSearch(sample);
                  }}
                  className="text-left underline decoration-white/25 underline-offset-4 transition-colors hover:text-[#F3D37A] cursor-pointer"
                >
                  {sample}
                </button>
              ))}
            </div>

            {heroMovie && (
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onSelectMovie(heroMovie)}
                  className="mm-btn-primary rounded-md px-5 py-2.5 text-sm font-semibold cursor-pointer"
                >
                  Book {heroMovie.title}
                </button>
                <a
                  href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${heroMovie.title} ${heroMovie.language} official trailer`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-md border border-[#F3D37A]/45 bg-[#120C1E]/75 px-4 py-2.5 text-sm font-medium text-[#FAF6EC] transition-colors hover:border-[#F3D37A]"
                >
                  <PlayCircle className="h-4 w-4 text-[#F3D37A]" />
                  Watch Trailer
                </a>
                <button
                  type="button"
                  onClick={() => onOpenTheatres()}
                  className="text-sm font-medium text-[#D8CEE8] underline decoration-white/25 underline-offset-4 transition-colors hover:text-white cursor-pointer"
                >
                  Nearby Theatres
                </button>
                <a
                  href="#live-bookmyshow"
                  className="text-sm font-medium text-[#F3D37A] underline decoration-[#F3D37A]/40 underline-offset-4 transition-colors hover:text-[#FBF4DC]"
                >
                  BookMyShow Releases
                </a>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* AI Smart Search Banner */}
        {(aiSearchResult || aiSearchError) && (
          <div
            className="animate-mm-fade-up mt-8 rounded-xl border p-5 backdrop-blur-sm"
            style={{
              borderColor: 'var(--mm-border-strong)',
              backgroundColor: 'var(--mm-surface)',
            }}
          >
            {aiSearchError ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-red-200">{aiSearchError}</p>
                <button
                  type="button"
                  onClick={clearSearch}
                  className="text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--mm-accent)' }}
                >
                  Clear search
                </button>
              </div>
            ) : (
              aiSearchResult && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium" style={{ color: 'var(--mm-accent-2)' }}>
                        Smart search results for “{aiSearchResult.query}”
                      </p>
                      <p className="mt-1 text-sm" style={{ color: 'var(--mm-text)' }}>
                        {aiSearchResult.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={clearSearch}
                      className="text-xs font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      style={{ color: 'var(--mm-accent)' }}
                    >
                      Reset filters
                    </button>
                  </div>
                  {aiSearchResult.suggestions.length > 0 && (
                    <div
                      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs"
                      style={{ color: 'var(--mm-text-muted)' }}
                    >
                      <span>Try next:</span>
                      {aiSearchResult.suggestions.map((sug, sugIdx) => (
                        <button
                          key={`${sug}-${sugIdx}`}
                          type="button"
                          onClick={() => {
                            setSearchText(sug);
                            runSmartSearch(sug);
                          }}
                          className="underline decoration-white/25 underline-offset-4 transition-colors hover:text-white cursor-pointer"
                        >
                          {sug}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        )}

        {/* Now Showing Catalog */}
        <section id="movies" className="pt-12 sm:pt-16">
          <div
            className="flex flex-col gap-5 border-b pb-5 lg:flex-row lg:items-end lg:justify-between"
            style={{ borderColor: 'var(--mm-border)' }}
          >
            <div>
              <h2 className="font-display text-3xl font-semibold" style={{ color: 'var(--mm-text)' }}>
                Now showing
              </h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--mm-text-muted)' }}>
                {filteredMovies.length} {filteredMovies.length === 1 ? 'film' : 'films'} available across IMAX 3D, Dolby Atmos, 4DX, and 2D Laser.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Language segmented control */}
              <div
                className="flex flex-wrap items-center gap-1 rounded-lg p-1"
                style={{ backgroundColor: 'var(--mm-surface)' }}
              >
                {LANGUAGES.map((lang) => {
                  const active = languageFilter === lang && !aiSearchResult;
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => {
                        setAiSearchResult(null);
                        setLanguageFilter(lang);
                      }}
                      className="rounded-md px-3 py-1.5 text-xs font-medium transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--mm-accent)' : 'transparent',
                        color: active ? 'var(--mm-accent-ink)' : 'var(--mm-text-muted)',
                      }}
                    >
                      {lang}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: 'var(--mm-text-muted)' }} />
                <select
                  aria-label="Filter by genre"
                  value={genreFilter}
                  onChange={(e) => {
                    setAiSearchResult(null);
                    setGenreFilter(e.target.value);
                  }}
                  className="rounded-md border px-2.5 py-1.5 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--mm-surface)',
                    borderColor: 'var(--mm-border)',
                    color: 'var(--mm-text)',
                  }}
                >
                  {allGenres.map((g) => (
                    <option key={g} value={g}>
                      {g === 'All' ? 'All Genres' : g}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Sort movies"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'trending' | 'rating' | 'release')}
                  className="rounded-md border px-2.5 py-1.5 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--mm-surface)',
                    borderColor: 'var(--mm-border)',
                    color: 'var(--mm-text)',
                  }}
                >
                  <option value="trending">Popular</option>
                  <option value="rating">Top Rated</option>
                  <option value="release">Newest</option>
                </select>
              </div>
            </div>
          </div>

          {filteredMovies.length === 0 ? (
            <div
              className="mt-10 rounded-xl border p-10 text-center"
              style={{ borderColor: 'var(--mm-border)', backgroundColor: 'var(--mm-surface)' }}
            >
              <p className="font-display text-xl">No films match this filter</p>
              <p className="mt-1.5 text-sm" style={{ color: 'var(--mm-text-muted)' }}>
                Try switching language or clearing your natural language search.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLanguageFilter('All');
                  setGenreFilter('All');
                  clearSearch();
                }}
                className="mm-btn-primary mt-5 rounded-md px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Show All Movies
              </button>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
              {filteredMovies.map((movie, idx) => {
                const isFav = Boolean(user?.favouriteMovieIds.includes(movie.id));
                return (
                  <article
                    key={movie.id}
                    className="group flex flex-col animate-mm-fade-up"
                    style={{ animationDelay: `${Math.min(idx * 45, 360)}ms` }}
                  >
                    <Tilt3DCard maxTilt={10} liftPx={8} className="rounded-lg">
                      <div className="relative rounded-lg">
                        <button
                          type="button"
                          onClick={() => onSelectMovie(movie)}
                          className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 rounded-lg"
                        >
                          <MoviePoster movie={movie} />
                        </button>
                        <button
                          type="button"
                          aria-label={isFav ? `Remove ${movie.title} from favourites` : `Save ${movie.title} to favourites`}
                          onClick={() => {
                            if (!user) {
                              onRequireAuth('Sign in to save favourite movies.');
                              return;
                            }
                            onToggleFavourite(movie.id);
                          }}
                          className="absolute right-2.5 top-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition-transform duration-200 hover:scale-110 cursor-pointer"
                        >
                          <Heart
                            className="h-4 w-4 transition-colors"
                            style={{
                              fill: isFav ? 'var(--mm-accent)' : 'none',
                              color: isFav ? 'var(--mm-accent)' : '#FFFFFF',
                            }}
                          />
                        </button>
                      </div>
                    </Tilt3DCard>

                    <div className="mt-3 flex flex-1 flex-col">
                      <p className="text-[11px]" style={{ color: 'var(--mm-text-muted)' }}>
                        {movie.language} ·{' '}
                        <span className="tabular-nums" style={{ color: 'var(--mm-accent-2)' }}>
                          ★ {movie.rating.toFixed(1)}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectMovie(movie)}
                        className="mt-1 text-left font-semibold text-sm transition-colors group-hover:opacity-90 cursor-pointer"
                        style={{ color: 'var(--mm-text)' }}
                      >
                        {movie.title}
                      </button>
                      <p className="mt-0.5 text-xs" style={{ color: 'var(--mm-text-subtle)' }}>
                        {movie.genres.slice(0, 2).join(', ')} · {formatDuration(movie.durationMins)}
                      </p>
                      <div className="mt-auto pt-3 flex items-center justify-between text-xs">
                        <span className="tabular-nums" style={{ color: 'var(--mm-text-subtle)' }}>
                          {formatDateShort(movie.releaseDate)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectMovie(movie)}
                          className="font-semibold transition-transform duration-200 group-hover:translate-x-0.5 cursor-pointer"
                          style={{ color: 'var(--mm-accent)' }}
                        >
                          Book →
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Live Real Releases & Upcoming Movies linked to BookMyShow */}
        <ScrollReveal>
          <LiveBookMyShowSection />
        </ScrollReveal>

        {/* Personalised AI Recommendations */}
        <ScrollReveal delayMs={40}>
        <section
          className="mt-20 border-t pt-14"
          style={{ borderColor: 'var(--mm-border)' }}
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl font-semibold" style={{ color: 'var(--mm-text)' }}>
                Picked for you
              </h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--mm-text-muted)' }}>
                {user
                  ? `Tailored to ${user.preferredLanguages.join(', ')} and your booking history.`
                  : 'Curated across Telugu, Hindi, Tamil, Malayalam, and English releases.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onRefreshRecs}
              disabled={recsLoading}
              className="rounded-md border px-4 py-2 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
              style={{
                borderColor: 'var(--mm-border)',
                color: 'var(--mm-text)',
                backgroundColor: 'var(--mm-surface)',
              }}
            >
              {recsLoading ? 'Refreshing…' : 'Refresh Picks'}
            </button>
          </div>

          {recsError && (
            <p className="mt-5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
              {recsError}
            </p>
          )}

          {recsLoading && recommendedCards.length === 0 ? (
            <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-44 animate-pulse rounded-xl"
                  style={{ backgroundColor: 'var(--mm-surface)' }}
                />
              ))}
            </div>
          ) : recommendedCards.length > 0 ? (
            <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {recommendedCards.map(({ movie, reason, matchLabel }, idx) => (
                <button
                  key={movie.id}
                  type="button"
                  onClick={() => onSelectMovie(movie)}
                  className="mm-sheen-card animate-mm-pop-in group flex flex-col justify-between rounded-xl border p-5 text-left cursor-pointer"
                  style={{
                    backgroundColor: 'var(--mm-surface)',
                    borderColor: 'var(--mm-border)',
                    animationDelay: `${idx * 70}ms`,
                  }}
                >
                  <div>
                    <p className="text-[11px] font-medium" style={{ color: 'var(--mm-accent-2)' }}>
                      {matchLabel} · {movie.language}
                    </p>
                    <h3
                      className="mt-1.5 font-display text-xl font-semibold transition-colors"
                      style={{ color: 'var(--mm-text)' }}
                    >
                      {movie.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--mm-text-muted)' }}>
                      {reason}
                    </p>
                  </div>
                  <div
                    className="mt-5 flex items-center justify-between border-t pt-3 text-xs"
                    style={{ borderColor: 'var(--mm-border)' }}
                  >
                    <span className="tabular-nums" style={{ color: 'var(--mm-accent-2)' }}>
                      ★ {movie.rating.toFixed(1)}
                    </span>
                    <span
                      className="font-semibold transition-transform duration-200 group-hover:translate-x-1"
                      style={{ color: 'var(--mm-accent)' }}
                    >
                      View showtimes →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div
              className="mt-7 rounded-xl border p-6 text-sm"
              style={{
                backgroundColor: 'var(--mm-surface)',
                borderColor: 'var(--mm-border)',
                color: 'var(--mm-text-muted)',
              }}
            >
              Click “Refresh Picks” to generate personalised recommendations using your languages, genres, and booking history.
            </div>
          )}
        </section>
        </ScrollReveal>

        {/* Special Offers & Privileges Preview */}
        {activeCoupons.length > 0 && (
          <ScrollReveal delayMs={50}>
            <section
              className="mt-20 border-t pt-14"
              style={{ borderColor: 'var(--mm-border)' }}
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.1em]" style={{ color: 'var(--mm-accent)' }}>
                    <TicketPercent className="h-3.5 w-3.5" />
                    Special Offers & Coupons
                  </p>
                  <h2 className="mt-1.5 font-display text-3xl font-semibold" style={{ color: 'var(--mm-text)' }}>
                    Exclusive cinema privileges
                  </h2>
                </div>
                {onOpenOffers && (
                  <button
                    type="button"
                    onClick={onOpenOffers}
                    className="text-xs font-semibold hover:underline cursor-pointer"
                    style={{ color: 'var(--mm-accent)' }}
                  >
                    View all offers →
                  </button>
                )}
              </div>

              <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-3">
                {activeCoupons.map((coupon) => (
                  <div
                    key={coupon.code}
                    className="mm-gold-gradient-border rounded-xl"
                  >
                    <div
                      className="flex h-full flex-col justify-between rounded-[11px] p-5"
                      style={{ backgroundColor: 'var(--mm-surface)' }}
                    >
                      <div>
                        <p className="font-mono text-xs font-semibold tracking-wider" style={{ color: 'var(--mm-accent)' }}>
                          {coupon.code}
                        </p>
                        <h3 className="mt-1.5 font-display text-xl font-semibold" style={{ color: 'var(--mm-text)' }}>
                          {coupon.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--mm-text-muted)' }}>
                          {coupon.description}
                        </p>
                      </div>
                      <p className="mt-4 border-t pt-3 text-[11px]" style={{ borderColor: 'var(--mm-border)', color: 'var(--mm-text-subtle)' }}>
                        Min order ₹{coupon.minAmount} · Valid until {formatDateShort(coupon.validUntil)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </ScrollReveal>
        )}

        {/* Theatre Locations Section */}
        {theatres.length > 0 && (
          <ScrollReveal delayMs={60}>
          <section
            className="mt-20 border-t pt-14"
            style={{ borderColor: 'var(--mm-border)' }}
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p
                  className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.1em]"
                  style={{ color: 'var(--mm-accent-2)' }}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Live theatre locations
                </p>
                <h2 className="mt-1.5 font-display text-3xl font-semibold" style={{ color: 'var(--mm-text)' }}>
                  Find cinemas across cities
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenTheatres('All')}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: 'var(--mm-accent)' }}
              >
                Open interactive map →
              </button>
            </div>

            <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from(
                theatres.reduce((acc, t) => {
                  const arr = acc.get(t.city) || [];
                  arr.push(t);
                  acc.set(t.city, arr);
                  return acc;
                }, new Map<string, Theatre[]>())
              ).map(([city, list], idx) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => onOpenTheatres(city)}
                  style={{
                    backgroundColor: 'var(--mm-surface)',
                    borderColor: 'var(--mm-border)',
                    animationDelay: `${idx * 70}ms`,
                  }}
                  className="mm-sheen-card animate-mm-pop-in group flex flex-col justify-between rounded-xl border p-5 text-left cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--mm-accent)' }}>
                        <MapPin className="h-3.5 w-3.5" />
                        {list.length} {list.length === 1 ? 'theatre' : 'theatres'}
                      </span>
                      <span className="font-mono text-[11px]" style={{ color: 'var(--mm-text-subtle)' }}>
                        {list[0].pinCode}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-2xl font-semibold" style={{ color: 'var(--mm-text)' }}>
                      {city}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--mm-text-muted)' }}>
                      {list.map((t) => t.area).join(' · ')}
                    </p>
                  </div>
                  <div
                    className="mt-5 flex items-center justify-between border-t pt-3 text-xs"
                    style={{ borderColor: 'var(--mm-border)' }}
                  >
                    <span className="font-mono text-[11px]" style={{ color: 'var(--mm-text-subtle)' }}>
                      {list[0].lat.toFixed(2)}°N, {list[0].lng.toFixed(2)}°E
                    </span>
                    <span
                      className="font-semibold transition-transform duration-200 group-hover:translate-x-1"
                      style={{ color: 'var(--mm-accent-2)' }}
                    >
                      Fly to map →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
          </ScrollReveal>
        )}
      </div>
    </div>
  );
}
