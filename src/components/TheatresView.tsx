import { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Route as RouteIcon,
  Search,
  Square,
} from 'lucide-react';
import { formatCurrency, formatDateShort, formatTime12h } from '../lib/api.ts';
import { findBmsCitySlug, getBmsCityCinemasUrl } from '../lib/bookmyshow.ts';
import {
  buildGoogleMapsDirectionsUrl,
  estimateDriveTimeLabel,
  formatDistanceMeters,
  formatDurationMillis,
  haversineDistanceKm,
  type LiveGeoSnapshot,
} from '../lib/geo.ts';
import type { Movie, Showtime, Theatre } from '../types.ts';
import {
  GoogleTheatreMap,
  type LiveRouteSummary,
  type RouteTravelMode,
} from './GoogleTheatreMap.tsx';

interface TheatresViewProps {
  theatres: Theatre[];
  movies: Movie[];
  showtimes: Showtime[];
  initialCity?: string;
  initialTheatreId?: string | null;
  liveLocation: LiveGeoSnapshot | null;
  isTrackingLive: boolean;
  locationLabel: string | null;
  onStartLiveTracking: () => void;
  onStopLiveTracking: () => void;
  locationLoading: boolean;
  locationError: string | null;
  onSelectShowtime: (movie: Movie, theatre: Theatre, showtime: Showtime) => void;
  onSelectMovie: (movie: Movie, theatreId?: string) => void;
}

const TRAVEL_MODES: { id: RouteTravelMode; label: string }[] = [
  { id: 'DRIVING', label: 'Drive' },
  { id: 'TWO_WHEELER', label: '2-Wheeler' },
  { id: 'WALKING', label: 'Walk' },
];

