import { useEffect, useState, type FormEvent } from 'react';
import { Heart, LogOut, Ticket } from 'lucide-react';
import { apiRequest, formatCurrency, formatDateShort, formatTime12h } from '../lib/api.ts';
import type { Booking, Movie, MovieLanguage, UserPublic } from '../types.ts';
import { MoviePoster } from './MoviePoster.tsx';

const ALL_LANGUAGES: MovieLanguage[] = ['Telugu', 'Hindi', 'Tamil', 'Malayalam', 'English'];
const ALL_GENRES = ['Action', 'Sci-Fi', 'Thriller', 'Drama', 'Mystery', 'Crime', 'Historical', 'Romance'];

interface DashboardViewProps {
  user: UserPublic | null;
  token: string | null;
  movies: Movie[];
  onOpenAuth: () => void;
  onLogout: () => void;
  onProfileUpdated: (user: UserPublic) => void;
  onViewTicket: (booking: Booking) => void;
  onSelectMovie: (movie: Movie) => void;
  onToggleFavourite: (movieId: string) => void;
  onRefreshShowtimes: () => void;
  onOpenAllTickets?: () => void;
}

export function DashboardView({
  user,
  token,
  movies,
  onOpenAuth,
  onLogout,
  onProfileUpdated,
  onViewTicket,
  onSelectMovie,
  onToggleFavourite,
  onRefreshShowtimes,
  onOpenAllTickets,
}: DashboardViewProps) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookingTab, setBookingTab] = useState<'upcoming' | 'history'>('upcoming');
  const [editingProfile, setEditingProfile] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [langs, setLangs] = useState<MovieLanguage[]>(user?.preferredLanguages || []);
  const [genres, setGenres] = useState<string[]>(user?.favouriteGenres || []);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !token) return;
    setName(user.name);
    setPhone(user.phone);
    setLangs(user.preferredLanguages);
    setGenres(user.favouriteGenres);
    let active = true;
    setLoading(true);
    apiRequest<{ bookings: Booking[]; user: UserPublic | null }>('/api/user/dashboard', { token })
      .then((res) => {
        if (active) setBookings(res.bookings);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, token]);

  if (!user || !token) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-[var(--mm-text)]">Your dashboard</h1>
        <p className="mt-3 text-sm text-[var(--mm-text-muted)]">
          Sign in to view upcoming bookings, digital QR tickets, booking history, favourite movies, and personalised recommendations.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-6 rounded-md bg-[var(--mm-accent)] px-6 py-2.5 text-sm font-semibold text-[var(--mm-accent-ink)] hover:bg-[var(--mm-accent-hover)] cursor-pointer"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const upcomingBookings = bookings.filter((b) => b.status === 'CONFIRMED' && b.showDate >= today);
  const historyBookings = bookings.filter((b) => b.status !== 'CONFIRMED' || b.showDate < today);
  const shownBookings = bookingTab === 'upcoming' ? upcomingBookings : historyBookings;
  const favouriteMovies = movies.filter((m) => user.favouriteMovieIds.includes(m.id));

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);
    setError(null);
    try {
      const res = await apiRequest<{ user: UserPublic }>('/api/user/profile', {
        method: 'PUT',
        token,
        body: { name, phone, preferredLanguages: langs, favouriteGenres: genres },
      });
      onProfileUpdated(res.user);
      setEditingProfile(false);
      setStatusNotice('Profile preferences updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile.');
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    setError(null);
    setStatusNotice(null);
    setCancellingId(bookingId);
    try {
      const res = await apiRequest<{ booking: Booking }>(`/api/bookings/${bookingId}/cancel`, {
        method: 'POST',
        token,
      });
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? res.booking : b)));
      onRefreshShowtimes();
      setStatusNotice(
        `Booking ${res.booking.bookingCode} cancelled. Estimated refund: ${formatCurrency(res.booking.refundAmount || 0)}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation failed.');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 pb-20 space-y-10">
      {/* Profile Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--mm-border)] pb-6">
        <div>
          <p className="text-xs font-medium text-[var(--mm-accent-2)]">Member Dashboard</p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[var(--mm-text)]">
            {user.name}
          </h1>
          <p className="mt-1 text-sm text-[var(--mm-text-muted)]">
            {user.email} {user.phone ? `· ${user.phone}` : ''}
          </p>
          <p className="mt-1.5 text-xs text-[var(--mm-text-subtle)]">
            Languages: {user.preferredLanguages.join(', ') || 'All'} · Genres:{' '}
            {user.favouriteGenres.join(', ') || 'All'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setEditingProfile((prev) => !prev)}
            className="rounded-md border border-white/15 px-4 py-2 text-xs font-medium text-[var(--mm-text)] hover:border-[var(--mm-accent)] cursor-pointer"
          >
            {editingProfile ? 'Cancel Edit' : 'Edit Preferences'}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-4 py-2 text-xs font-medium text-[var(--mm-text-muted)] hover:border-red-400/50 hover:text-red-200 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {statusNotice && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          {statusNotice}
        </p>
      )}
      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          {error}
        </p>
      )}

      {editingProfile && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-[var(--mm-text)]">Profile & recommendation preferences</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-[var(--mm-text-muted)]">Full name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-sm text-[var(--mm-text)]"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--mm-text-muted)]">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-sm text-[var(--mm-text)]"
              />
            </div>
          </div>
          <div>
            <p className="text-xs text-[var(--mm-text-muted)]">Preferred languages</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ALL_LANGUAGES.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() =>
                    setLangs((prev) =>
                      prev.includes(l) ? prev.filter((x) => x !== l) : [...prev, l]
                    )
                  }
                  className={`rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
                    langs.includes(l)
                      ? 'border-[var(--mm-accent)] bg-[var(--mm-accent-soft)] text-[var(--mm-accent-2)]'
                      : 'border-[var(--mm-border)] text-[var(--mm-text-subtle)]'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs text-[var(--mm-text-muted)]">Favourite genres</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ALL_GENRES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() =>
                    setGenres((prev) =>
                      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
                    )
                  }
                  className={`rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
                    genres.includes(g)
                      ? 'border-[var(--mm-accent-2)] bg-[var(--mm-accent-2-soft)] text-[var(--mm-text)]'
                      : 'border-[var(--mm-border)] text-[var(--mm-text-subtle)]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
          <button
            type="submit"
            className="rounded-md bg-[var(--mm-accent)] px-5 py-2 text-xs font-semibold text-[var(--mm-accent-ink)] hover:bg-[var(--mm-accent-hover)] cursor-pointer"
          >
            Save Changes
          </button>
        </form>
      )}

      {/* Bookings */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-4">
            <h2 className="font-display text-2xl font-semibold text-[var(--mm-text)]">Your bookings</h2>
            {onOpenAllTickets && (
              <button
                type="button"
                onClick={onOpenAllTickets}
                className="text-xs font-semibold text-[var(--mm-accent)] hover:underline cursor-pointer"
              >
                Open full ticket list →
              </button>
            )}
          </div>
          <div className="flex rounded-lg bg-[var(--mm-surface)] p-1">
            <button
              type="button"
              onClick={() => setBookingTab('upcoming')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                bookingTab === 'upcoming'
                  ? 'bg-[var(--mm-accent)] text-[var(--mm-accent-ink)]'
                  : 'text-[var(--mm-text-muted)] hover:text-[var(--mm-text)]'
              }`}
            >
              Upcoming ({upcomingBookings.length})
            </button>
            <button
              type="button"
              onClick={() => setBookingTab('history')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                bookingTab === 'history'
                  ? 'bg-[var(--mm-accent)] text-[var(--mm-accent-ink)]'
                  : 'text-[var(--mm-text-muted)] hover:text-[var(--mm-text)]'
              }`}
            >
              History ({historyBookings.length})
            </button>
          </div>
        </div>

        <p className="mt-1 text-xs text-[var(--mm-text-subtle)]">
          Cancellation rule: confirmed bookings may be cancelled at least 2 hours before showtime (90% refund &ge;24h ahead, 75% refund 2–24h ahead).
        </p>

        {loading ? (
          <p className="mt-6 text-sm text-[var(--mm-text-muted)]">Loading bookings…</p>
        ) : shownBookings.length === 0 ? (
          <div
            key={`empty-${bookingTab}`}
            className="animate-mm-step-forward mt-5 rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-8 text-sm text-[var(--mm-text-muted)]"
          >
            {bookingTab === 'upcoming'
              ? 'No upcoming bookings yet. Pick a movie and reserve your seats to receive a digital QR ticket.'
              : 'No past or cancelled bookings yet.'}
          </div>
        ) : (
          <div
            key={bookingTab}
            className="animate-mm-step-forward mt-5 divide-y divide-[var(--mm-border)] rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)]"
          >
            {shownBookings.map((b, idx) => (
              <div
                key={b.id}
                style={{ animationDelay: `${Math.min(idx * 50, 350)}ms` }}
                className="animate-mm-slide-row flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-[11px] font-mono text-[var(--mm-accent-2)]">
                    {b.bookingCode} · {b.status === 'CONFIRMED' ? 'Confirmed' : b.status === 'CANCELLED' ? 'Cancelled' : 'Pending'}
                    {b.paymentMode === 'SANDBOX_VERIFICATION' ? ' · Sandbox' : ''}
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-[var(--mm-text)]">{b.movieTitle}</h3>
                  <p className="mt-0.5 text-xs text-[var(--mm-text-muted)]">
                    {b.theatreName} · {formatDateShort(b.showDate)} · {formatTime12h(b.showTime)} · Seats:{' '}
                    <span className="font-mono text-[var(--mm-text)]">{b.seats.map((s) => s.id).join(', ')}</span>
                  </p>
                  <p className="mt-1 font-mono text-xs tabular-nums text-[var(--mm-text-muted)]">
                    Total {formatCurrency(b.totalAmount)}
                    {b.refundAmount !== undefined ? ` · Refund est. ${formatCurrency(b.refundAmount)}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {b.status === 'CONFIRMED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onViewTicket(b)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-[var(--mm-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--mm-accent-ink)] hover:bg-[var(--mm-accent-hover)] cursor-pointer"
                      >
                        <Ticket className="h-3.5 w-3.5" />
                        View QR Ticket
                      </button>
                      <button
                        type="button"
                        disabled={cancellingId === b.id}
                        onClick={() => handleCancelBooking(b.id)}
                        className="rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[var(--mm-text-muted)] hover:border-red-400/50 hover:text-red-200 disabled:opacity-50 cursor-pointer"
                      >
                        {cancellingId === b.id ? 'Cancelling…' : 'Cancel'}
                      </button>
                    </>
                  )}
                  {b.status === 'CANCELLED' && (
                    <button
                      type="button"
                      onClick={() => onViewTicket(b)}
                      className="rounded-md border border-white/12 px-3.5 py-2 text-xs font-medium text-[var(--mm-text-muted)] hover:text-[var(--mm-text)] cursor-pointer"
                    >
                      View Receipt
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Favourite Movies */}
      <section className="border-t border-[var(--mm-border)] pt-8">
        <h2 className="font-display text-2xl font-semibold text-[var(--mm-text)]">Saved favourites</h2>
        {favouriteMovies.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--mm-text-muted)]">
            Tap the heart icon on any movie poster to build your watchlist.
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-4 lg:grid-cols-5">
            {favouriteMovies.map((movie, idx) => (
              <div
                key={movie.id}
                style={{ animationDelay: `${Math.min(idx * 55, 330)}ms` }}
                className="mm-card-hover animate-mm-pop-in group rounded-lg"
              >
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(movie)}
                    className="block w-full text-left cursor-pointer"
                  >
                    <MoviePoster movie={movie} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${movie.title} from favourites`}
                    onClick={() => onToggleFavourite(movie.id)}
                    className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--mm-bg-deep)] cursor-pointer"
                  >
                    <Heart className="h-4 w-4 fill-[var(--mm-accent)] text-[var(--mm-accent-2)]" />
                  </button>
                </div>
                <p className="mt-2 text-sm font-semibold text-[var(--mm-text)]">{movie.title}</p>
                <p className="text-xs text-[var(--mm-text-subtle)]">
                  {movie.language} · ★ {movie.rating.toFixed(1)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
