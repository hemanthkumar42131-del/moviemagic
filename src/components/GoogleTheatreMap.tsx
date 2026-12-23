import { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  Crosshair,
  ExternalLink,
  Layers,
  LocateFixed,
  Navigation,
  Route as RouteIcon,
} from 'lucide-react';
import {
  buildGoogleMapsDirectionsUrl,
  formatDistanceMeters,
  formatDurationMillis,
  type GeoCoords,
  type LiveGeoSnapshot,
} from '../lib/geo.ts';
import type { Theatre } from '../types.ts';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

export type RouteTravelMode = 'DRIVING' | 'WALKING' | 'TWO_WHEELER';

export interface LiveRouteSummary {
  distanceMeters: number;
  durationMillis: number;
  travelMode: RouteTravelMode;
}

interface GoogleTheatreMapProps {
  theatres: (Theatre & { distanceKm?: number | null })[];
  activeTheatre: (Theatre & { distanceKm?: number | null }) | null;
  onSelectTheatre?: (theatreId: string) => void;
  liveLocation: LiveGeoSnapshot | null;
  isTrackingLive: boolean;
  followUser: boolean;
  onToggleFollowUser?: () => void;
  onRequestStartTracking?: () => void;
  showRoute?: boolean;
  travelMode?: RouteTravelMode;
  onRouteSummary?: (summary: LiveRouteSummary | null) => void;
  fitAllSignal?: number;
  heightClassName?: string;
  compact?: boolean;
  mapTypeId?: 'roadmap' | 'hybrid' | 'terrain';
}

function isQuotaError(err: unknown): boolean {
  const msg = String((err as { message?: string; status?: string; code?: number })?.message ?? err ?? '');
  const status = String((err as { status?: string })?.status ?? '');
  const code = Number((err as { code?: number })?.code ?? 0);
  return (
    code === 429 ||
    status === 'RESOURCE_EXHAUSTED' ||
    status === 'OVER_QUERY_LIMIT' ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('429')
  );
}