export function TheatresView({
  theatres,
  movies,
  showtimes,
  initialCity = 'All',
  initialTheatreId = null,
  liveLocation,
  isTrackingLive,
  locationLabel,
  onStartLiveTracking,
  onStopLiveTracking,
  locationLoading,
  locationError,
  onSelectShowtime,
  onSelectMovie,
}: TheatresViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState<string>(initialCity || 'All');
  const [selectedTheatreId, setSelectedTheatreId] = useState<string>(
    initialTheatreId || theatres[0]?.id || ''
  );
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const first = Array.from(new Set(showtimes.map((s) => s.date))).sort()[0];
    return first || '';
  });
  const [screenFilter, setScreenFilter] = useState<'All' | 'Screen 1' | 'Screen 2'>('All');
  const [showLiveRoute, setShowLiveRoute] = useState(false);
  const [travelMode, setTravelMode] = useState<RouteTravelMode>('DRIVING');
  const [followUser, setFollowUser] = useState(false);
  const [fitAllSignal, setFitAllSignal] = useState(0);
  const [routeSummary, setRouteSummary] = useState<LiveRouteSummary | null>(null);

  useEffect(() => {
    if (initialTheatreId) {
      setSelectedTheatreId(initialTheatreId);
      const match = theatres.find((t) => t.id === initialTheatreId);
      if (match) setCityFilter(match.city);
      if (liveLocation) setShowLiveRoute(true);
    } else if (initialCity) {
      setCityFilter(initialCity);
    }
  }, [initialCity, initialTheatreId, theatres, liveLocation]);

  const userCoords = liveLocation?.coords ?? null;

  const cityOptions = useMemo(
    () => ['All', ...Array.from(new Set(theatres.map((t) => t.city)))],
    [theatres]
  );

  const enrichedTheatres = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = theatres
      .filter((t) => {
        if (cityFilter !== 'All' && t.city !== cityFilter) return false;
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.city.toLowerCase().includes(q) ||
          t.area.toLowerCase().includes(q) ||
          t.pinCode.toLowerCase().includes(q) ||
          t.address.toLowerCase().includes(q)
        );
      })
      .map((t) => ({
        ...t,
        distanceKm: userCoords ? haversineDistanceKm(userCoords, { lat: t.lat, lng: t.lng }) : null,
      }));
    if (userCoords) {
      list.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }
    return list;
  }, [theatres, searchQuery, cityFilter, userCoords]);

  const activeTheatre =
    enrichedTheatres.find((t) => t.id === selectedTheatreId) || enrichedTheatres[0] || null;

  const availableDates = useMemo(
    () => Array.from(new Set(showtimes.map((s) => s.date))).sort(),
    [showtimes]
  );

  useEffect(() => {
    if (!selectedDate && availableDates.length > 0) {
      setSelectedDate(availableDates[0]);
    }
  }, [availableDates, selectedDate]);

  useEffect(() => {
    setScreenFilter('All');
  }, [activeTheatre?.id]);

  const theatreMovies = useMemo(() => {
    if (!activeTheatre) return [];
    const shows = showtimes.filter((s) => {
      if (s.theatreId !== activeTheatre.id) return false;
      if (selectedDate && s.date !== selectedDate) return false;
      if (screenFilter !== 'All' && !s.screenName.startsWith(screenFilter)) return false;
      return true;
    });
    const byMovie: Record<string, { movie: Movie; shows: Showtime[] }> = {};
    for (const s of shows) {
      const movie = movies.find((m) => m.id === s.movieId);
      if (!movie) continue;
      if (byMovie[movie.id]) byMovie[movie.id].shows.push(s);
      else byMovie[movie.id] = { movie, shows: [s] };
    }
    return Object.values(byMovie).map((entry) => ({
      ...entry,
      shows: entry.shows.sort((a, b) => a.time.localeCompare(b.time)),
    }));
  }, [activeTheatre, showtimes, movies, selectedDate, screenFilter]);

  const lastUpdatedLabel = liveLocation
    ? new Date(liveLocation.updatedAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 pb-20">
      <div className="flex flex-col gap-5 border-b border-[var(--mm-border)] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--mm-text)]">
            Nearby theatres
          </h1>
          <p className="mt-1.5 text-sm text-[var(--mm-text-muted)]">
            Explore cinemas on Google Maps with live GPS location tracking and in-app driving routes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-68">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--mm-text-subtle)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="City, area, or PIN code"
              className="w-full rounded-md border border-white/15 bg-[var(--mm-surface)] py-2.5 pl-9 pr-3 text-sm text-[var(--mm-text)] placeholder:text-[#6E6784] focus:border-[var(--mm-accent)] focus:outline-none"
            />
          </div>

          {isTrackingLive ? (
            <button
              type="button"
              onClick={() => {
                setFollowUser(false);
                onStopLiveTracking();
              }}
              className="inline-flex items-center gap-2 rounded-md border border-red-400/45 bg-red-500/15 px-4 py-2.5 text-xs font-semibold text-red-100 transition-colors hover:bg-red-500/25 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop Tracking
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setFollowUser(true);
                onStartLiveTracking();
              }}
              disabled={locationLoading}
              className="mm-btn-primary inline-flex items-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LocateFixed className="h-4 w-4" />
              {locationLoading ? 'Connecting GPS…' : 'Start Live Tracking'}
            </button>
          )}
        </div>
      </div>

      {/* Live Location Readout Strip */}
      {liveLocation && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--mm-border-strong)] bg-[var(--mm-surface)] px-4 py-2.5 text-xs animate-mm-fade-up">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--mm-text-muted)]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--mm-accent)]">
              <Navigation className="h-3.5 w-3.5" />
              {isTrackingLive ? 'Live GPS tracking' : 'Location locked'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[var(--mm-text)]">
              {liveLocation.coords.lat.toFixed(5)}°, {liveLocation.coords.lng.toFixed(5)}°
            </span>
            {liveLocation.accuracyMeters != null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Accuracy ±{Math.round(liveLocation.accuracyMeters)} m</span>
              </>
            )}
            {liveLocation.speedMps != null && liveLocation.speedMps > 0.3 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{(liveLocation.speedMps * 3.6).toFixed(1)} km/h</span>
              </>
            )}
            {lastUpdatedLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Updated {lastUpdatedLabel}</span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showLiveRoute && (
              <div className="inline-flex items-center gap-0.5 rounded-md bg-[var(--mm-bg-deep)] p-0.5">
                {TRAVEL_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTravelMode(m.id)}
                    className="rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    style={{
                      backgroundColor: travelMode === m.id ? 'var(--mm-accent)' : 'transparent',
                      color: travelMode === m.id ? 'var(--mm-accent-ink)' : 'var(--mm-text-muted)',
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setFollowUser(false);
                setShowLiveRoute((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                borderColor: showLiveRoute ? 'var(--mm-accent)' : 'var(--mm-border)',
                backgroundColor: showLiveRoute ? 'var(--mm-accent-soft)' : 'transparent',
                color: showLiveRoute ? 'var(--mm-text)' : 'var(--mm-text-muted)',
              }}
            >
              <RouteIcon className="h-3.5 w-3.5" />
              {showLiveRoute ? 'Hide Live Route' : 'Show Live Route'}
            </button>
          </div>
        </div>
      )}

      {locationLabel && !liveLocation && (
        <p className="mt-3 text-xs text-[var(--mm-accent-2)]">
          Distance sorted from {locationLabel}
        </p>
      )}
      {locationError && (
        <p className="mt-3 text-xs text-amber-300">{locationError}</p>
      )}

      {/* City Quick-Jump Filter Bar */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[var(--mm-surface)] p-1 border border-[var(--mm-border)]">
          {cityOptions.map((city) => {
            const active = cityFilter === city;
            const count =
              city === 'All'
                ? theatres.length
                : theatres.filter((t) => t.city === city).length;
            return (
              <button
                key={city}
                type="button"
                onClick={() => {
                  setCityFilter(city);
                  setSearchQuery('');
                  setFollowUser(false);
                  if (city !== 'All') {
                    const firstInCity = theatres.find((t) => t.city === city);
                    if (firstInCity) setSelectedTheatreId(firstInCity.id);
                  } else {
                    setFitAllSignal((n) => n + 1);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--mm-accent)' : 'transparent',
                  color: active ? 'var(--mm-accent-ink)' : 'var(--mm-text-muted)',
                }}
              >
                <span>{city === 'All' ? 'All Cities' : city}</span>
                <span className="font-mono text-[10px] opacity-75">{count}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setFollowUser(false);
            setShowLiveRoute(false);
            setFitAllSignal((n) => n + 1);
          }}
          className="inline-flex items-center gap-2 text-xs font-medium text-[var(--mm-accent-2)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          Show all pins on map
        </button>
      </div>

      {/* Map & Theatre List Split */}
      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-[380px_1fr] items-stretch">
        {/* Theatre Directory */}
        <div className="flex max-h-[500px] flex-col overflow-y-auto rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] divide-y divide-[var(--mm-border)]">
          {enrichedTheatres.length === 0 ? (
            <div className="p-6 text-sm text-[var(--mm-text-muted)]">
              No theatres matched “{searchQuery}”. Try searching Hyderabad, Bengaluru, Mumbai, Chennai, or a PIN code.
            </div>
          ) : (
            enrichedTheatres.map((t, idx) => {
              const selected = activeTheatre?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setFollowUser(false);
                    setSelectedTheatreId(t.id);
                  }}
                  style={{ animationDelay: `${Math.min(idx * 45, 360)}ms` }}
                  className={`animate-mm-slide-row w-full p-4 text-left transition-colors cursor-pointer ${
                    selected ? 'bg-[var(--mm-surface-elevated)]' : 'hover:bg-[var(--mm-surface-elevated)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-sm font-semibold ${selected ? 'text-[var(--mm-accent-2)]' : 'text-[var(--mm-text)]'}`}>
                      {t.name}
                    </p>
                    {t.distanceKm !== null && (
                      <span className="font-mono text-xs tabular-nums text-[var(--mm-accent-2)] shrink-0">
                        {t.distanceKm.toFixed(1)} km
                      </span>
                    )}
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--mm-text-subtle)]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--mm-accent-2)]" />
                    <span className="truncate">{t.address} · {t.pinCode}</span>
                  </p>
                  <p className="mt-2 text-[11px] text-[var(--mm-text-muted)]">
                    <span className="font-mono text-[var(--mm-accent-2)]">
                      {t.screens} {t.screens === 1 ? 'Screen' : 'Screens'}
                    </span>
                    {' · '}
                    {t.facilities.slice(0, 3).join(' · ')}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Interactive Google Map with Live Tracking */}
        <div className="animate-mm-pop-in min-h-[380px]" style={{ animationDelay: '90ms' }}>
          <GoogleTheatreMap
            theatres={enrichedTheatres}
            activeTheatre={activeTheatre}
            onSelectTheatre={(id) => {
              setFollowUser(false);
              setSelectedTheatreId(id);
            }}
            liveLocation={liveLocation}
            isTrackingLive={isTrackingLive}
            followUser={followUser}
            onToggleFollowUser={() => setFollowUser((prev) => !prev)}
            onRequestStartTracking={() => {
              setFollowUser(true);
              onStartLiveTracking();
            }}
            showRoute={showLiveRoute}
            travelMode={travelMode}
            onRouteSummary={setRouteSummary}
            fitAllSignal={fitAllSignal}
            heightClassName="h-[500px] min-h-[380px]"
          />
        </div>
      </div>

      {/* Selected Theatre Details & Movies */}
      {activeTheatre && (
        <section key={activeTheatre.id} className="animate-mm-fade-up mt-10 border-t border-[var(--mm-border)] pt-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[var(--mm-accent-2)]">
                {activeTheatre.city} · {activeTheatre.screens} {activeTheatre.screens === 1 ? 'Screen' : 'Screens'} (Max 2)
                {routeSummary
                  ? ` · ${formatDistanceMeters(routeSummary.distanceMeters)} (${formatDurationMillis(routeSummary.durationMillis)} via Google Routes)`
                  : activeTheatre.distanceKm !== null
                  ? ` · ${activeTheatre.distanceKm.toFixed(1)} km (${estimateDriveTimeLabel(activeTheatre.distanceKm)})`
                  : ''}
              </p>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[var(--mm-text)]">
                {activeTheatre.name}
              </h2>
              <p className="mt-1 text-sm text-[var(--mm-text-muted)]">
                {activeTheatre.address}, PIN {activeTheatre.pinCode} · {activeTheatre.phone}
              </p>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--mm-text-subtle)]">
                <span className="font-mono text-[var(--mm-accent)]">
                  {activeTheatre.lat.toFixed(4)}° N, {activeTheatre.lng.toFixed(4)}° E
                </span>
                <span>· {activeTheatre.facilities.join(' · ')}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {liveLocation && (
                <button
                  type="button"
                  onClick={() => {
                    setFollowUser(false);
                    setShowLiveRoute(true);
                    window.scrollTo({ top: 140, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 rounded-md border border-[var(--mm-border-strong)] bg-[var(--mm-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--mm-text)] transition-colors hover:bg-[var(--mm-surface-elevated)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RouteIcon className="h-4 w-4 text-[var(--mm-accent)]" />
                  Live Route on Map
                </button>
              )}
              <a
                href={getBmsCityCinemasUrl(findBmsCitySlug(activeTheatre.city))}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-md border border-[var(--mm-border-strong)] bg-[var(--mm-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--mm-text)] transition-colors hover:border-[var(--mm-accent)] hover:bg-[var(--mm-surface-elevated)] whitespace-nowrap shrink-0"
              >
                BookMyShow Cinemas
                <ExternalLink className="h-3.5 w-3.5 text-[var(--mm-accent-2)]" />
              </a>
              <a
                href={buildGoogleMapsDirectionsUrl(
                  activeTheatre.lat,
                  activeTheatre.lng,
                  activeTheatre.name,
                  userCoords
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="mm-btn-primary inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0"
              >
                Get Directions
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-[var(--mm-text)]">Movies & showtimes here</h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--mm-surface)] p-1">
                {(['All', 'Screen 1', ...(activeTheatre.screens >= 2 ? ['Screen 2'] : [])] as const).map(
                  (scr) => (
                    <button
                      key={scr}
                      type="button"
                      onClick={() => setScreenFilter(scr as 'All' | 'Screen 1' | 'Screen 2')}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        screenFilter === scr
                          ? 'bg-[var(--mm-accent-soft)] text-[var(--mm-text)] border border-[var(--mm-accent)]/50'
                          : 'text-[var(--mm-text-muted)] hover:text-[var(--mm-text)] border border-transparent'
                      }`}
                    >
                      {scr === 'All' ? 'All Screens' : scr}
                    </button>
                  )
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[var(--mm-surface)] p-1">
                {availableDates.map((date) => (
                  <button
                    key={date}
                    type="button"
                    onClick={() => setSelectedDate(date)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedDate === date
                        ? 'bg-[var(--mm-accent)] text-[var(--mm-accent-ink)]'
                        : 'text-[var(--mm-text-muted)] hover:text-[var(--mm-text)]'
                    }`}
                  >
                    {formatDateShort(date)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {theatreMovies.length === 0 ? (
            <p className="mt-5 rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-6 text-sm text-[var(--mm-text-muted)]">
              No showtimes scheduled for this screen and date at {activeTheatre.name}. Try switching screen or date.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--mm-border)]">
              {theatreMovies.map(({ movie, shows }) => (
                <div
                  key={movie.id}
                  className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectMovie(movie, activeTheatre.id)}
                      className="text-left font-display text-xl font-semibold text-[var(--mm-text)] hover:text-[var(--mm-accent-2)] cursor-pointer"
                    >
                      {movie.title}
                    </button>
                    <p className="mt-1 text-xs text-[var(--mm-text-subtle)]">
                      {movie.language} · {movie.genres.join(', ')} · ★ {movie.rating.toFixed(1)} · {movie.certificate}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {shows.map((show) => (
                      <button
                        key={show.id}
                        type="button"
                        onClick={() => onSelectShowtime(movie, activeTheatre, show)}
                        className="rounded-md border border-white/12 bg-[var(--mm-surface-elevated)] px-3.5 py-2 text-left transition-transform duration-200 hover:-translate-y-0.5 hover:border-[var(--mm-accent)] cursor-pointer"
                      >
                        <div className="font-mono text-sm tabular-nums text-[var(--mm-text)]">
                          {formatTime12h(show.time)}
                        </div>
                        <div className="text-[11px] text-[var(--mm-text-subtle)]">
                          {show.screenName} · {formatCurrency(show.prices.Silver)}+
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
