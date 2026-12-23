import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ExternalLink, Heart, MapPin, PlayCircle, Star, X } from 'lucide-react';
import { apiRequest, formatCurrency, formatDateShort, formatDuration, formatTime12h } from '../lib/api.ts';
import { buildGoogleMapsDirectionsUrl, estimateDriveTimeLabel, haversineDistanceKm, type GeoCoords } from '../lib/geo.ts';
import { getBmsDirectMovieSearchUrl } from '../lib/bookmyshow.ts';
import type { Movie, Review, Showtime, Theatre, UserPublic } from '../types.ts';
import { MoviePoster } from './MoviePoster.tsx';

interface MovieDetailModalProps {
  movie: Movie | null;
  theatres: Theatre[];
  showtimes: Showtime[];
  userCoords: GeoCoords | null;
  user: UserPublic | null;
  token: string | null;
  preselectedTheatreId?: string | null;
  onClose: () => void;
  onSelectShowtime: (movie: Movie, theatre: Theatre, showtime: Showtime) => void;
  onToggleFavourite: (movieId: string) => void;
  onRequireAuth: (message: string) => void;
  onMovieRatingUpdated: (movieId: string, rating: number, ratingCount: number) => void;
}

export function MovieDetailModal({
  movie,
  theatres,
  showtimes,
  userCoords,
  user,
  token,
  preselectedTheatreId,
  onClose,
  onSelectShowtime,
  onToggleFavourite,
  onRequireAuth,
  onMovieRatingUpdated,
}: MovieDetailModalProps) {
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [newRating, setNewRating] = useState(5);
  const [newComment, setNewComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  const movieShowtimes = useMemo(() => {
    if (!movie) return [];
    return showtimes.filter(
      (s) =>
        s.movieId === movie.id &&
        (!preselectedTheatreId || s.theatreId === preselectedTheatreId)
    );
  }, [movie, showtimes, preselectedTheatreId]);

  const availableDates = useMemo(() => {
    return Array.from(new Set(movieShowtimes.map((s) => s.date))).sort();
  }, [movieShowtimes]);

  useEffect(() => {
    if (availableDates.length > 0 && !availableDates.includes(selectedDate)) {
      setSelectedDate(availableDates[0]);
    }
  }, [availableDates, selectedDate]);

  useEffect(() => {
    if (!movie) return;
    let active = true;
    setLoadingReviews(true);
    setReviewError(null);
    setReviewSuccess(null);
    apiRequest<{ reviews: Review[] }>(`/api/reviews/${movie.id}`)
      .then((res) => {
        if (active) setReviews(res.reviews);
      })
      .catch(() => {
        if (active) setReviews([]);
      })
      .finally(() => {
        if (active) setLoadingReviews(false);
      });
    return () => {
      active = false;
    };
  }, [movie]);

  const groupedByTheatre = useMemo(() => {
    const filtered = movieShowtimes.filter((s) => s.date === selectedDate);
    const map = new Map<string, { theatre: Theatre; shows: Showtime[]; distanceKm: number | null }>();
    for (const show of filtered) {
      const theatre = theatres.find((t) => t.id === show.theatreId);
      if (!theatre) continue;
      const existing = map.get(theatre.id);
      if (existing) {
        existing.shows.push(show);
      } else {
        map.set(theatre.id, {
          theatre,
          shows: [show],
          distanceKm: userCoords
            ? haversineDistanceKm(userCoords, { lat: theatre.lat, lng: theatre.lng })
            : null,
        });
      }
    }
    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        shows: entry.shows.sort((a, b) => a.time.localeCompare(b.time)),
      }))
      .sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
        return a.theatre.name.localeCompare(b.theatre.name);
      });
  }, [movieShowtimes, selectedDate, theatres, userCoords]);

  if (!movie) return null;

  const isFavourite = Boolean(user?.favouriteMovieIds.includes(movie.id));
  const userAlreadyReviewed = Boolean(user && reviews.some((r) => r.userId === user.id));

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setReviewSuccess(null);
    if (!token || !user) {
      onRequireAuth('Sign in to rate and review this movie.');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await apiRequest<{ review: Review; movieRating: number; ratingCount: number }>(
        '/api/reviews',
        {
          method: 'POST',
          token,
          body: { movieId: movie.id, rating: newRating, comment: newComment },
        }
      );
      setReviews((prev) => [res.review, ...prev]);
      onMovieRatingUpdated(movie.id, res.movieRating, res.ratingCount);
      setNewComment('');
      setReviewSuccess('Your review has been published.');
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Could not submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div
      className="animate-mm-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={movie.title}
    >
      <div className="animate-mm-modal-panel relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close movie details"
          className="sticky top-4 float-right mr-4 mt-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--mm-bg-deep)] text-[#E5E0F2] hover:bg-[var(--mm-surface-elevated)] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 gap-8 p-5 sm:p-8 lg:grid-cols-[260px_1fr]">
          {/* Left Poster Column */}
          <div>
            <MoviePoster movie={movie} className="shadow-xl" />
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  onRequireAuth('Sign in to save favourite movies.');
                  return;
                }
                onToggleFavourite(movie.id);
              }}
              className={`mt-4 flex w-full items-center justify-center gap-2 rounded-md border px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                isFavourite
                  ? 'border-[var(--mm-border-strong)] bg-[var(--mm-accent-soft)] text-[var(--mm-accent-2)]'
                  : 'border-white/12 text-[var(--mm-text-muted)] hover:border-white/25 hover:bg-white/5'
              }`}
            >
              <Heart className={`h-4 w-4 ${isFavourite ? 'fill-[var(--mm-accent)]' : ''}`} />
              {isFavourite ? 'Saved to Favourites' : 'Save to Favourites'}
            </button>

            <a
              href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${movie.title} ${movie.language} official trailer`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-md border border-[var(--mm-border-strong)] bg-[var(--mm-accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--mm-text)] transition-colors hover:bg-[var(--mm-accent)] hover:text-[var(--mm-accent-ink)]"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              Watch Official Trailer
            </a>

            <a
              href={getBmsDirectMovieSearchUrl(movie.title)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-md border border-[var(--mm-accent-2)]/45 bg-[var(--mm-accent-2-soft)] px-4 py-2 text-xs font-semibold text-[var(--mm-text)] transition-colors hover:bg-[var(--mm-accent-2)] hover:text-white"
            >
              Find on BookMyShow
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            <div className="mt-5 space-y-2 border-t border-[var(--mm-border)] pt-4 text-xs text-[var(--mm-text-muted)]">
              <div className="flex justify-between gap-2">
                <span>Director</span>
                <span className="text-right text-[var(--mm-text)]">{movie.director}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Release</span>
                <span className="tabular-nums text-[var(--mm-text)]">{formatDateShort(movie.releaseDate)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Certificate</span>
                <span className="text-[var(--mm-text)]">{movie.certificate}</span>
              </div>
              {movie.cast.length > 0 && (
                <div className="pt-2">
                  <span className="block text-[var(--mm-text-subtle)]">Cast</span>
                  <span className="mt-0.5 block leading-relaxed text-[var(--mm-text)]">
                    {movie.cast.join(', ')}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right Details, Showtimes & Reviews */}
          <div className="min-w-0 space-y-8">
            <div>
              <p className="text-xs font-medium text-[var(--mm-accent-2)]">
                {movie.language} · {movie.genres.join(', ')} · {formatDuration(movie.durationMins)} ·{' '}
                <span className="tabular-nums">★ {movie.rating.toFixed(1)} ({movie.ratingCount})</span>
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[var(--mm-text)]">
                {movie.title}
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--mm-text-muted)]">
                {movie.synopsis}
              </p>
              <p className="mt-3 text-xs text-[var(--mm-text-subtle)]">
                Available in {movie.formats.join(' · ')}
              </p>
            </div>

            {/* Showtime Selection */}
            <section className="border-t border-[var(--mm-border)] pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-[var(--mm-text)]">Select theatre & showtime</h3>
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[var(--mm-bg-deep)] p-1">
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

              {groupedByTheatre.length === 0 ? (
                <p className="mt-5 rounded-lg border border-[var(--mm-border)] bg-[var(--mm-surface-elevated)] p-5 text-sm text-[var(--mm-text-muted)]">
                  No screenings scheduled for this selection yet. Try another date or browse all theatres.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-[var(--mm-border)]">
                  {groupedByTheatre.map(({ theatre, shows, distanceKm }) => (
                    <div key={theatre.id} className="py-4 first:pt-2 last:pb-0">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[var(--mm-text)]">{theatre.name}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--mm-text-subtle)]">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--mm-accent-2)]" />
                            <span>{theatre.address}</span>
                            {distanceKm !== null && (
                              <span className="tabular-nums text-[var(--mm-accent-2)]">
                                · {distanceKm.toFixed(1)} km ({estimateDriveTimeLabel(distanceKm)})
                              </span>
                            )}
                          </p>
                        </div>
                        <a
                          href={buildGoogleMapsDirectionsUrl(theatre.lat, theatre.lng, theatre.name, userCoords)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--mm-accent-2)] hover:text-[var(--mm-accent-2)] whitespace-nowrap shrink-0"
                        >
                          Get Directions
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        {shows.map((show) => (
                          <button
                            key={show.id}
                            type="button"
                            onClick={() => onSelectShowtime(movie, theatre, show)}
                            className="group rounded-md border border-white/12 bg-[var(--mm-surface-elevated)] px-3.5 py-2 text-left transition-colors hover:border-[var(--mm-accent)] hover:bg-[var(--mm-surface-elevated)] cursor-pointer"
                          >
                            <div className="font-mono text-sm font-medium tabular-nums text-[var(--mm-text)] group-hover:text-[var(--mm-accent-2)]">
                              {formatTime12h(show.time)}
                            </div>
                            <div className="mt-0.5 text-[11px] text-[var(--mm-text-subtle)]">
                              {show.screenName} · from {formatCurrency(show.prices.Silver)}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Ratings & Reviews */}
            <section className="border-t border-[var(--mm-border)] pt-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-lg font-semibold text-[var(--mm-text)]">Audience reviews</h3>
                <span className="text-sm tabular-nums text-[var(--mm-accent-2)]">
                  ★ {movie.rating.toFixed(1)} average · {movie.ratingCount} ratings
                </span>
              </div>

              {!userAlreadyReviewed && (
                <form
                  onSubmit={handleReviewSubmit}
                  className="mt-4 rounded-lg border border-[var(--mm-border)] bg-[var(--mm-surface-elevated)] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--mm-text-muted)]">Rate this film</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          aria-label={`Rate ${star} stars`}
                          onClick={() => setNewRating(star)}
                          className="p-1 cursor-pointer"
                        >
                          <Star
                            className={`h-4 w-4 transition-colors ${
                              star <= newRating
                                ? 'fill-[var(--mm-accent)] text-[var(--mm-accent-2)]'
                                : 'text-[#5A546D] hover:text-[var(--mm-accent-2)]/60'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder={
                      user
                        ? 'Share what stood out about the performances, sound, or story…'
                        : 'Sign in to leave your rating and review…'
                    }
                    className="w-full rounded-md border border-[var(--mm-border)] bg-[var(--mm-bg-deep)] px-3 py-2 text-sm text-[var(--mm-text)] placeholder:text-[#655F78] focus:border-[var(--mm-accent)] focus:outline-none"
                  />
                  {reviewError && <p className="text-xs text-red-300">{reviewError}</p>}
                  {reviewSuccess && <p className="text-xs text-emerald-300">{reviewSuccess}</p>}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="rounded-md border border-[var(--mm-accent-2)] bg-[var(--mm-accent-2-soft)] px-4 py-2 text-xs font-semibold text-[var(--mm-text)] transition-colors hover:bg-[var(--mm-accent-2)] hover:text-[#070A12] disabled:opacity-50 cursor-pointer"
                    >
                      {submittingReview ? 'Publishing…' : 'Submit Review'}
                    </button>
                  </div>
                </form>
              )}

              {userAlreadyReviewed && (
                <p className="mt-3 text-xs text-[var(--mm-text-muted)]">
                  You have already submitted a review for this movie.
                </p>
              )}

              <div className="mt-4 space-y-3">
                {loadingReviews ? (
                  <p className="text-sm text-[var(--mm-text-subtle)]">Loading reviews…</p>
                ) : reviews.length === 0 ? (
                  <p className="text-sm text-[var(--mm-text-subtle)]">Be the first viewer to share a review.</p>
                ) : (
                  reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="border-b border-[var(--mm-border)] pb-3 last:border-none"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--mm-text)]">{rev.userName}</span>
                        <span className="tabular-nums text-[var(--mm-accent-2)]">
                          {'★'.repeat(rev.rating)} · {new Date(rev.createdAt).toLocaleDateString('en-IN')}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--mm-text-muted)]">{rev.comment}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
