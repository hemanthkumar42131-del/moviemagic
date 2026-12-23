import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Film, Lock, ShieldCheck } from 'lucide-react';
import { HERO_BANNER_URL } from '../data/seed.ts';
import { apiRequest } from '../lib/api.ts';
import type { Movie, MovieLanguage, UserPublic } from '../types.ts';
import { MoviePoster } from './MoviePoster.tsx';
import { ThemeDock, type CinemaTheme, type ColorMode } from './ThemeDock.tsx';

const ALL_LANGUAGES: MovieLanguage[] = ['Telugu', 'Hindi', 'Tamil', 'Malayalam', 'English'];
const ALL_GENRES = ['Action', 'Sci-Fi', 'Thriller', 'Drama', 'Mystery', 'Crime', 'Historical', 'Romance'];

const MOTES = [
  { left: '12%', top: '76%', size: 3, dur: '10s', delay: '0s' },
  { left: '28%', top: '64%', size: 4, dur: '12s', delay: '1.5s' },
  { left: '46%', top: '82%', size: 3, dur: '9s', delay: '0.8s' },
  { left: '62%', top: '70%', size: 5, dur: '13s', delay: '2.2s' },
  { left: '78%', top: '78%', size: 3, dur: '11s', delay: '0.4s' },
  { left: '86%', top: '58%', size: 4, dur: '14s', delay: '3s' },
];

interface LoginPageProps {
  movies: Movie[];
  theme: CinemaTheme;
  onThemeChange: (theme: CinemaTheme) => void;
  colorMode: ColorMode;
  onColorModeChange: (mode: ColorMode) => void;
  onReplayIntro: () => void;
  onAuthenticated: (token: string, user: UserPublic) => void;
  onContinueAsGuest: () => void;
  onOpenAdmin: () => void;
}

