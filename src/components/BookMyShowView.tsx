import { useMemo, useState } from 'react';
import { Calendar, Compass, ExternalLink, Film, MapPin, Search } from 'lucide-react';
import {
  BMS_CITIES,
  getBmsCityCinemasUrl,
  getBmsCityMoviesUrl,
  getBmsCityUpcomingUrl,
  getBmsGlobalUpcomingUrl,
} from '../lib/bookmyshow.ts';
import { LiveBookMyShowSection } from './LiveBookMyShowSection.tsx';
import { Tilt3DCard } from './Tilt3DCard.tsx';

interface BookMyShowViewProps {
  onBrowseLocalMovies: () => void;
  onOpenLocalTheatres: (city?: string) => void;
}

export function BookMyShowView({
  onBrowseLocalMovies,
  onOpenLocalTheatres,
}: BookMyShowViewProps) {
  const [citySlug, setCitySlug] = useState<string>('hyderabad');
  const [searchQuery, setSearchQuery] = useState('');

  const selectedCity = useMemo(
    () => BMS_CITIES.find((c) => c.slug === citySlug) || BMS_CITIES[0],
    [citySlug]
  );

  const googleSiteQuery = useMemo(() => {
    const term = searchQuery.trim();
    if (!term) return `site:in.bookmyshow.com ${selectedCity.label} movies`;
    return `site:in.bookmyshow.com ${term} ${selectedCity.label}`;
  }, [searchQuery, selectedCity.label]);

  const portalCards = [
    {
      title: 'Now Showing',
      subtitle: `Active theatres & showtimes in ${selectedCity.label}`,
      href: getBmsCityMoviesUrl(citySlug),
      icon: Film,
      accent: 'var(--mm-accent)',
    },
    {
      title: 'Upcoming in City',
      subtitle: `New releases opening soon in ${selectedCity.label}`,
      href: getBmsCityUpcomingUrl(citySlug),
      icon: Calendar,
      accent: 'var(--mm-accent-2)',
    },
    {
      title: 'Cinemas Near You',
      subtitle: `Browse multiplexes & IMAX halls in ${selectedCity.label}`,
      href: getBmsCityCinemasUrl(citySlug),
      icon: MapPin,
      accent: 'var(--mm-accent)',
    },
    {
      title: 'All India Upcoming',
      subtitle: 'Explore upcoming theatrical releases nationwide',
      href: getBmsGlobalUpcomingUrl(),
      icon: Compass,
      accent: 'var(--mm-accent-2)',
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 pb-20">
      {/* Header & Search */}
      <div
        className="flex flex-col gap-6 border-b pb-8 lg:flex-row lg:items-end lg:justify-between"
        style={{ borderColor: 'var(--mm-border)' }}
      >
        <div className="max-w-2xl">
          <p
            className="text-xs font-medium tracking-[0.14em]"
            style={{ color: 'var(--mm-accent-2)' }}
          >
            BOOKMYSHOW INTEGRATION
          </p>
          <h1
            className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight"
            style={{ color: 'var(--mm-text)' }}
          >
            BookMyShow live releases & booking
          </h1>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--mm-text-muted)' }}>
            Search real releasing films, explore upcoming premieres, and jump straight to official BookMyShow showtimes and cinema listings for {selectedCity.label}.
          </p>
        </div>

        {/* Native form GET opens BookMyShow search safely in a new tab without window.open */}
        <form
          action="https://www.google.com/search"
          method="get"
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full max-w-md flex-col gap-2 sm:flex-row"
        >
          <input type="hidden" name="q" value={googleSiteQuery} />
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--mm-text-subtle)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search movie on BookMyShow (${selectedCity.label})`}
              aria-label="Search movies on BookMyShow"
              className="w-full rounded-md border py-2.5 pl-9 pr-3 text-sm focus:outline-none focus:border-[var(--mm-accent)]"
              style={{
                borderColor: 'var(--mm-border-strong)',
                backgroundColor: 'var(--mm-surface)',
                color: 'var(--mm-text)',
              }}
            />
          </div>
          <button
            type="submit"
            className="mm-btn-primary inline-flex items-center justify-center gap-1.5 rounded-md px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Search BMS
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>

      {/* City Selector Bar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1 rounded-lg border p-1"
          style={{
            borderColor: 'var(--mm-border)',
            backgroundColor: 'var(--mm-surface)',
          }}
        >
          {BMS_CITIES.map((city) => {
            const active = city.slug === citySlug;
            return (
              <button
                key={city.slug}
                type="button"
                onClick={() => setCitySlug(city.slug)}
                className="rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--mm-accent)' : 'transparent',
                  color: active ? 'var(--mm-accent-ink)' : 'var(--mm-text-muted)',
                }}
              >
                {city.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <button
            type="button"
            onClick={() => onOpenLocalTheatres(selectedCity.label)}
            className="font-medium hover:underline cursor-pointer"
            style={{ color: 'var(--mm-accent)' }}
          >
            View {selectedCity.label} on Live Map
          </button>
          <button
            type="button"
            onClick={onBrowseLocalMovies}
            className="font-medium hover:underline cursor-pointer"
            style={{ color: 'var(--mm-accent-2)' }}
          >
            Book in Movie Magic (3D Seats)
          </button>
        </div>
      </div>

      {/* Direct Official BookMyShow Portal Tiles */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {portalCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <Tilt3DCard key={card.title} maxTilt={6} liftPx={4} className="rounded-xl h-full">
              <a
                href={card.href}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  borderColor: 'var(--mm-border)',
                  backgroundColor: 'var(--mm-surface)',
                  animationDelay: `${idx * 45}ms`,
                }}
                className="animate-mm-pop-in flex h-full flex-col justify-between rounded-xl border p-5 transition-colors hover:border-[var(--mm-accent)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border"
                      style={{
                        borderColor: 'var(--mm-border-strong)',
                        backgroundColor: 'var(--mm-bg-deep)',
                        color: card.accent,
                      }}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <ExternalLink
                      className="h-4 w-4 shrink-0"
                      style={{ color: 'var(--mm-text-subtle)' }}
                    />
                  </div>
                  <h2
                    className="mt-4 font-display text-lg font-semibold"
                    style={{ color: 'var(--mm-text)' }}
                  >
                    {card.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--mm-text-muted)' }}>
                    {card.subtitle}
                  </p>
                </div>
                <span
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold"
                  style={{ color: card.accent }}
                >
                  Open on BookMyShow
                  <ExternalLink className="h-3 w-3" />
                </span>
              </a>
            </Tilt3DCard>
          );
        })}
      </div>

      {/* Live Grounded BookMyShow Movie Listings */}
      <LiveBookMyShowSection
        standalone
        citySlug={citySlug}
        onCityChange={setCitySlug}
      />
    </div>
  );
}
