import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from './lib/api.ts';
import type { LiveGeoSnapshot } from './lib/geo.ts';
import type {
  AIRecommendation,
  Booking,
  Coupon,
  FoodItem,
  Movie,
  PaymentConfigStatus,
  Showtime,
  Theatre,
  UserPublic,
  ViewRoute,
} from './types.ts';
import { Navbar } from './components/Navbar.tsx';
import { LoginPage } from './components/LoginPage.tsx';
import { ThemeDock, type CinemaTheme, type ColorMode } from './components/ThemeDock.tsx';
import { MotionModelDock, type MotionModel } from './components/MotionModelDock.tsx';
import { ScrollProgressRail } from './components/ScrollProgressRail.tsx';
import { CinemaIntro } from './components/CinemaIntro.tsx';
import { CursorSpotlight } from './components/CursorSpotlight.tsx';
import { HomeView } from './components/HomeView.tsx';
import { TheatresView } from './components/TheatresView.tsx';
import { BookMyShowView } from './components/BookMyShowView.tsx';
import { TicketsView } from './components/TicketsView.tsx';
import { OffersView } from './components/OffersView.tsx';
import { MovieDetailModal } from './components/MovieDetailModal.tsx';
import { BookingFlowView } from './components/BookingFlowView.tsx';
import { TicketView } from './components/TicketView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { AdminView } from './components/AdminView.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { AIChatWidget } from './components/AIChatWidget.tsx';

const DEFAULT_PAYMENT_CONFIG: PaymentConfigStatus = {
  liveGatewayConfigured: false,
  providerName: 'Sandbox Verification',
  notificationsConfigured: false,
  notificationProvider: 'Local Ticket Preview',
};

const THEME_STORAGE_KEY = 'mm-cinema-theme';
const COLOR_MODE_STORAGE_KEY = 'mm-color-mode';
const MOTION_MODEL_STORAGE_KEY = 'mm-motion-model';
const INTRO_SEEN_KEY = 'mm-intro-seen-v1';

function loadInitialMotion(): MotionModel {
  try {
    const saved = localStorage.getItem(MOTION_MODEL_STORAGE_KEY);
    if (saved === 'iris' || saved === 'curtain' || saved === 'glide' || saved === 'minimal') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'iris';
}

function loadInitialTheme(): CinemaTheme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'royal' || saved === 'sapphire' || saved === 'emerald' || saved === 'coral') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'royal';
}