export function LoginPage({
  movies,
  theme,
  onThemeChange,
  colorMode,
  onColorModeChange,
  onReplayIntro,
  onAuthenticated,
  onContinueAsGuest,
  onOpenAdmin,
}: LoginPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [preferredLanguages, setPreferredLanguages] = useState<MovieLanguage[]>([
    'Telugu',
    'Hindi',
    'English',
  ]);
  const [favouriteGenres, setFavouriteGenres] = useState<string[]>(['Sci-Fi', 'Thriller']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showcaseMovies = movies.slice(0, 3);

  const toggleLanguage = (lang: MovieLanguage) => {
    setPreferredLanguages((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  };

  const toggleGenre = (genre: string) => {
    setFavouriteGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { name, email, phone, password, preferredLanguages, favouriteGenres };
      const res = await apiRequest<{ token: string; user: UserPublic }>(endpoint, {
        method: 'POST',
        body: payload,
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between overflow-hidden">
      {/* Animated cinema backdrop */}
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <img
          src={HERO_BANNER_URL}
          alt=""
          referrerPolicy="no-referrer"
          className="animate-mm-ken-burns h-full w-full object-cover object-center opacity-28"
        />
        <div
          className="absolute inset-0 transition-colors duration-700"
          style={{
            background:
              'radial-gradient(ellipse at 25% 30%, transparent 0%, var(--mm-bg) 72%), linear-gradient(125deg, rgba(4,6,11,0.55) 0%, var(--mm-bg) 82%)',
          }}
        />
        {/* Floating projector dust motes */}
        {MOTES.map((m, i) => (
          <span
            key={i}
            className="animate-mm-mote absolute rounded-full"
            style={{
              left: m.left,
              top: m.top,
              width: m.size,
              height: m.size,
              backgroundColor: 'var(--mm-accent-2)',
              opacity: 0.45,
              ['--mote-dur' as string]: m.dur,
              ['--mote-delay' as string]: m.delay,
            }}
          />
        ))}
      </div>

      {/* Slim Top Header */}
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <Film className="h-5 w-5" style={{ color: 'var(--mm-accent)' }} />
          <span className="font-display text-xl font-bold tracking-tight" style={{ color: 'var(--mm-text)' }}>
            Movie Magic
          </span>
        </div>

        <ThemeDock
          theme={theme}
          onChange={onThemeChange}
          colorMode={colorMode}
          onColorModeChange={onColorModeChange}
        />
      </header>

      {/* Main Split Login Stage */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-center gap-12 px-5 py-8 sm:px-8 lg:grid-cols-[1.15fr_440px] lg:gap-16">
        {/* Left: Cinema Showcase & Animated Posters */}
        <section className="hidden lg:flex flex-col gap-8 animate-mm-fade-up">
          <div>
            <p
              className="text-xs font-medium tracking-[0.16em]"
              style={{ color: 'var(--mm-accent-2)' }}
            >
              Telugu · Hindi · Tamil · Malayalam · English
            </p>
            <h1
              className="mt-3 font-display text-5xl xl:text-6xl font-semibold leading-[1.08] tracking-tight"
              style={{ color: 'var(--mm-text)' }}
            >
              Every premiere, perfectly seated
            </h1>
            <p
              className="mt-4 max-w-lg text-base leading-relaxed"
              style={{ color: 'var(--mm-text-muted)' }}
            >
              Sign in to unlock personalised film picks, live theatre maps, smart centre-seat suggestions, pre-ordered snacks, and verified QR tickets.
            </p>
          </div>

          {showcaseMovies.length > 0 && (
            <div className="grid max-w-xl grid-cols-3 gap-4">
              {showcaseMovies.map((movie, idx) => (
                <div
                  key={movie.id}
                  className="animate-mm-reel overflow-hidden rounded-xl border shadow-2xl"
                  style={{
                    borderColor: 'var(--mm-border)',
                    animationDelay: `${idx * 1.1}s`,
                    marginTop: idx === 1 ? '-18px' : '0px',
                  }}
                >
                  <MoviePoster movie={movie} showTitleOverlay />
                </div>
              ))}
            </div>
          )}

          <div
            className="flex items-center gap-6 text-xs"
            style={{ color: 'var(--mm-text-muted)' }}
          >
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" style={{ color: 'var(--mm-accent)' }} />
              Atomic seat locking
            </span>
            <span className="inline-flex items-center gap-2">
              <Lock className="h-4 w-4" style={{ color: 'var(--mm-accent-2)' }} />
              Verified QR tickets
            </span>
          </div>
        </section>

        {/* Right: Animated Login / Register Card */}
        <section
          className="animate-mm-scale-in w-full max-w-md mx-auto rounded-2xl border p-6 sm:p-8 shadow-2xl backdrop-blur-xl transition-colors duration-500"
          style={{
            backgroundColor: 'var(--mm-surface-glass)',
            borderColor: 'var(--mm-border)',
          }}
        >
          <div className="lg:hidden mb-5">
            <p className="text-xs font-medium" style={{ color: 'var(--mm-accent-2)' }}>
              Telugu · Hindi · Tamil · Malayalam · English
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold" style={{ color: 'var(--mm-text)' }}>
              Welcome to Movie Magic
            </h1>
          </div>

          <h2 className="font-display text-2xl font-semibold" style={{ color: 'var(--mm-text)' }}>
            {mode === 'login' ? 'Sign in to continue' : 'Create your account'}
          </h2>
          <p className="mt-1.5 text-sm" style={{ color: 'var(--mm-text-muted)' }}>
            {mode === 'login'
              ? 'Access your bookings, saved favourites, and AI picks.'
              : 'Personalise your languages and genres in seconds.'}
          </p>

          {/* Animated Mode Toggle */}
          <div
            className="mt-5 grid grid-cols-2 rounded-lg p-1"
            style={{ backgroundColor: 'var(--mm-bg-deep)' }}
          >
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className="rounded-md py-2 text-xs font-semibold transition-all duration-250 cursor-pointer"
              style={{
                backgroundColor: mode === 'login' ? 'var(--mm-surface-elevated)' : 'transparent',
                color: mode === 'login' ? 'var(--mm-text)' : 'var(--mm-text-muted)',
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className="rounded-md py-2 text-xs font-semibold transition-all duration-250 cursor-pointer"
              style={{
                backgroundColor: mode === 'register' ? 'var(--mm-surface-elevated)' : 'transparent',
                color: mode === 'register' ? 'var(--mm-text)' : 'var(--mm-text-muted)',
              }}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div className="space-y-4 animate-mm-fade-up">
                <div>
                  <label className="block text-xs font-medium" style={{ color: 'var(--mm-text-muted)' }}>
                    Full name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Rohan Verma"
                    className="mt-1.5 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:outline-none transition-colors"
                    style={{
                      backgroundColor: 'var(--mm-bg-deep)',
                      borderColor: 'var(--mm-border)',
                      color: 'var(--mm-text)',
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium" style={{ color: 'var(--mm-text-muted)' }}>
                    Mobile number (optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="mt-1.5 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:outline-none transition-colors"
                    style={{
                      backgroundColor: 'var(--mm-bg-deep)',
                      borderColor: 'var(--mm-border)',
                      color: 'var(--mm-text)',
                    }}
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium" style={{ color: 'var(--mm-text-muted)' }}>
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-lg border px-3.5 py-2.5 text-sm focus:outline-none transition-colors"
                style={{
                  backgroundColor: 'var(--mm-bg-deep)',
                  borderColor: 'var(--mm-border)',
                  color: 'var(--mm-text)',
                }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium" style={{ color: 'var(--mm-text-muted)' }}>
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
                  className="w-full rounded-lg border px-3.5 py-2.5 pr-10 text-sm focus:outline-none transition-colors"
                  style={{
                    backgroundColor: 'var(--mm-bg-deep)',
                    borderColor: 'var(--mm-border)',
                    color: 'var(--mm-text)',
                  }}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
                  style={{ color: 'var(--mm-text-subtle)' }}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div className="space-y-3 animate-mm-fade-up">
                <div>
                  <p className="text-xs font-medium" style={{ color: 'var(--mm-text-muted)' }}>
                    Preferred languages
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {ALL_LANGUAGES.map((lang) => {
                      const active = preferredLanguages.includes(lang);
                      return (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => toggleLanguage(lang)}
                          className="rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
                          style={{
                            borderColor: active ? 'var(--mm-accent)' : 'var(--mm-border)',
                            backgroundColor: active ? 'var(--mm-accent-soft)' : 'transparent',
                            color: active ? 'var(--mm-text)' : 'var(--mm-text-muted)',
                          }}
                        >
                          {lang}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium" style={{ color: 'var(--mm-text-muted)' }}>
                    Favourite genres
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {ALL_GENRES.map((genre) => {
                      const active = favouriteGenres.includes(genre);
                      return (
                        <button
                          key={genre}
                          type="button"
                          onClick={() => toggleGenre(genre)}
                          className="rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer"
                          style={{
                            borderColor: active ? 'var(--mm-accent-2)' : 'var(--mm-border)',
                            backgroundColor: active ? 'var(--mm-accent-2-soft)' : 'transparent',
                            color: active ? 'var(--mm-text)' : 'var(--mm-text-muted)',
                          }}
                        >
                          {genre}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200 animate-mm-fade-up">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="mm-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold disabled:opacity-50 cursor-pointer"
            >
              <span>
                {loading
                  ? mode === 'login'
                    ? 'Signing in…'
                    : 'Creating account…'
                  : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
              </span>
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <div
            className="mt-6 flex items-center justify-between border-t pt-4 text-xs"
            style={{ borderColor: 'var(--mm-border)', color: 'var(--mm-text-muted)' }}
          >
            <button
              type="button"
              onClick={onContinueAsGuest}
              className="font-medium underline decoration-white/20 underline-offset-4 transition-colors hover:text-white cursor-pointer"
            >
              Browse as guest
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="font-medium transition-colors cursor-pointer"
              style={{ color: 'var(--mm-accent-2)' }}
            >
              Admin Sign In
            </button>
          </div>
        </section>
      </main>

      <footer
        className="relative z-10 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs sm:px-8"
        style={{ color: 'var(--mm-text-subtle)' }}
      >
        <span>© {new Date().getFullYear()} Movie Magic · Your story. Your screen. Your magic.</span>
        <button
          type="button"
          onClick={onReplayIntro}
          className="font-medium hover:underline cursor-pointer"
          style={{ color: 'var(--mm-accent)' }}
        >
          Replay Opening Intro
        </button>
      </footer>
    </div>
  );
}
