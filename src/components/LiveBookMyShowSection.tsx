import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, ExternalLink, Film, MapPin, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import {
  BMS_CITIES,
  getBmsCityMoviesUrl,
  getBmsCityUpcomingUrl,
  getBmsGlobalUpcomingUrl,
  getBmsMovieLink,
  type LiveBmsResponse,
} from '../lib/bookmyshow.ts';
import { Tilt3DCard } from './Tilt3DCard.tsx';

const LIVE_LANGUAGES = ['All', 'Telugu', 'Hindi', 'Tamil', 'Malayalam', 'English'] as const;

interface LiveBookMyShowSectionProps {
  standalone?: boolean;
  citySlug?: string;
  onCityChange?: (slug: string) => void;
}

export function LiveBookMyShowSection({
  standalone = false,
  citySlug: controlledCitySlug,
  onCityChange,
}: LiveBookMyShowSectionProps = {}) {
  const [internalCitySlug, setInternalCitySlug] = useState<string>('hyderabad');
  const citySlug = controlledCitySlug ?? internalCitySlug;
  const setCitySlug = (next: string) => {
    setInternalCitySlug(next);
    onCityChange?.(next);
  };
  const [activeTab, setActiveTab] = useState<'now_showing' | 'upcoming'>('now_showing');
  const [langFilter, setLangFilter] = useState<string>('All');
  const [data, setData] = useState<LiveBmsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const selectedCity = useMemo(
    () => BMS_CITIES.find((c) => c.slug === citySlug) || BMS_CITIES[0],
    [citySlug]
  );

  const loadListings = useCallback(async (slug: string, refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const url = `/api/movies/live-bms?city=${encodeURIComponent(slug)}${refresh ? '&refresh=1' : ''}`;
      const res = await apiRequest<LiveBmsResponse>(url);
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load live theatrical listings right now.'
      );
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadListings(citySlug, false);
  }, [citySlug, loadListings]);

  const activeList = useMemo(() => {
    if (!data) return [];
    const base = activeTab === 'now_showing' ? data.nowShowing : data.upcoming;
    const filtered =
      langFilter === 'All'
        ? base
        : base.filter((m) => m.language.toLowerCase().includes(langFilter.toLowerCase()));
    const seen = new Set<string>();
    return filtered.filter((m) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
  }, [data, activeTab, langFilter]);

  return (
    <section
      id="live-bookmyshow"
      className={standalone ? 'mt-8' : 'mt-20 border-t pt-14'}
      style={standalone ? undefined : { borderColor: 'var(--mm-border)' }}
    >
      {/* Header & Direct BookMyShow Portal Links */}
      {!standalone ? (
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p
              className="text-xs font-medium tracking-[0.12em]"
              style={{ color: 'var(--mm-accent-2)' }}
            >
              LIVE THEATRICAL LISTINGS · BOOKMYSHOW
            </p>
            <h2
              className="mt-1.5 font-display text-3xl font-semibold"
              style={{ color: 'var(--mm-text)' }}
            >
              Real releasing & upcoming movies
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--mm-text-muted)' }}>
              Current theatrical releases and upcoming films in {selectedCity.label}, linked straight to BookMyShow for live showtimes and booking.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={getBmsCityMoviesUrl(citySlug)}
              target="_blank"
              rel="noopener noreferrer"
              className="mm-btn-primary inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
            >
              BookMyShow Now Showing
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={getBmsCityUpcomingUrl(citySlug)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors hover:border-[var(--mm-accent)] whitespace-nowrap"
              style={{
                borderColor: 'var(--mm-border-strong)',
                backgroundColor: 'var(--mm-surface)',
                color: 'var(--mm-text)',
              }}
            >
              Upcoming on BookMyShow
              <ExternalLink className="h-3.5 w-3.5 text-[var(--mm-accent-2)]" />
            </a>
            <button
              type="button"
              onClick={() => loadListings(citySlug, true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
              style={{
                borderColor: 'var(--mm-border)',
                backgroundColor: 'var(--mm-surface)',
                color: 'var(--mm-text-muted)',
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              className="font-display text-2xl font-semibold"
              style={{ color: 'var(--mm-text)' }}
            >
              Live theatrical releases in {selectedCity.label}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--mm-text-muted)' }}>
              Grounded web listings synced with BookMyShow — click any film to check live showtimes and book tickets.
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadListings(citySlug, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer"
            style={{
              borderColor: 'var(--mm-border)',
              backgroundColor: 'var(--mm-surface)',
              color: 'var(--mm-text-muted)',
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Listings
          </button>
        </div>
      )}

      {/* Controls Bar: Tab Switcher, City Picker & Language Filter */}
      <div
        className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b pb-4"
        style={{ borderColor: 'var(--mm-border)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg p-1"
            style={{ backgroundColor: 'var(--mm-surface)' }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('now_showing')}
              className="rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: activeTab === 'now_showing' ? 'var(--mm-accent)' : 'transparent',
                color: activeTab === 'now_showing' ? 'var(--mm-accent-ink)' : 'var(--mm-text-muted)',
              }}
            >
              Now Showing{data ? ` (${data.nowShowing.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('upcoming')}
              className="rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor: activeTab === 'upcoming' ? 'var(--mm-accent-2)' : 'transparent',
                color: activeTab === 'upcoming' ? '#070A12' : 'var(--mm-text-muted)',
              }}
            >
              Upcoming{data ? ` (${data.upcoming.length})` : ''}
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--mm-text-muted)' }}>
            <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--mm-accent)' }} />
            <select
              aria-label="Select city for BookMyShow releases"
              value={citySlug}
              onChange={(e) => setCitySlug(e.target.value)}
              className="rounded-md border px-2.5 py-1.5 text-xs focus:outline-none"
              style={{
                backgroundColor: 'var(--mm-surface)',
                borderColor: 'var(--mm-border)',
                color: 'var(--mm-text)',
              }}
            >
              {BMS_CITIES.map((city) => (
                <option key={city.slug} value={city.slug}>
                  {city.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg p-1" style={{ backgroundColor: 'var(--mm-surface)' }}>
          {LIVE_LANGUAGES.map((lang) => {
            const active = langFilter === lang;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => setLangFilter(lang)}
                className="rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--mm-accent-soft)' : 'transparent',
                  color: active ? 'var(--mm-accent)' : 'var(--mm-text-muted)',
                }}
              >
                {lang}
              </button>
            );
          })}
        </div>
      </div>

      {/* Content Area */}
      {loading && !data ? (
        <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-52 animate-pulse rounded-xl border"
              style={{
                backgroundColor: 'var(--mm-surface)',
                borderColor: 'var(--mm-border)',
              }}
            />
          ))}
        </div>
      ) : error ? (
        <div
          className="mt-7 rounded-xl border p-6 text-sm"
          style={{
            borderColor: 'rgba(251, 191, 36, 0.32)',
            backgroundColor: 'rgba(251, 191, 36, 0.08)',
            color: 'var(--mm-text)',
          }}
        >
          <p className="font-medium text-amber-200">{error}</p>
          <p className="mt-1 text-xs" style={{ color: 'var(--mm-text-muted)' }}>
            You can browse every live releasing and upcoming title directly on BookMyShow:
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a
              href={getBmsCityMoviesUrl(citySlug)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--mm-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--mm-accent-ink)]"
            >
              Open {selectedCity.label} Movies on BookMyShow
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={getBmsGlobalUpcomingUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3.5 py-2 text-xs font-semibold text-[var(--mm-text)]"
            >
              All Upcoming Releases
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      ) : activeList.length === 0 ? (
        <div
          className="mt-7 rounded-xl border p-8 text-center"
          style={{ backgroundColor: 'var(--mm-surface)', borderColor: 'var(--mm-border)' }}
        >
          <Film className="mx-auto h-6 w-6" style={{ color: 'var(--mm-accent-2)' }} />
          <p className="mt-2.5 text-sm font-medium" style={{ color: 'var(--mm-text)' }}>
            No {langFilter !== 'All' ? langFilter : ''} titles in this tab right now.
          </p>
          <button
            type="button"
            onClick={() => setLangFilter('All')}
            className="mt-3 text-xs font-semibold hover:underline cursor-pointer"
            style={{ color: 'var(--mm-accent)' }}
          >
            Show all languages
          </button>
        </div>
      ) : (
        <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {activeList.map((movie, idx) => (
            <Tilt3DCard key={movie.id} maxTilt={7} liftPx={6} className="rounded-xl h-full">
              <article
                style={{
                  backgroundColor: 'var(--mm-surface)',
                  borderColor: 'var(--mm-border)',
                  animationDelay: `${Math.min(idx * 40, 280)}ms`,
                }}
                className="animate-mm-pop-in flex h-full flex-col justify-between rounded-xl border p-5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className="font-semibold"
                      style={{
                        color:
                          movie.status === 'now_showing'
                            ? 'var(--mm-accent)'
                            : 'var(--mm-accent-2)',
                      }}
                    >
                      {movie.language}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 tabular-nums"
                      style={{ color: 'var(--mm-text-subtle)' }}
                    >
                      <Calendar className="h-3 w-3" />
                      {movie.releaseDate}
                    </span>
                  </div>

                  <h3
                    className="mt-2 font-display text-xl font-semibold leading-snug"
                    style={{ color: 'var(--mm-text)' }}
                  >
                    {movie.title}
                  </h3>

                  {movie.genres.length > 0 && (
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--mm-text-subtle)' }}>
                      {movie.genres.join(' · ')}
                    </p>
                  )}

                  {movie.synopsis && (
                    <p
                      className="mt-2.5 text-xs leading-relaxed line-clamp-3"
                      style={{ color: 'var(--mm-text-muted)' }}
                    >
                      {movie.synopsis}
                    </p>
                  )}

                  {movie.cast.length > 0 && (
                    <p className="mt-2 text-[11px]" style={{ color: 'var(--mm-text-subtle)' }}>
                      Cast: {movie.cast.join(', ')}
                    </p>
                  )}
                </div>

                <div
                  className="mt-5 flex items-center justify-between gap-2 border-t pt-3.5 text-xs"
                  style={{ borderColor: 'var(--mm-border)' }}
                >
                  <span
                    className="font-mono text-[10px] truncate"
                    style={{ color: 'var(--mm-text-subtle)' }}
                  >
                    {movie.formats.slice(0, 3).join(' · ')}
                  </span>
                  <a
                    href={getBmsMovieLink(movie.title, citySlug, movie.bookMyShowUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 hover:underline"
                    style={{
                      color:
                        movie.status === 'now_showing'
                          ? 'var(--mm-accent)'
                          : 'var(--mm-accent-2)',
                    }}
                  >
                    {movie.status === 'now_showing' ? 'Book on BMS' : 'BMS Details'}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </article>
            </Tilt3DCard>
          ))}
        </div>
      )}

      {/* Attribution & Grounded Web Sources */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-[11px]" style={{ color: 'var(--mm-text-subtle)' }}>
        <p>
          {data?.fetchedAt
            ? `Updated ${new Date(data.fetchedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · Official tickets & live showtimes open on BookMyShow.`
            : 'Release dates are sourced via live web search; official bookings open on BookMyShow.'}
        </p>

        {data && data.sources.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>Sources:</span>
            {data.sources.slice(0, 5).map((src, srcIdx) => {
              let host = src.title || 'Source';
              try {
                host = src.title || new URL(src.url).hostname.replace(/^www\./, '');
              } catch {
                // keep fallback
              }
              return (
                <a
                  key={`${src.url}-${srcIdx}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-white/20 underline-offset-2 hover:text-white truncate max-w-[160px]"
                >
                  {host}
                </a>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