function loadInitialColorMode(): ColorMode {
  try {
    const saved = localStorage.getItem(COLOR_MODE_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

function loadShouldShowIntro(): boolean {
  try {
    return localStorage.getItem(INTRO_SEEN_KEY) !== '1';
  } catch {
    return true;
  }
}

const VIEW_ORDER: Record<ViewRoute, number> = {
  home: 0,
  theatres: 1,
  bookmyshow: 2,
  tickets: 3,
  offers: 4,
  dashboard: 5,
  admin: 6,
  booking: 7,
  ticket: 8,
};

const VIEW_ANIMATION: Record<ViewRoute, string> = {
  home: 'animate-mm-enter-home',
  theatres: 'animate-mm-enter-theatres',
  bookmyshow: 'animate-mm-enter-offers',
  tickets: 'animate-mm-enter-tickets',
  offers: 'animate-mm-enter-offers',
  dashboard: 'animate-mm-enter-dashboard',
  admin: 'animate-mm-enter-admin',
  booking: 'animate-mm-enter-booking',
  ticket: 'animate-mm-view',
};

const VIEW_LABELS: Record<ViewRoute, string> = {
  home: 'Now Showing',
  theatres: 'Live Theatre Map',
  bookmyshow: 'BookMyShow Hub',
  tickets: 'My Booking Tickets',
  offers: 'Offers & Coupons',
  dashboard: 'Member Dashboard',
  admin: 'Admin Console',
  booking: 'Select Your Seats',
  ticket: 'Digital QR Ticket',
};

export default function App() {
  const [theme, setTheme] = useState<CinemaTheme>(loadInitialTheme);
  const [colorMode, setColorMode] = useState<ColorMode>(loadInitialColorMode);
  const [motionModel, setMotionModel] = useState<MotionModel>(loadInitialMotion);
  const [showIntro, setShowIntro] = useState<boolean>(loadShouldShowIntro);
  // First interface after the signature intro is the dedicated Login Page.
  const [enteredApp, setEnteredApp] = useState(false);

  const [activeView, setActiveView] = useState<ViewRoute>('home');
  const [navDirection, setNavDirection] = useState<'forward' | 'backward'>('forward');
  const [routeSweepKey, setRouteSweepKey] = useState(0);
  const [pageWipe, setPageWipe] = useState<{ key: number; label: string; dir: 'forward' | 'backward' } | null>(null);
  const [curtainKey, setCurtainKey] = useState(0);
  const [showCurtain, setShowCurtain] = useState(false);
  const [selectedCityForMap, setSelectedCityForMap] = useState<string>('All');
  const [selectedTheatreIdForMap, setSelectedTheatreIdForMap] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const activeViewRef = useRef<ViewRoute>(activeView);
  const wipeTimersRef = useRef<number[]>([]);

  useEffect(() => {
    activeViewRef.current = activeView;
  }, [activeView]);

  useEffect(() => {
    return () => {
      wipeTimersRef.current.forEach((id) => window.clearTimeout(id));
      wipeTimersRef.current = [];
    };
  }, []);

  const navigateWithTransition = useCallback((nextView: ViewRoute) => {
    const prev = activeViewRef.current;
    if (prev === nextView) return;
    wipeTimersRef.current.forEach((id) => window.clearTimeout(id));
    wipeTimersRef.current = [];
    const dir = VIEW_ORDER[nextView] >= VIEW_ORDER[prev] ? 'forward' : 'backward';
    const wipeId = Date.now();
    setNavDirection(dir);
    setRouteSweepKey((k) => k + 1);
    setPageWipe({ key: wipeId, label: VIEW_LABELS[nextView], dir });
    const swapTimer = window.setTimeout(() => {
      activeViewRef.current = nextView;
      setActiveView(nextView);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }, 240);
    const clearTimer = window.setTimeout(() => {
      setPageWipe((curr) => (curr?.key === wipeId ? null : curr));
    }, 660);
    wipeTimersRef.current = [swapTimer, clearTimer];
  }, []);

  const openTheatresAtCity = useCallback(
    (city?: string, theatreId?: string | null) => {
      setSelectedCityForMap(city || 'All');
      setSelectedTheatreIdForMap(theatreId ?? null);
      navigateWithTransition('theatres');
    },
    [navigateWithTransition]
  );

  const triggerCurtainTransition = useCallback((callback: () => void) => {
    setShowCurtain(true);
    setCurtainKey((k) => k + 1);
    window.setTimeout(() => {
      callback();
      setRouteSweepKey((k) => k + 1);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }, 220);
    window.setTimeout(() => {
      setShowCurtain(false);
    }, 620);
  }, []);
  const [movies, setMovies] = useState<Movie[]>([]);
  const [theatres, setTheatres] = useState<Theatre[]>([]);
  const [showtimes, setShowtimes] = useState<(Showtime & { lockedSeatIds?: string[] })[]>([]);
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfigStatus>(DEFAULT_PAYMENT_CONFIG);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Auth bearer token stays strictly in JS/React memory (never localStorage/sessionStorage).
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserPublic | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMessage, setAuthMessage] = useState<string | undefined>(undefined);

  // Selection / booking flow state
  const [selectedMovieId, setSelectedMovieId] = useState<string | null>(null);
  const [preselectedTheatreId, setPreselectedTheatreId] = useState<string | null>(null);
  const [activeBookingContext, setActiveBookingContext] = useState<{
    movie: Movie;
    theatre: Theatre;
    showtime: Showtime & { lockedSeatIds?: string[] };
  } | null>(null);
  const [activeTicket, setActiveTicket] = useState<Booking | null>(null);

  // AI recommendations state
  const [recommendations, setRecommendations] = useState<AIRecommendation[]>([]);
  const [recsLoading, setRecsLoading] = useState(false);
  const [recsError, setRecsError] = useState<string | null>(null);

  // Live Geolocation tracking state (started only on explicit user click)
  const [liveLocation, setLiveLocation] = useState<LiveGeoSnapshot | null>(null);
  const [isTrackingLive, setIsTrackingLive] = useState(false);
  const [locationLabel, setLocationLabel] = useState<string | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(colorMode);
    try {
      localStorage.setItem(COLOR_MODE_STORAGE_KEY, colorMode);
    } catch {
      // ignore storage errors
    }
  }, [colorMode]);

  useEffect(() => {
    document.documentElement.setAttribute('data-motion', motionModel);
    try {
      localStorage.setItem(MOTION_MODEL_STORAGE_KEY, motionModel);
    } catch {
      // ignore storage errors
    }
  }, [motionModel]);

  const dismissIntro = useCallback(() => {
    setShowIntro(false);
    try {
      localStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogError(null);
    try {
      const [mRes, tRes, sRes, fRes, cRes, cfgRes] = await Promise.all([
        apiRequest<{ movies: Movie[] }>('/api/movies'),
        apiRequest<{ theatres: Theatre[] }>('/api/theatres'),
        apiRequest<{ showtimes: (Showtime & { lockedSeatIds?: string[] })[] }>('/api/showtimes'),
        apiRequest<{ foods: FoodItem[] }>('/api/foods'),
        apiRequest<{ coupons: Coupon[] }>('/api/coupons'),
        apiRequest<PaymentConfigStatus>('/api/config/status'),
      ]);
      setMovies(mRes.movies);
      setTheatres(tRes.theatres);
      setShowtimes(sRes.showtimes);
      setFoods(fRes.foods);
      setCoupons(cRes.coupons);
      setPaymentConfig(cfgRes);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to load cinema catalog.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const refreshShowtimes = useCallback(async () => {
    try {
      const sRes = await apiRequest<{ showtimes: (Showtime & { lockedSeatIds?: string[] })[] }>(
        '/api/showtimes'
      );
      setShowtimes(sRes.showtimes);
    } catch {
      // Keep current snapshot on transient error
    }
  }, []);

  const fetchRecommendations = useCallback(
    async (authToken: string | null, profile: UserPublic | null) => {
      setRecsLoading(true);
      setRecsError(null);
      try {
        const res = await apiRequest<{ recommendations: AIRecommendation[] }>(
          '/api/ai/recommendations',
          {
            method: 'POST',
            token: authToken,
            body: {
              preferredLanguages: profile?.preferredLanguages || [
                'Telugu',
                'Hindi',
                'Tamil',
                'Malayalam',
                'English',
              ],
              favouriteGenres: profile?.favouriteGenres || ['Sci-Fi', 'Thriller', 'Drama'],
            },
          }
        );
        const seen = new Set<string>();
        const unique = (res.recommendations || []).filter((r) => {
          if (!r?.movieId || seen.has(r.movieId)) return false;
          seen.add(r.movieId);
          return true;
        });
        setRecommendations(unique);
      } catch (err) {
        setRecsError(err instanceof Error ? err.message : 'Could not load AI recommendations.');
      } finally {
        setRecsLoading(false);
      }
    },
    []
  );

  const autoFetchedRecsRef = useRef(false);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (enteredApp && !autoFetchedRecsRef.current) {
      autoFetchedRecsRef.current = true;
      fetchRecommendations(token, user);
    }
  }, [enteredApp, token, user, fetchRecommendations]);

  const handleStopLiveTracking = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsTrackingLive(false);
    setLocationLoading(false);
  }, []);

  const handleStartLiveTracking = useCallback(() => {
    setLocationError(null);
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser. Search by city or PIN code instead.');
      return;
    }
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setLocationLoading(true);
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const snapshot: LiveGeoSnapshot = {
          coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
          accuracyMeters: typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : null,
          headingDeg: typeof pos.coords.heading === 'number' ? pos.coords.heading : null,
          speedMps: typeof pos.coords.speed === 'number' ? pos.coords.speed : null,
          updatedAt: pos.timestamp || Date.now(),
        };
        setLiveLocation(snapshot);
        setLocationLabel(
          `your live location (${snapshot.coords.lat.toFixed(4)}, ${snapshot.coords.lng.toFixed(4)})`
        );
        setIsTrackingLive(true);
        setLocationLoading(false);
      },
      (err) => {
        setLocationLoading(false);
        setIsTrackingLive(false);
        setLocationError(
          err.code === err.PERMISSION_DENIED
            ? 'Location access was declined. You can still search theatres by city, area, or PIN code.'
            : 'Unable to determine your live location right now. Try searching by city or PIN code.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 }
    );
    watchIdRef.current = id;
  }, []);

  const handleAuthenticated = (newToken: string, newUser: UserPublic) => {
    setToken(newToken);
    setUser(newUser);
    setAuthMessage(undefined);
    const target: ViewRoute = newUser.role === 'admin' ? 'admin' : 'home';
    if (!enteredApp) {
      triggerCurtainTransition(() => {
        setEnteredApp(true);
        setNavDirection('forward');
        setActiveView(target);
      });
    } else {
      navigateWithTransition(target);
    }
    fetchRecommendations(newToken, newUser);
  };

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    triggerCurtainTransition(() => {
      setToken(null);
      setUser(null);
      setActiveView('home');
      setEnteredApp(false);
    });
  };

  const handleRequireAuth = (message: string) => {
    setAuthMessage(message);
    setAuthModalOpen(true);
  };

  const handleToggleFavourite = async (movieId: string) => {
    if (!token || !user) {
      handleRequireAuth('Sign in to save favourite movies.');
      return;
    }
    if (user.role === 'admin' && user.id === 'admin-root') {
      handleRequireAuth('Sign in with a member account to save favourites.');
      return;
    }
    try {
      const res = await apiRequest<{ favouriteMovieIds: string[] }>(
        `/api/user/favourites/${movieId}`,
        { method: 'POST', token }
      );
      setUser({ ...user, favouriteMovieIds: res.favouriteMovieIds });
    } catch {
      // ignore transient error
    }
  };

  const handleMovieRatingUpdated = (movieId: string, rating: number, ratingCount: number) => {
    setMovies((prev) =>
      prev.map((m) => (m.id === movieId ? { ...m, rating, ratingCount } : m))
    );
  };

  const handleSelectMovie = (movie: Movie, theatreId?: string) => {
    setPreselectedTheatreId(theatreId || null);
    setSelectedMovieId(movie.id);
  };

  const handleSelectShowtime = (
    movie: Movie,
    theatre: Theatre,
    showtime: Showtime & { lockedSeatIds?: string[] }
  ) => {
    setSelectedMovieId(null);
    setActiveBookingContext({ movie, theatre, showtime });
    navigateWithTransition('booking');
  };

  const handleBookingConfirmed = (booking: Booking) => {
    setActiveTicket(booking);
    setActiveBookingContext(null);
    navigateWithTransition('ticket');
  };

  const selectedMovie = movies.find((m) => m.id === selectedMovieId) || null;

  return (
    <div
      className="relative min-h-screen flex flex-col transition-colors duration-500"
      style={{ backgroundColor: 'var(--mm-bg)', color: 'var(--mm-text)' }}
    >
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Signature Master Opening Intro (first visit or manual replay) */}
      {showIntro && <CinemaIntro onEnter={dismissIntro} />}

      {/* Optical scroll progress rail & desktop cursor spotlight */}
      {enteredApp && <ScrollProgressRail />}
      <CursorSpotlight />

      {/* Animated Ambient Theme Beams + Moving Light Streaks */}
      <div className="mm-ambient-stage" aria-hidden="true">
        <div className="mm-beam mm-beam-1" />
        <div className="mm-beam mm-beam-2" />
        <div className="mm-beam mm-beam-3" />
        <div className="mm-light-streak mm-light-streak-1" />
        <div className="mm-light-streak mm-light-streak-2" />
      </div>

      {/* Cinema Top Progress Sweep on Page Change */}
      {routeSweepKey > 0 && <div key={routeSweepKey} className="mm-route-sweep" aria-hidden="true" />}

      {/* Moving Page Wipe Transition Overlay */}
      {pageWipe && (
        <div
          key={pageWipe.key}
          aria-hidden="true"
          className={`mm-page-wipe ${
            pageWipe.dir === 'forward' ? 'mm-page-wipe-forward' : 'mm-page-wipe-backward'
          }`}
        >
          <span
            className="mm-page-wipe-label font-display text-3xl sm:text-5xl font-semibold tracking-[0.06em]"
            style={{ color: 'var(--mm-text)' }}
          >
            {pageWipe.label}
          </span>
        </div>
      )}

      {/* Curtain Wipe Overlay for Login <-> App transitions */}
      {showCurtain && <div key={curtainKey} className="mm-curtain-overlay" aria-hidden="true" />}

      {!enteredApp ? (
        <div key="login-stage" className="relative z-10 flex-1 animate-mm-view">
          <LoginPage
            movies={movies}
            theme={theme}
            onThemeChange={setTheme}
            colorMode={colorMode}
            onColorModeChange={setColorMode}
            onReplayIntro={() => setShowIntro(true)}
            onAuthenticated={handleAuthenticated}
            onContinueAsGuest={() => {
              triggerCurtainTransition(() => {
                setEnteredApp(true);
                setNavDirection('forward');
                setActiveView('home');
              });
            }}
            onOpenAdmin={() => {
              triggerCurtainTransition(() => {
                setEnteredApp(true);
                setNavDirection('forward');
                setActiveView('admin');
              });
            }}
          />
        </div>
      ) : (
        <div className="relative z-10 flex min-h-screen flex-col">
          <Navbar
            activeView={activeView}
            onNavigate={navigateWithTransition}
            user={user}
            onOpenAuth={() => {
              setAuthMessage(undefined);
              setAuthModalOpen(true);
            }}
          />

          <div className="mm-perspective-stage flex-1">
          <main
            key={activeView}
            className={`min-h-[60vh] ${VIEW_ANIMATION[activeView] || (navDirection === 'forward' ? 'animate-mm-page-forward' : 'animate-mm-page-backward')}`}
          >
            {catalogLoading ? (
              <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
                <div
                  className="h-8 w-56 animate-pulse rounded"
                  style={{ backgroundColor: 'var(--mm-surface-elevated)' }}
                />
                <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4 lg:grid-cols-5">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="aspect-[3/4] animate-pulse rounded-lg"
                      style={{ backgroundColor: 'var(--mm-surface)' }}
                    />
                  ))}
                </div>
              </div>
            ) : catalogError ? (
              <div className="mx-auto max-w-xl px-4 py-20 text-center">
                <h1 className="font-display text-2xl font-semibold">
                  Unable to load screenings
                </h1>
                <p className="mt-2 text-sm" style={{ color: 'var(--mm-text-muted)' }}>
                  {catalogError}
                </p>
                <button
                  type="button"
                  onClick={loadCatalog}
                  className="mm-btn-primary mt-5 rounded-md px-5 py-2 text-xs font-semibold cursor-pointer"
                >
                  Retry
                </button>
              </div>
            ) : activeView === 'home' ? (
              <HomeView
                movies={movies}
                theatres={theatres}
                coupons={coupons}
                user={user}
                token={token}
                recommendations={recommendations}
                recsLoading={recsLoading}
                recsError={recsError}
                onRefreshRecs={() => fetchRecommendations(token, user)}
                onSelectMovie={(m) => handleSelectMovie(m)}
                onToggleFavourite={handleToggleFavourite}
                onOpenTheatres={openTheatresAtCity}
                onOpenOffers={() => navigateWithTransition('offers')}
                onRequireAuth={handleRequireAuth}
              />
            ) : activeView === 'theatres' ? (
              <TheatresView
                theatres={theatres}
                movies={movies}
                showtimes={showtimes}
                initialCity={selectedCityForMap}
                initialTheatreId={selectedTheatreIdForMap}
                liveLocation={liveLocation}
                isTrackingLive={isTrackingLive}
                locationLabel={locationLabel}
                onStartLiveTracking={handleStartLiveTracking}
                onStopLiveTracking={handleStopLiveTracking}
                locationLoading={locationLoading}
                locationError={locationError}
                onSelectShowtime={handleSelectShowtime}
                onSelectMovie={(m, thId) => handleSelectMovie(m, thId)}
              />
            ) : activeView === 'bookmyshow' ? (
              <BookMyShowView
                onBrowseLocalMovies={() => navigateWithTransition('home')}
                onOpenLocalTheatres={(city) => openTheatresAtCity(city)}
              />
            ) : activeView === 'tickets' ? (
              <TicketsView
                user={user}
                token={token}
                movies={movies}
                theatres={theatres}
                recentTicket={activeTicket}
                liveLocation={liveLocation}
                onOpenAuth={() => {
                  setAuthMessage('Sign in to view all your booked tickets and QR passes.');
                  setAuthModalOpen(true);
                }}
                onBrowseMovies={() => navigateWithTransition('home')}
                onViewTicket={(booking) => {
                  setActiveTicket(booking);
                  navigateWithTransition('ticket');
                }}
                onOpenLiveRoute={(theatreId, city) => openTheatresAtCity(city, theatreId)}
                onOpenDashboard={() => navigateWithTransition('dashboard')}
                onRefreshShowtimes={refreshShowtimes}
              />
            ) : activeView === 'offers' ? (
              <OffersView coupons={coupons} onBrowseMovies={() => navigateWithTransition('home')} />
            ) : activeView === 'booking' && activeBookingContext ? (
              <BookingFlowView
                movie={activeBookingContext.movie}
                theatre={activeBookingContext.theatre}
                showtime={
                  showtimes.find((s) => s.id === activeBookingContext.showtime.id) ||
                  activeBookingContext.showtime
                }
                foods={foods}
                coupons={coupons}
                paymentConfig={paymentConfig}
                user={user}
                token={token}
                onBack={() => navigateWithTransition('home')}
                onRequireAuth={handleRequireAuth}
                onBookingConfirmed={handleBookingConfirmed}
                onRefreshShowtimes={refreshShowtimes}
              />
            ) : activeView === 'ticket' && activeTicket ? (
              <TicketView
                booking={activeTicket}
                theatre={theatres.find((t) => t.id === activeTicket.theatreId)}
                liveLocation={liveLocation}
                isTrackingLive={isTrackingLive}
                onStartLiveTracking={handleStartLiveTracking}
                onGoTickets={() => navigateWithTransition('tickets')}
                onGoDashboard={() => navigateWithTransition('dashboard')}
                onGoHome={() => navigateWithTransition('home')}
              />
            ) : activeView === 'dashboard' ? (
              <DashboardView
                user={user}
                token={token}
                movies={movies}
                onOpenAuth={() => setAuthModalOpen(true)}
                onLogout={handleLogout}
                onProfileUpdated={(updated) => {
                  setUser(updated);
                  fetchRecommendations(token, updated);
                }}
                onViewTicket={(booking) => {
                  setActiveTicket(booking);
                  navigateWithTransition('ticket');
                }}
                onSelectMovie={(m) => handleSelectMovie(m)}
                onToggleFavourite={handleToggleFavourite}
                onRefreshShowtimes={refreshShowtimes}
                onOpenAllTickets={() => navigateWithTransition('tickets')}
              />
            ) : activeView === 'admin' ? (
              <AdminView
                token={token}
                user={user}
                movies={movies}
                theatres={theatres}
                showtimes={showtimes}
                coupons={coupons}
                onAdminAuthenticated={handleAuthenticated}
                onCatalogChanged={loadCatalog}
              />
            ) : null}
          </main>
          </div>

          <footer
            className="border-t backdrop-blur-sm transition-colors duration-500 print:hidden"
            style={{
              borderColor: 'var(--mm-border)',
              backgroundColor: 'var(--mm-bg-deep)',
            }}
          >
            <div
              className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-7 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8"
              style={{ color: 'var(--mm-text-muted)' }}
            >
              <div>
                <span className="font-display text-sm font-semibold" style={{ color: 'var(--mm-text)' }}>
                  Movie Magic
                </span>
                <span className="mx-2">·</span>
                <span>Telugu, Hindi, Tamil, Malayalam & English Cinema</span>
              </div>

              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <MotionModelDock motion={motionModel} onChange={setMotionModel} />
                <ThemeDock
                  theme={theme}
                  onChange={setTheme}
                  colorMode={colorMode}
                  onColorModeChange={setColorMode}
                />
                <button
                  type="button"
                  onClick={() => setShowIntro(true)}
                  className="hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  style={{ color: 'var(--mm-accent)' }}
                >
                  Replay Intro
                </button>
                {!user && (
                  <button
                    type="button"
                    onClick={() => triggerCurtainTransition(() => setEnteredApp(false))}
                    className="hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    style={{ color: 'var(--mm-accent-2)' }}
                  >
                    Login Page
                  </button>
                )}
              </div>
            </div>
          </footer>

          <MovieDetailModal
            movie={selectedMovie}
            theatres={theatres}
            showtimes={showtimes}
            userCoords={liveLocation?.coords ?? null}
            user={user}
            token={token}
            preselectedTheatreId={preselectedTheatreId}
            onClose={() => {
              setSelectedMovieId(null);
              setPreselectedTheatreId(null);
            }}
            onSelectShowtime={handleSelectShowtime}
            onToggleFavourite={handleToggleFavourite}
            onRequireAuth={handleRequireAuth}
            onMovieRatingUpdated={handleMovieRatingUpdated}
          />

          <AuthModal
            open={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            onAuthenticated={handleAuthenticated}
            contextMessage={authMessage}
          />

          <AIChatWidget movies={movies} onSelectMovie={(m) => handleSelectMovie(m)} />
        </div>
      )}
    </div>
  );
}
