import { useCallback, useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowRight,
  Calendar,
  ExternalLink,
  MapPin,
  Printer,
  RefreshCw,
  Search,
  Ticket,
  User,
} from 'lucide-react';
import { apiRequest, formatCurrency, formatDateShort, formatTime12h } from '../lib/api.ts';
import { buildGoogleMapsDirectionsUrl, type LiveGeoSnapshot } from '../lib/geo.ts';
import type { Booking, Movie, Theatre, UserPublic } from '../types.ts';
import { MoviePoster } from './MoviePoster.tsx';
import { Tilt3DCard } from './Tilt3DCard.tsx';

type TicketFilter = 'all' | 'upcoming' | 'past' | 'cancelled';
type TicketSort = 'soonest' | 'newest' | 'amount';

interface TicketsViewProps {
  user: UserPublic | null;
  token: string | null;
  movies: Movie[];
  theatres: Theatre[];
  recentTicket: Booking | null;
  liveLocation: LiveGeoSnapshot | null;
  onOpenAuth: () => void;
  onBrowseMovies: () => void;
  onViewTicket: (booking: Booking) => void;
  onOpenLiveRoute: (theatreId: string, city?: string) => void;
  onOpenDashboard: () => void;
  onRefreshShowtimes: () => void;
}

export function TicketsView({
  user,
  token,
  movies,
  theatres,
  recentTicket,
  liveLocation,
  onOpenAuth,
  onBrowseMovies,
  onViewTicket,
  onOpenLiveRoute,
  onOpenDashboard,
  onRefreshShowtimes,
}: TicketsViewProps) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<TicketFilter>('all');
  const [sortBy, setSortBy] = useState<TicketSort>('newest');
  const [query, setQuery] = useState('');
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ bookings: Booking[] }>('/api/user/dashboard', { token });
      const fetched = res.bookings || [];
      if (recentTicket && !fetched.some((b) => b.id === recentTicket.id)) {
        setBookings([recentTicket, ...fetched]);
      } else {
        setBookings(fetched);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your booking tickets.');
    } finally {
      setLoading(false);
    }
  }, [token, recentTicket]);

  useEffect(() => {
    if (!user || !token) {
      setBookings(recentTicket ? [recentTicket] : []);
      return;
    }
    loadBookings();
  }, [user, token, recentTicket, loadBookings]);

  const today = new Date().toISOString().slice(0, 10);

  const counts = useMemo(() => {
    let upcoming = 0;
    let past = 0;
    let cancelled = 0;
    let confirmedSpend = 0;
    let totalSeats = 0;
    for (const b of bookings) {
      if (b.status === 'CANCELLED') {
        cancelled++;
      } else if (b.status === 'CONFIRMED') {
        confirmedSpend += b.totalAmount;
        totalSeats += b.seats.length;
        if (b.showDate >= today) upcoming++;
        else past++;
      }
    }
    return { total: bookings.length, upcoming, past, cancelled, confirmedSpend, totalSeats };
  }, [bookings, today]);

  const filteredBookings = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = bookings.filter((b) => {
      if (filter === 'upcoming' && !(b.status === 'CONFIRMED' && b.showDate >= today)) return false;
      if (filter === 'past' && !(b.status === 'CONFIRMED' && b.showDate < today)) return false;
      if (filter === 'cancelled' && b.status !== 'CANCELLED') return false;
      if (!q) return true;
      return (
        b.movieTitle.toLowerCase().includes(q) ||
        b.theatreName.toLowerCase().includes(q) ||
        b.theatreAddress.toLowerCase().includes(q) ||
        b.bookingCode.toLowerCase().includes(q) ||
        b.seats.some((s) => s.id.toLowerCase().includes(q))
      );
    });

    const sorted = [...list];
    if (sortBy === 'soonest') {
      sorted.sort((a, b) => `${a.showDate} ${a.showTime}`.localeCompare(`${b.showDate} ${b.showTime}`));
    } else if (sortBy === 'amount') {
      sorted.sort((a, b) => b.totalAmount - a.totalAmount);
    } else {
      sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return sorted;
  }, [bookings, filter, sortBy, query, today]);

  const handleCancelBooking = async (booking: Booking) => {
    if (!token) {
      onOpenAuth();
      return;
    }
    setCancellingId(booking.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ booking: Booking }>(`/api/bookings/${booking.id}/cancel`, {
        method: 'POST',
        token,
      });
      setBookings((prev) => prev.map((b) => (b.id === booking.id ? res.booking : b)));
      onRefreshShowtimes();
      setNotice(
        `Ticket ${res.booking.bookingCode} cancelled. Estimated refund: ${formatCurrency(res.booking.refundAmount || 0)}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel this booking.');
    } finally {
      setCancellingId(null);
    }
  };

  if (!user || !token) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-[var(--mm-border-strong)] bg-[var(--mm-surface)]">
          <Ticket className="h-6 w-6 text-[var(--mm-accent)]" />
        </div>
        <h1 className="mt-5 font-display text-3xl sm:text-4xl font-semibold text-[var(--mm-text)]">
          My booking tickets
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[var(--mm-text-muted)]">
          Sign in to access all your upcoming QR tickets, past screenings, seat details, food pre-orders, live route maps, and instant cancellations.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onOpenAuth}
            className="mm-btn-primary inline-flex items-center gap-2 rounded-md px-6 py-2.5 text-sm font-semibold cursor-pointer"
          >
            Sign In to View Tickets
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onBrowseMovies}
            className="rounded-md border border-[var(--mm-border)] bg-[var(--mm-surface)] px-5 py-2.5 text-sm font-medium text-[var(--mm-text)] hover:border-[var(--mm-accent)] cursor-pointer"
          >
            Browse Movies
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 pb-20 space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-5 border-b border-[var(--mm-border)] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-[var(--mm-accent-2)]">
            Ticket Wallet · {user.name}
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[var(--mm-text)]">
            My booking tickets
          </h1>
          <p className="mt-1.5 text-sm text-[var(--mm-text-muted)]">
            Manage upcoming QR passes, track live Google Maps routes to your cinema, or review past bookings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={loadBookings}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--mm-border)] bg-[var(--mm-surface)] px-3.5 py-2 text-xs font-medium text-[var(--mm-text)] hover:border-[var(--mm-accent)] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={onOpenDashboard}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--mm-border)] bg-[var(--mm-surface)] px-3.5 py-2 text-xs font-medium text-[var(--mm-text-muted)] hover:border-[var(--mm-accent)] hover:text-[var(--mm-text)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <User className="h-3.5 w-3.5" />
            Profile & Favourites
          </button>
          <button
            type="button"
            onClick={onBrowseMovies}
            className="mm-btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Book New Show
          </button>
        </div>
      </div>

      {/* Summary Strip (clean unboxed metrics separated by hairlines) */}
      <div className="grid grid-cols-2 gap-6 border-b border-[var(--mm-border)] pb-6 sm:grid-cols-4">
        <div>
          <p className="text-xs text-[var(--mm-text-subtle)]">Upcoming shows</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--mm-accent)]">
            {counts.upcoming}
          </p>
        </div>
        <div>
          <p className="text-xs text-[var(--mm-text-subtle)]">Confirmed seats</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--mm-text)]">
            {counts.totalSeats}
          </p>
        </div>
        <div>
          <p className="text-xs text-[var(--mm-text-subtle)]">Total spent</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--mm-accent-2)]">
            {formatCurrency(counts.confirmedSpend)}
          </p>
        </div>
        <div>
          <p className="text-xs text-[var(--mm-text-subtle)]">Cancelled tickets</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--mm-text-muted)]">
            {counts.cancelled}
          </p>
        </div>
      </div>

      {notice && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 animate-mm-fade-up">
          {notice}
        </p>
      )}
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadBookings}
            className="underline font-semibold hover:text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filters, Search & Sort */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--mm-border)] bg-[var(--mm-surface)] p-1">
          {(
            [
              { id: 'all', label: `All (${counts.total})` },
              { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
              { id: 'past', label: `Past (${counts.past})` },
              { id: 'cancelled', label: `Cancelled (${counts.cancelled})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className="rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--mm-accent)' : 'transparent',
                  color: active ? 'var(--mm-accent-ink)' : 'var(--mm-text-muted)',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--mm-text-subtle)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search movie, cinema, seat, ID"
              className="w-full rounded-md border border-[var(--mm-border)] bg-[var(--mm-surface)] py-2 pl-8 pr-3 text-xs text-[var(--mm-text)] placeholder:text-[var(--mm-text-subtle)] focus:border-[var(--mm-accent)] focus:outline-none"
            />
          </div>
          <select
            aria-label="Sort tickets"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as TicketSort)}
            className="rounded-md border border-[var(--mm-border)] bg-[var(--mm-surface)] px-3 py-2 text-xs text-[var(--mm-text)] focus:border-[var(--mm-accent)] focus:outline-none"
          >
            <option value="newest">Newest booked</option>
            <option value="soonest">Soonest show</option>
            <option value="amount">Highest total</option>
          </select>
        </div>
      </div>

      {/* Ticket List */}
      {loading && bookings.length === 0 ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)]"
            />
          ))}
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-12 text-center animate-mm-fade-up">
          <Ticket className="mx-auto h-8 w-8 text-[var(--mm-text-subtle)]" />
          <h2 className="mt-3 font-display text-2xl font-semibold text-[var(--mm-text)]">
            {bookings.length === 0 ? 'No tickets booked yet' : 'No matching tickets'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--mm-text-muted)]">
            {bookings.length === 0
              ? 'Book any screening and your verified digital QR tickets will appear here with instant access and live route maps.'
              : 'Try changing the status tab or clearing your search query.'}
          </p>
          <button
            type="button"
            onClick={() => {
              if (bookings.length === 0) onBrowseMovies();
              else {
                setFilter('all');
                setQuery('');
              }
            }}
            className="mm-btn-primary mt-5 rounded-md px-5 py-2.5 text-xs font-semibold cursor-pointer"
          >
            {bookings.length === 0 ? 'Explore Now Showing' : 'Clear Filters'}
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredBookings.map((booking, idx) => {
            const isCancelled = booking.status === 'CANCELLED';
            const isUpcoming = booking.status === 'CONFIRMED' && booking.showDate >= today;
            const movie = movies.find((m) => m.id === booking.movieId);
            const theatre = theatres.find((t) => t.id === booking.theatreId);
            const statusText = isCancelled
              ? 'Cancelled'
              : isUpcoming
              ? 'Upcoming'
              : 'Completed';

            return (
              <Tilt3DCard
                key={booking.id}
                maxTilt={4}
                liftPx={5}
                className="rounded-xl animate-mm-pop-in"
                style={{ animationDelay: `${Math.min(idx * 65, 390)}ms` }}
              >
                <article
                  className={`grid grid-cols-1 overflow-hidden rounded-xl border bg-[var(--mm-surface)] md:grid-cols-[190px_1fr] ${
                    isCancelled
                      ? 'border-white/10 opacity-80'
                      : isUpcoming
                      ? 'border-[var(--mm-border-strong)]'
                      : 'border-[var(--mm-border)]'
                  }`}
                >
                  {/* Perforated Left Stub with QR Preview */}
                  <div className="flex flex-col items-center justify-center border-b border-dashed border-white/15 bg-[var(--mm-surface-elevated)] p-5 text-center md:border-b-0 md:border-r">
                    <div className="rounded-lg bg-[#F8F7F4] p-2">
                      {booking.qrPayload && !isCancelled ? (
                        <QRCodeSVG
                          value={booking.qrPayload}
                          size={88}
                          level="M"
                          bgColor="#F8F7F4"
                          fgColor="#09090D"
                        />
                      ) : (
                        <div className="flex h-[88px] w-[88px] items-center justify-center text-[11px] font-semibold text-neutral-600">
                          {isCancelled ? 'VOID' : 'PENDING'}
                        </div>
                      )}
                    </div>
                    <p className="mt-2.5 font-mono text-xs font-semibold tabular-nums text-[var(--mm-accent-2)]">
                      {booking.bookingCode}
                    </p>
                    <p
                      className={`mt-1 text-[11px] font-medium ${
                        isCancelled
                          ? 'text-red-300'
                          : isUpcoming
                          ? 'text-sky-300'
                          : 'text-[var(--mm-text-subtle)]'
                      }`}
                    >
                      {statusText}
                      {booking.paymentMode === 'SANDBOX_VERIFICATION' ? ' · Sandbox' : ''}
                    </p>
                  </div>

                  {/* Right Ticket Body */}
                  <div className="flex flex-col justify-between gap-5 p-5 sm:p-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex gap-4">
                        {movie && (
                          <div className="hidden w-16 shrink-0 overflow-hidden rounded-md sm:block">
                            <MoviePoster movie={movie} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs text-[var(--mm-text-muted)]">
                            {booking.movieLanguage} · {booking.format} · {booking.screenName}
                          </p>
                          <h2 className="mt-1 font-display text-2xl font-semibold leading-tight text-[var(--mm-text)]">
                            {booking.movieTitle}
                          </h2>
                          <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--mm-text-muted)]">
                            <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--mm-accent)]" />
                            <span className="tabular-nums">{formatDateShort(booking.showDate)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-[var(--mm-text)]">
                              {formatTime12h(booking.showTime)}
                            </span>
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--mm-text-subtle)]">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--mm-accent-2)]" />
                            <span className="truncate">
                              {booking.theatreName} — {booking.theatreAddress}
                            </span>
                          </p>
                          <p className="mt-2 text-xs text-[var(--mm-text-muted)]">
                            Seats:{' '}
                            <span className="font-mono font-semibold text-[var(--mm-accent-2)]">
                              {booking.seats.map((s) => `${s.id} (${s.tier})`).join(', ')}
                            </span>
                          </p>
                          {booking.foodItems.length > 0 && (
                            <p className="mt-1 text-xs text-[var(--mm-text-subtle)]">
                              Snacks: {booking.foodItems.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 sm:text-right">
                        <p className="text-[11px] text-[var(--mm-text-subtle)]">Total paid</p>
                        <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[var(--mm-accent-2)]">
                          {formatCurrency(booking.totalAmount)}
                        </p>
                        {booking.discountAmount > 0 && (
                          <p className="mt-0.5 text-[11px] text-emerald-300 tabular-nums">
                            Saved {formatCurrency(booking.discountAmount)}
                          </p>
                        )}
                        {isCancelled && booking.refundAmount !== undefined && (
                          <p className="mt-0.5 text-[11px] text-amber-300 tabular-nums">
                            Refund est. {formatCurrency(booking.refundAmount)}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions Row */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--mm-border)] pt-4">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => onViewTicket(booking)}
                          className="mm-btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold cursor-pointer"
                        >
                          <Ticket className="h-3.5 w-3.5" />
                          {isCancelled ? 'View Receipt' : 'Open 3D QR Ticket'}
                        </button>

                        {theatre && !isCancelled && (
                          <button
                            type="button"
                            onClick={() => onOpenLiveRoute(theatre.id, theatre.city)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--mm-border)] bg-[var(--mm-surface-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--mm-text)] hover:border-[var(--mm-accent)] cursor-pointer"
                          >
                            <MapPin className="h-3.5 w-3.5 text-[var(--mm-accent)]" />
                            Live Route Map
                          </button>
                        )}

                        {theatre && !isCancelled && (
                          <a
                            href={buildGoogleMapsDirectionsUrl(
                              theatre.lat,
                              theatre.lng,
                              theatre.name,
                              liveLocation?.coords ?? null
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--mm-text-muted)] hover:text-[var(--mm-accent-2)]"
                          >
                            Directions
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5">
                        {!isCancelled && (
                          <button
                            type="button"
                            onClick={() => {
                              onViewTicket(booking);
                              window.setTimeout(() => window.print(), 450);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--mm-border)] px-3 py-2 text-xs font-medium text-[var(--mm-text-muted)] hover:text-[var(--mm-text)] cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print
                          </button>
                        )}
                        {booking.status === 'CONFIRMED' && (
                          <button
                            type="button"
                            disabled={cancellingId === booking.id}
                            onClick={() => handleCancelBooking(booking)}
                            className="rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[var(--mm-text-muted)] hover:border-red-400/50 hover:text-red-200 disabled:opacity-50 cursor-pointer"
                          >
                            {cancellingId === booking.id ? 'Cancelling…' : 'Cancel'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              </Tilt3DCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
