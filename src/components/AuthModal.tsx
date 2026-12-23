import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { MovieLanguage, UserPublic } from '../types.ts';

const ALL_LANGUAGES: MovieLanguage[] = ['Telugu', 'Hindi', 'Tamil', 'Malayalam', 'English'];
const ALL_GENRES = ['Action', 'Sci-Fi', 'Thriller', 'Drama', 'Mystery', 'Crime', 'Historical', 'Romance'];

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, user: UserPublic) => void;
  initialMode?: 'login' | 'register';
  contextMessage?: string;
}

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
  initialMode = 'login',
  contextMessage,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [preferredLanguages, setPreferredLanguages] = useState<MovieLanguage[]>(['Telugu', 'Hindi', 'English']);
  const [favouriteGenres, setFavouriteGenres] = useState<string[]>(['Sci-Fi', 'Thriller']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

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
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="animate-mm-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'login' ? 'Sign in to Movie Magic' : 'Create Movie Magic account'}
    >
      <div className="animate-mm-modal-panel relative w-full max-w-md overflow-y-auto max-h-[90vh] rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-6 sm:p-7 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute right-4 top-4 rounded-md p-2 text-[var(--mm-text-subtle)] hover:bg-white/5 hover:text-[var(--mm-text)] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="font-display text-2xl font-semibold text-[var(--mm-text)]">
          {mode === 'login' ? 'Welcome back' : 'Create your account'}
        </h2>
        <p className="mt-1.5 text-sm text-[var(--mm-text-muted)]">
          {contextMessage ||
            (mode === 'login'
              ? 'Sign in to reserve seats, save favourites, and access your digital QR tickets.'
              : 'Personalise recommendations across Telugu, Hindi, Tamil, Malayalam, and English cinema.')}
        </p>

        <div className="mt-5 grid grid-cols-2 rounded-lg bg-[var(--mm-bg-deep)] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-[var(--mm-surface-elevated)] text-[var(--mm-text)]'
                : 'text-[var(--mm-text-subtle)] hover:text-[var(--mm-text)]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-md py-2 text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-[var(--mm-surface-elevated)] text-[var(--mm-text)]'
                : 'text-[var(--mm-text-subtle)] hover:text-[var(--mm-text)]'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-[var(--mm-text-muted)]">Full name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rohan Verma"
                  className="mt-1.5 w-full rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3.5 py-2.5 text-sm text-[var(--mm-text)] placeholder:text-[#655F78] focus:border-[var(--mm-accent)] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--mm-text-muted)]">Mobile number (optional)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 w-full rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3.5 py-2.5 text-sm text-[var(--mm-text)] placeholder:text-[#655F78] focus:border-[var(--mm-accent)] focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--mm-text-muted)]">Email address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3.5 py-2.5 text-sm text-[var(--mm-text)] placeholder:text-[#655F78] focus:border-[var(--mm-accent)] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--mm-text-muted)]">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
              className="mt-1.5 w-full rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3.5 py-2.5 text-sm text-[var(--mm-text)] placeholder:text-[#655F78] focus:border-[var(--mm-accent)] focus:outline-none"
            />
          </div>

          {mode === 'register' && (
            <>
              <div>
                <p className="text-xs font-medium text-[var(--mm-text-muted)]">Preferred languages</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ALL_LANGUAGES.map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => toggleLanguage(lang)}
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        preferredLanguages.includes(lang)
                          ? 'border-[var(--mm-accent)] bg-[var(--mm-accent-soft)] text-[var(--mm-accent-2)]'
                          : 'border-[var(--mm-border)] text-[var(--mm-text-subtle)] hover:border-white/25'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--mm-text-muted)]">Favourite genres</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ALL_GENRES.map((genre) => (
                    <button
                      key={genre}
                      type="button"
                      onClick={() => toggleGenre(genre)}
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        favouriteGenres.includes(genre)
                          ? 'border-[var(--mm-accent-2)] bg-[var(--mm-accent-2-soft)] text-[var(--mm-text)]'
                          : 'border-[var(--mm-border)] text-[var(--mm-text-subtle)] hover:border-white/25'
                      }`}
                    >
                      {genre}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {error && (
            <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-[var(--mm-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--mm-accent-ink)] transition-colors hover:bg-[var(--mm-accent-hover)] disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? mode === 'login'
                ? 'Signing in…'
                : 'Creating account…'
              : mode === 'login'
              ? 'Sign In'
              : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