function LiveAccuracyCircle({
  center,
  radiusMeters,
}: {
  center: GeoCoords;
  radiusMeters: number;
}) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);

  const lat = center.lat;
  const lng = center.lng;
  const safeRadius = Math.max(15, Math.min(radiusMeters, 1500));

  useEffect(() => {
    if (!map) return;
    if (!circleRef.current) {
      circleRef.current = new google.maps.Circle({
        map,
        center: { lat, lng },
        radius: safeRadius,
        strokeColor: '#38BDF8',
        strokeOpacity: 0.55,
        strokeWeight: 1.5,
        fillColor: '#38BDF8',
        fillOpacity: 0.14,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter({ lat, lng });
      circleRef.current.setRadius(safeRadius);
      circleRef.current.setMap(map);
    }
  }, [map, lat, lng, safeRadius]);

  useEffect(() => {
    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, []);

  return null;
}

function CameraController({
  theatres,
  activeTheatre,
  liveLocation,
  followUser,
  fitAllSignal,
  showingRoute,
}: {
  theatres: Theatre[];
  activeTheatre: Theatre | null;
  liveLocation: LiveGeoSnapshot | null;
  followUser: boolean;
  fitAllSignal: number;
  showingRoute: boolean;
}) {
  const map = useMap();
  const lastActiveIdRef = useRef<string | null>(null);
  const lastFitSignalRef = useRef<number>(fitAllSignal);
  const hasCenteredOnceRef = useRef(false);

  const activeId = activeTheatre?.id ?? null;
  const activeLat = activeTheatre?.lat ?? null;
  const activeLng = activeTheatre?.lng ?? null;
  const userLat = liveLocation?.coords.lat ?? null;
  const userLng = liveLocation?.coords.lng ?? null;
  const theatreCount = theatres.length;

  useEffect(() => {
    if (!map) return;
    if (followUser && userLat !== null && userLng !== null) {
      map.panTo({ lat: userLat, lng: userLng });
      const currentZoom = map.getZoom() ?? 12;
      if (currentZoom < 14) map.setZoom(14);
      hasCenteredOnceRef.current = true;
    }
  }, [map, followUser, userLat, userLng]);

  useEffect(() => {
    if (!map || showingRoute) return;
    if (fitAllSignal !== lastFitSignalRef.current) {
      lastFitSignalRef.current = fitAllSignal;
      if (theatreCount === 0) return;
      const bounds = new google.maps.LatLngBounds();
      for (const t of theatres) {
        bounds.extend({ lat: t.lat, lng: t.lng });
      }
      if (userLat !== null && userLng !== null) {
        bounds.extend({ lat: userLat, lng: userLng });
      }
      map.fitBounds(bounds, 56);
      hasCenteredOnceRef.current = true;
      return;
    }
  }, [map, fitAllSignal, theatreCount, theatres, userLat, userLng, showingRoute]);

  useEffect(() => {
    if (!map || followUser || showingRoute) return;
    if (activeId && activeLat !== null && activeLng !== null) {
      if (lastActiveIdRef.current !== activeId || !hasCenteredOnceRef.current) {
        lastActiveIdRef.current = activeId;
        hasCenteredOnceRef.current = true;
        map.panTo({ lat: activeLat, lng: activeLng });
        map.setZoom(13);
      }
    }
  }, [map, activeId, activeLat, activeLng, followUser, showingRoute]);

  return null;
}

function LiveRouteLayer({
  origin,
  destination,
  travelMode,
  enabled,
  onRouteSummary,
  onRouteError,
}: {
  origin: GeoCoords | null;
  destination: GeoCoords | null;
  travelMode: RouteTravelMode;
  enabled: boolean;
  onRouteSummary?: (summary: LiveRouteSummary | null) => void;
  onRouteError?: (msg: string | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
  } | null>(null);
  const onSummaryRef = useRef(onRouteSummary);
  const onErrorRef = useRef(onRouteError);

  useEffect(() => {
    onSummaryRef.current = onRouteSummary;
    onErrorRef.current = onRouteError;
  });

  // Quantize origin to ~50m grid so tiny GPS jitter doesn't spam billable Routes API calls
  const originKey =
    origin ? `${origin.lat.toFixed(3)},${origin.lng.toFixed(3)}` : '';
  const destinationKey =
    destination ? `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}` : '';

  useEffect(() => {
    if (!enabled || !originKey || !destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onSummaryRef.current?.(null);
      onErrorRef.current?.(null);
      return;
    }

    if (!routesLib || !map) return;

    const requestKey = `${originKey}->${destinationKey}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const [oLat, oLng] = originKey.split(',').map(Number);
    const [dLat, dLng] = destinationKey.split(',').map(Number);

    let activePromise: ReturnType<typeof google.maps.routes.Route.computeRoutes>;
    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: oLat, lng: oLng },
        destination: { lat: dLat, lng: dLng },
        travelMode: travelMode as unknown as google.maps.TravelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };
      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onErrorRef.current?.(null);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          onSummaryRef.current?.(null);
          onErrorRef.current?.('No route found between your location and this theatre.');
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#38BDF8',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 60);
        }

        onSummaryRef.current?.({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          travelMode,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Error computing live route:', err);
        onSummaryRef.current?.(null);
        onErrorRef.current?.('Unable to load live route right now.');
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, enabled, originKey, destinationKey, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function TheatreAdvancedPin({
  theatre,
  selected,
  infoOpen,
  onSelect,
  onCloseInfo,
  userCoords,
  routeSummary,
}: {
  theatre: Theatre & { distanceKm?: number | null };
  selected: boolean;
  infoOpen: boolean;
  onSelect: () => void;
  onCloseInfo: () => void;
  userCoords: GeoCoords | null;
  routeSummary: LiveRouteSummary | null;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: theatre.lat, lng: theatre.lng }}
        onClick={onSelect}
        title={theatre.name}
        zIndex={selected ? 40 : 10}
      >
        <div className={`mm-gmap-pin ${selected ? 'mm-gmap-pin-active' : ''}`}>
          <span className="mm-gmap-pin-ring" />
          <span className="mm-gmap-pin-core" />
          {selected && (
            <span className="mm-gmap-pin-label whitespace-nowrap">{theatre.area}</span>
          )}
        </div>
      </AdvancedMarker>

      {infoOpen && marker && (
        <InfoWindow
          anchor={marker}
          onCloseClick={onCloseInfo}
          maxWidth={260}
        >
          <div className="p-1 text-[#0B1220]">
            <p className="text-sm font-semibold leading-snug">{theatre.name}</p>
            <p className="mt-1 text-xs text-slate-600">
              {theatre.address} · {theatre.pinCode}
            </p>
            <p className="mt-1 font-mono text-[10px] text-slate-500">
              {theatre.lat.toFixed(4)}° N, {theatre.lng.toFixed(4)}° E
            </p>
            {routeSummary && selected ? (
              <p className="mt-1.5 text-xs font-semibold text-sky-700">
                {formatDistanceMeters(routeSummary.distanceMeters)} ·{' '}
                {formatDurationMillis(routeSummary.durationMillis)} ({routeSummary.travelMode.toLowerCase().replace('_', ' ')})
              </p>
            ) : theatre.distanceKm != null ? (
              <p className="mt-1.5 text-xs font-semibold text-sky-700">
                {theatre.distanceKm.toFixed(1)} km away
              </p>
            ) : null}
            <a
              href={buildGoogleMapsDirectionsUrl(theatre.lat, theatre.lng, theatre.name, userCoords)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
            >
              Open in Google Maps
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function GoogleTheatreMap({
  theatres,
  activeTheatre,
  onSelectTheatre,
  liveLocation,
  isTrackingLive,
  followUser,
  onToggleFollowUser,
  onRequestStartTracking,
  showRoute = false,
  travelMode = 'DRIVING',
  onRouteSummary,
  fitAllSignal = 0,
  heightClassName = 'h-[480px] min-h-[380px]',
  compact = false,
  mapTypeId = 'roadmap',
}: GoogleTheatreMapProps) {
  const [infoTheatreId, setInfoTheatreId] = useState<string | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [localRouteSummary, setLocalRouteSummary] = useState<LiveRouteSummary | null>(null);
  const [activeMapType, setActiveMapType] = useState<'roadmap' | 'hybrid' | 'terrain'>(mapTypeId);

  useEffect(() => {
    setActiveMapType(mapTypeId);
  }, [mapTypeId]);

  const handleSummary = (summary: LiveRouteSummary | null) => {
    setLocalRouteSummary(summary);
    onRouteSummary?.(summary);
  };

  const defaultCenter: GeoCoords = activeTheatre
    ? { lat: activeTheatre.lat, lng: activeTheatre.lng }
    : liveLocation?.coords
    ? liveLocation.coords
    : theatres[0]
    ? { lat: theatres[0].lat, lng: theatres[0].lng }
    : { lat: 17.428, lng: 78.405 };

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-xl border border-[var(--mm-border)] bg-[var(--mm-bg-deep)] p-6 text-center ${heightClassName}`}
      >
        <Navigation className="h-7 w-7 text-[var(--mm-accent)]" />
        <p className="mt-3 text-sm font-semibold text-[var(--mm-text)]">
          Google Maps API key not configured
        </p>
        <p className="mt-1 max-w-sm text-xs text-[var(--mm-text-muted)]">
          Set <span className="font-mono">VITE_GOOGLE_MAPS_API_KEY</span> to enable live interactive Google Maps tracking and in-app route previews.
        </p>
        {activeTheatre && (
          <a
            href={buildGoogleMapsDirectionsUrl(
              activeTheatre.lat,
              activeTheatre.lng,
              activeTheatre.name,
              liveLocation?.coords ?? null
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[var(--mm-accent)] px-4 py-2 text-xs font-semibold text-[var(--mm-accent-ink)]"
          >
            Open in Google Maps
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    );
  }

  const canComputeRoute = Boolean(showRoute && liveLocation && activeTheatre);

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-[var(--mm-border)] bg-[var(--mm-bg-deep)] ${heightClassName}`}>
      <APIProvider
        apiKey={GOOGLE_MAPS_API_KEY}
        libraries={['marker', 'routes']}
        language="en"
        region="IN"
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={defaultCenter}
          defaultZoom={activeTheatre ? 13 : 11}
          mapTypeId={activeMapType}
          colorScheme="DARK"
          gestureHandling="greedy"
          disableDefaultUI={compact}
          streetViewControl={!compact}
          fullscreenControl={!compact}
          mapTypeControl={false}
          className="h-full w-full"
          style={{ width: '100%', height: '100%' }}
        >
          <CameraController
            theatres={theatres}
            activeTheatre={activeTheatre}
            liveLocation={liveLocation}
            followUser={followUser}
            fitAllSignal={fitAllSignal}
            showingRoute={canComputeRoute}
          />

          {liveLocation && (
            <>
              <LiveAccuracyCircle
                center={liveLocation.coords}
                radiusMeters={liveLocation.accuracyMeters ?? 45}
              />
              <AdvancedMarker
                position={liveLocation.coords}
                title="Your live location"
                zIndex={60}
              >
                <div className="mm-gmap-user-pin">
                  <span className="mm-gmap-user-halo" />
                  <span className="mm-gmap-user-core" />
                  {liveLocation.headingDeg !== null && !Number.isNaN(liveLocation.headingDeg) && (
                    <span
                      className="mm-gmap-user-heading"
                      style={{ transform: `rotate(${liveLocation.headingDeg}deg)` }}
                    />
                  )}
                </div>
              </AdvancedMarker>
            </>
          )}

          {theatres.map((theatre) => {
            const selected = activeTheatre?.id === theatre.id;
            return (
              <TheatreAdvancedPin
                key={theatre.id}
                theatre={theatre}
                selected={selected}
                infoOpen={infoTheatreId === theatre.id}
                onSelect={() => {
                  onSelectTheatre?.(theatre.id);
                  setInfoTheatreId(theatre.id);
                }}
                onCloseInfo={() => setInfoTheatreId(null)}
                userCoords={liveLocation?.coords ?? null}
                routeSummary={selected ? localRouteSummary : null}
              />
            );
          })}

          <LiveRouteLayer
            origin={liveLocation?.coords ?? null}
            destination={activeTheatre ? { lat: activeTheatre.lat, lng: activeTheatre.lng } : null}
            travelMode={travelMode}
            enabled={canComputeRoute}
            onRouteSummary={handleSummary}
            onRouteError={setRouteError}
          />
        </GoogleMap>
      </APIProvider>

      {/* Top Overlay: Live Tracking Status & Route Summary */}
      {!compact && (
        <div className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap items-start justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {isTrackingLive && (
              <div className="inline-flex items-center gap-2 rounded-lg border border-sky-400/35 bg-[#050914]/90 px-3 py-1.5 text-xs font-medium text-sky-200 backdrop-blur-md">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-sky-400" />
                </span>
                <span>Live GPS active</span>
                {liveLocation?.accuracyMeters != null && (
                  <span className="font-mono text-[10px] text-sky-300/80 tabular-nums">
                    ±{Math.round(liveLocation.accuracyMeters)}m
                  </span>
                )}
              </div>
            )}

            {localRouteSummary && (
              <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--mm-border-strong)] bg-[#050914]/90 px-3 py-1.5 text-xs text-[var(--mm-text)] backdrop-blur-md">
                <RouteIcon className="h-3.5 w-3.5 text-[var(--mm-accent)]" />
                <span className="font-mono font-semibold tabular-nums text-[var(--mm-accent-2)]">
                  {formatDistanceMeters(localRouteSummary.distanceMeters)}
                </span>
                <span className="text-[var(--mm-text-subtle)]">·</span>
                <span className="tabular-nums">
                  {formatDurationMillis(localRouteSummary.durationMillis)}
                </span>
              </div>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            {/* Map Type Toggle */}
            <div className="inline-flex items-center rounded-lg border border-[var(--mm-border)] bg-[#050914]/88 p-0.5 backdrop-blur-md">
              {(['roadmap', 'hybrid', 'terrain'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setActiveMapType(type)}
                  className="rounded-md px-2 py-1 text-[11px] font-medium capitalize transition-colors cursor-pointer"
                  style={{
                    backgroundColor: activeMapType === type ? 'var(--mm-accent)' : 'transparent',
                    color: activeMapType === type ? 'var(--mm-accent-ink)' : 'var(--mm-text-muted)',
                  }}
                >
                  {type === 'roadmap' ? 'Map' : type === 'hybrid' ? 'Sat' : 'Terrain'}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Right Quick Map Actions */}
      <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-2">
        {onToggleFollowUser && liveLocation && (
          <button
            type="button"
            onClick={onToggleFollowUser}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium backdrop-blur-md transition-colors cursor-pointer"
            style={{
              borderColor: followUser ? 'var(--mm-accent)' : 'var(--mm-border)',
              backgroundColor: followUser ? 'rgba(56, 189, 248, 0.22)' : 'rgba(5, 9, 20, 0.88)',
              color: followUser ? '#E0F2FE' : 'var(--mm-text-muted)',
            }}
          >
            {followUser ? <Crosshair className="h-3.5 w-3.5" /> : <Compass className="h-3.5 w-3.5" />}
            {followUser ? 'Following You' : 'Follow Me'}
          </button>
        )}
        {!liveLocation && onRequestStartTracking && !compact && (
          <button
            type="button"
            onClick={onRequestStartTracking}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--mm-border)] bg-[#050914]/90 px-3 py-1.5 text-xs font-medium text-[var(--mm-text)] backdrop-blur-md hover:border-[var(--mm-accent)] cursor-pointer"
          >
            <LocateFixed className="h-3.5 w-3.5 text-[var(--mm-accent)]" />
            Track My Location
          </button>
        )}
        {compact && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--mm-border)] bg-[#050914]/85 px-2.5 py-1 text-[11px] text-[var(--mm-text-muted)] backdrop-blur-md">
            <Layers className="h-3 w-3 text-[var(--mm-accent)]" />
            Google Maps Live View
          </span>
        )}
      </div>

      {routeError && (
        <div className="absolute bottom-14 left-3 right-3 max-w-sm rounded-lg border border-amber-400/35 bg-[#120D05]/92 px-3 py-2 text-xs text-amber-200 backdrop-blur-md">
          {routeError}
        </div>
      )}
    </div>
  );
}
