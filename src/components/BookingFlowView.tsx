import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Box, ExternalLink, Eye, Grid2x2, Layers, Minus, Plus, ShieldCheck, Ticket, Utensils } from 'lucide-react';
import { apiRequest, formatCurrency, formatDateShort, formatTime12h } from '../lib/api.ts';
import { getBmsDirectMovieSearchUrl } from '../lib/bookmyshow.ts';
import { SEAT_ROWS, SEATS_PER_ROW, getRowTier, getSeatTierFromId, suggestSmartSeats } from '../lib/seats.ts';
import { CinemaHall3D } from './CinemaHall3D.tsx';
import type {
  Booking,
  Coupon,
  FoodItem,
  Movie,
  PaymentConfigStatus,
  SeatTier,
  Showtime,
  Theatre,
  UserPublic,
} from '../types.ts';

interface BookingFlowViewProps {
  movie: Movie;
  theatre: Theatre;
  showtime: Showtime & { lockedSeatIds?: string[] };
  foods: FoodItem[];
  coupons: Coupon[];
  paymentConfig: PaymentConfigStatus;
  user: UserPublic | null;
  token: string | null;
  onBack: () => void;
  onRequireAuth: (message: string) => void;
  onBookingConfirmed: (booking: Booking) => void;
  onRefreshShowtimes: () => void;
}

const CONVENIENCE_FEE_PER_SEAT = 28;

export function BookingFlowView({
  movie,
  theatre,
  showtime,
  foods,
  coupons,
  paymentConfig,
  user,
  token,
  onBack,
  onRequireAuth,
  onBookingConfirmed,
  onRefreshShowtimes,
}: BookingFlowViewProps) {
  const [step, setStep] = useState<'seats' | 'food' | 'payment'>('seats');
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [partySize, setPartySize] = useState(2);
  const [preferredTier, setPreferredTier] = useState<SeatTier>('Gold');
  const [seatViewMode, setSeatViewMode] = useState<'theater3d' | 'tilt3d' | 'flat'>('theater3d');
  const [focusSeatRequest, setFocusSeatRequest] = useState<{ seatId: string; key: number } | null>(null);
  const [foodQuantities, setFoodQuantities] = useState<Record<string, number>>({});
  const [foodCategory, setFoodCategory] = useState<string>('All');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; title: string; discount: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [autoCouponEnabled, setAutoCouponEnabled] = useState(true);
  const [lockExpiresAt, setLockExpiresAt] = useState<number | null>(null);
  const [pendingIntent, setPendingIntent] = useState<{
    booking: Booking;
    verificationToken: string;
    paymentConfig: PaymentConfigStatus;
  } | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Credit / Debit Card' | 'Net Banking'>('UPI');
  const [sandboxAcknowledged, setSandboxAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unavailableSet = useMemo(() => {
    const s = new Set<string>(showtime.bookedSeats);
    const locked = showtime.lockedSeatIds || Object.keys(showtime.lockedSeats || {});
    for (const id of locked) {
      if (!selectedSeats.includes(id)) {
        const lockInfo = showtime.lockedSeats?.[id];
        if (!lockInfo || lockInfo.userId !== user?.id) {
          s.add(id);
        }
      }
    }
    return s;
  }, [showtime, selectedSeats, user?.id]);

  const ticketSubtotal = useMemo(
    () =>
      selectedSeats.reduce((sum, id) => sum + showtime.prices[getSeatTierFromId(id)], 0),
    [selectedSeats, showtime.prices]
  );

  const foodOrderItems = useMemo(
    () =>
      foods
        .filter((f) => (foodQuantities[f.id] || 0) > 0)
        .map((f) => ({ foodId: f.id, name: f.name, price: f.price, qty: foodQuantities[f.id] })),
    [foods, foodQuantities]
  );

  const foodSubtotal = useMemo(
    () => foodOrderItems.reduce((sum, item) => sum + item.price * item.qty, 0),
    [foodOrderItems]
  );

  const convenienceFee = selectedSeats.length * CONVENIENCE_FEE_PER_SEAT;
  const discountAmount = appliedCoupon?.discount || 0;
  const estimatedTotal = Math.max(0, ticketSubtotal + foodSubtotal + convenienceFee - discountAmount);

  // Auto-evaluate best valid coupon whenever subtotal changes
  useEffect(() => {
    if (!token || !autoCouponEnabled || selectedSeats.length === 0) return;
    let active = true;
    apiRequest<{ bestAuto: { code: string; title: string; discount: number } | null }>(
      '/api/bookings/validate-coupon',
      {
        method: 'POST',
        token,
        body: {
          code: '',
          showtimeId: showtime.id,
          ticketSubtotal,
          foodSubtotal,
        },
      }
    )
      .then((res) => {
        if (active) setAppliedCoupon(res.bestAuto);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, autoCouponEnabled, showtime.id, ticketSubtotal, foodSubtotal, selectedSeats.length]);

  const toggleSeat = (seatId: string) => {
    setError(null);
    if (unavailableSet.has(seatId)) return;
    setSelectedSeats((prev) => {
      if (prev.includes(seatId)) return prev.filter((id) => id !== seatId);
      if (prev.length >= 8) {
        setError('You can reserve up to 8 seats in a single booking.');
        return prev;
      }
      return [...prev, seatId].sort();
    });
  };

  const handleSuggestSeats = () => {
    setError(null);
    const suggested = suggestSmartSeats(partySize, unavailableSet, preferredTier);
    if (suggested.length === 0) {
      setError(`Could not find ${partySize} adjacent seats in this showtime. Try fewer seats.`);
      return;
    }
    setSelectedSeats(suggested);
    if (seatViewMode === 'theater3d' && suggested.length > 0) {
      setFocusSeatRequest({ seatId: suggested[Math.floor(suggested.length / 2)], key: Date.now() });
    }
  };

  const proceedToFood = async () => {
    setError(null);
    if (selectedSeats.length === 0) {
      setError('Please select at least one seat or use Suggest Best Seats.');
      return;
    }
    if (!token || !user) {
      onRequireAuth('Sign in to hold your selected seats and proceed to checkout.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ lockedSeats: string[]; expiresAt: number }>(
        '/api/bookings/lock-seats',
        {
          method: 'POST',
          token,
          body: { showtimeId: showtime.id, seats: selectedSeats },
        }
      );
      setLockExpiresAt(res.expiresAt);
      setStep('food');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not lock seats.');
      onRefreshShowtimes();
    } finally {
      setBusy(false);
    }
  };

  const applyManualCoupon = async () => {
    setCouponError(null);
    if (!token) {
      onRequireAuth('Sign in to apply coupon codes.');
      return;
    }
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    try {
      const res = await apiRequest<{ code: string; title: string; discount: number }>(
        '/api/bookings/validate-coupon',
        {
          method: 'POST',
          token,
          body: {
            code,
            showtimeId: showtime.id,
            ticketSubtotal,
            foodSubtotal,
          },
        }
      );
      setAutoCouponEnabled(false);
      setAppliedCoupon(res);
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Coupon is not eligible.');
    }
  };

  const proceedToPayment = async () => {
    setError(null);
    if (!token || !user) {
      onRequireAuth('Sign in to complete your reservation.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{
        booking: Booking;
        verificationToken: string;
        expiresAt: number;
        paymentConfig: PaymentConfigStatus;
      }>('/api/payments/create-intent', {
        method: 'POST',
        token,
        body: {
          showtimeId: showtime.id,
          seats: selectedSeats,
          foodItems: foodOrderItems.map((f) => ({ foodId: f.foodId, qty: f.qty })),
          couponCode: appliedCoupon?.code || '',
          autoApplyBest: autoCouponEnabled,
        },
      });
      setLockExpiresAt(res.expiresAt);
      setPendingIntent({
        booking: res.booking,
        verificationToken: res.verificationToken,
        paymentConfig: res.paymentConfig,
      });
      setStep('payment');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create payment intent.');
      onRefreshShowtimes();
    } finally {
      setBusy(false);
    }
  };

  const verifyAndConfirmPayment = async () => {
    if (!pendingIntent || !token) return;
    if (!pendingIntent.paymentConfig.liveGatewayConfigured && !sandboxAcknowledged) {
      setError('Please acknowledge Sandbox Verification Mode before continuing.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ booking: Booking }>('/api/payments/verify', {
        method: 'POST',
        token,
        body: {
          bookingId: pendingIntent.booking.id,
          verificationToken: pendingIntent.verificationToken,
          method: paymentMethod,
        },
      });
      onRefreshShowtimes();
      onBookingConfirmed(res.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const foodCategories = ['All', ...Array.from(new Set(foods.map((f) => f.category)))];
  const visibleFoods = foodCategory === 'All' ? foods : foods.filter((f) => f.category === foodCategory);

  const lockMinutesLeft = lockExpiresAt
    ? Math.max(0, Math.ceil((lockExpiresAt - Date.now()) / 60000))
    : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 pb-20">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--mm-border)] pb-5">
        <div>
          <button
            type="button"
            onClick={() => {
              if (step === 'payment') setStep('food');
              else if (step === 'food') setStep('seats');
              else onBack();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--mm-text-muted)] hover:text-[var(--mm-accent-2)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {step === 'seats' ? 'Back to movies' : 'Previous step'}
          </button>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-[var(--mm-text)]">
            {movie.title}
          </h1>
          <p className="mt-1 text-xs text-[var(--mm-text-muted)]">
            {theatre.name} · {showtime.screenName} · {showtime.format} · {formatDateShort(showtime.date)} ·{' '}
            <span className="font-mono tabular-nums text-[var(--mm-accent-2)]">{formatTime12h(showtime.time)}</span>
          </p>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2 text-xs">
          {(['seats', 'food', 'payment'] as const).map((s, idx) => {
            const labels = { seats: '1. Seats', food: '2. Snacks', payment: '3. Payment' };
            const active = step === s;
            const completed =
              (step === 'food' && idx === 0) || (step === 'payment' && idx < 2);
            return (
              <span
                key={s}
                className={`rounded-md px-3 py-1.5 font-medium whitespace-nowrap ${
                  active
                    ? 'bg-[var(--mm-accent)] text-[var(--mm-accent-ink)]'
                    : completed
                    ? 'bg-[var(--mm-surface-elevated)] text-[var(--mm-accent-2)]'
                    : 'bg-[var(--mm-surface-elevated)] text-[#7E7794]'
                }`}
              >
                {labels[s]}
              </span>
            );
          })}
        </div>
      </div>

      {lockMinutesLeft !== null && step !== 'seats' && (
        <p className="mt-4 text-xs text-[var(--mm-accent-2)]">
          Your selected seats ({selectedSeats.join(', ')}) are held on the server for approximately {lockMinutesLeft} min while you check out.
        </p>
      )}

      {error && (
        <div className="mt-4 rounded-lg border border-red-500/35 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_360px]">
        {/* Left Main Area */}
        <div key={step} className="min-w-0 animate-mm-step-forward">
          {step === 'seats' && (
            <div className="rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-5 sm:p-7">
              {/* Smart Seat Suggestion Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--mm-border)] pb-5">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--mm-text)]">Choose your seats</h2>
                  <p className="text-xs text-[var(--mm-text-muted)]">
                    Let us suggest adjacent centre seats for optimal sound & sightlines.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Number of seats"
                    value={partySize}
                    onChange={(e) => setPartySize(Number(e.target.value))}
                    className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-2.5 py-2 text-xs text-[var(--mm-text)]"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Seat' : 'Seats'}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Preferred tier"
                    value={preferredTier}
                    onChange={(e) => setPreferredTier(e.target.value as SeatTier)}
                    className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-2.5 py-2 text-xs text-[var(--mm-text)]"
                  >
                    <option value="Gold">Gold (Centre)</option>
                    <option value="Recliner">Royal Recliner</option>
                    <option value="Silver">Silver</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleSuggestSeats}
                    className="rounded-md border border-[var(--mm-accent-2)] bg-[var(--mm-accent-2-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--mm-text)] transition-colors hover:bg-[var(--mm-accent-2)] hover:text-[#070A12] whitespace-nowrap cursor-pointer"
                  >
                    Suggest Best Seats
                  </button>
                  <div className="inline-flex items-center rounded-md border border-[var(--mm-border)] bg-[var(--mm-bg-deep)] p-0.5">
                    {(
                      [
                        { id: 'theater3d', label: '3D Theater', icon: Box },
                        { id: 'tilt3d', label: '3D Grid', icon: Layers },
                        { id: 'flat', label: 'Flat', icon: Grid2x2 },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => {
                      const active = seatViewMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSeatViewMode(id)}
                          className="inline-flex items-center gap-1 rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--mm-accent)' : 'transparent',
                            color: active ? 'var(--mm-accent-ink)' : 'var(--mm-text-muted)',
                          }}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {seatViewMode === 'theater3d' ? (
                <div className="mt-6 space-y-4">
                  <CinemaHall3D
                    movieTitle={movie.title}
                    theatreName={theatre.name}
                    screenName={showtime.screenName}
                    format={showtime.format}
                    prices={showtime.prices}
                    selectedSeats={selectedSeats}
                    unavailableSet={unavailableSet}
                    onToggleSeat={toggleSeat}
                    focusSeatRequest={focusSeatRequest}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--mm-border)] bg-[var(--mm-bg-deep)] px-3.5 py-2.5 text-xs">
                    <p className="text-[var(--mm-text-muted)]">
                      Click any 3D seat to sit in it & preview screen visibility · Drag to look around.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedSeats.slice(0, 4).map((seatId) => (
                        <button
                          key={seatId}
                          type="button"
                          onClick={() => setFocusSeatRequest({ seatId, key: Date.now() })}
                          className="inline-flex items-center gap-1 rounded border border-[var(--mm-accent)]/45 bg-[var(--mm-accent-soft)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--mm-text)] hover:border-[var(--mm-accent)] cursor-pointer"
                          title={`Preview view from seat ${seatId}`}
                        >
                          <Eye className="h-3 w-3 text-[var(--mm-accent)]" />
                          {seatId} POV
                        </button>
                      ))}
                      {selectedSeats.length > 4 && (
                        <span className="font-mono text-[11px] text-[var(--mm-text-subtle)]">
                          +{selectedSeats.length - 4} more
                        </span>
                      )}
                      {selectedSeats.length === 0 && (
                        <button
                          type="button"
                          onClick={() => setFocusSeatRequest({ seatId: 'E6', key: Date.now() })}
                          className="inline-flex items-center gap-1 rounded border border-[var(--mm-border-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--mm-accent-2)] hover:bg-[var(--mm-accent-2-soft)] cursor-pointer"
                        >
                          <Eye className="h-3 w-3" />
                          Preview Center View (E6)
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Cinema Screen Curve */}
                  <div className="mt-7 flex flex-col items-center">
                    <div className="animate-mm-screen-glow h-2 w-3/4 max-w-md rounded-t-full bg-gradient-to-r from-transparent via-[var(--mm-accent)]/80 to-transparent" />
                    <p className="mt-2 text-[11px] tracking-[0.2em] text-[var(--mm-text-subtle)]">
                      SCREEN THIS WAY
                    </p>
                  </div>

                  {/* Seat Map Grid (with optional 3D Auditorium Perspective) */}
                  <div className="mm-hall-stage mt-7 overflow-x-auto pb-5 pt-2">
                    <div
                      className={`mm-hall-plane mx-auto min-w-[540px] max-w-[660px] space-y-2.5 ${
                        seatViewMode === 'tilt3d' ? 'mm-hall-plane-3d' : ''
                      }`}
                    >
                      {SEAT_ROWS.map((row, rIdx) => {
                        const tier = getRowTier(row);
                        const showTierHeading = rIdx === 0 || getRowTier(SEAT_ROWS[rIdx - 1]) !== tier;
                        return (
                          <div key={row}>
                            {showTierHeading && (
                              <div className="mb-2 mt-4 flex items-center justify-between border-b border-[var(--mm-border)] pb-1 text-[11px] text-[var(--mm-text-muted)] first:mt-0">
                                <span className="font-medium text-[var(--mm-text)]">
                                  {tier === 'Recliner' ? 'Royal Recliner' : tier}
                                </span>
                                <span className="font-mono tabular-nums text-[var(--mm-accent-2)]">
                                  {formatCurrency(showtime.prices[tier])}
                                </span>
                              </div>
                            )}
                            <div className="flex items-center justify-center gap-2">
                              <span className="w-5 text-center font-mono text-xs text-[var(--mm-text-subtle)]">
                                {row}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {Array.from({ length: SEATS_PER_ROW }).map((_, cIdx) => {
                                  const num = cIdx + 1;
                                  const seatId = `${row}${num}`;
                                  const isUnavailable = unavailableSet.has(seatId);
                                  const isSelected = selectedSeats.includes(seatId);
                                  const addAisle = cIdx === 5;
                                  return (
                                    <div key={seatId} className={`flex ${addAisle ? 'mr-4' : ''}`}>
                                      <button
                                        type="button"
                                        disabled={isUnavailable}
                                        onClick={() => toggleSeat(seatId)}
                                        title={`${seatId} · ${tier} · ${formatCurrency(showtime.prices[tier])}${isUnavailable ? ' (Booked)' : ''}`}
                                        aria-label={`Seat ${seatId} ${tier} ${isUnavailable ? 'Booked' : isSelected ? 'Selected' : 'Available'}`}
                                        className={`mm-seat-btn flex h-8 w-8 items-center justify-center rounded-t-md rounded-b-[3px] border text-[10px] font-mono tabular-nums ${
                                          isUnavailable
                                            ? 'cursor-not-allowed border-white/5 bg-[#23202E] text-[#534D65]'
                                            : isSelected
                                            ? 'animate-mm-seat-selected cursor-pointer border-[var(--mm-accent)] bg-[var(--mm-accent)] font-semibold text-[var(--mm-accent-ink)]'
                                            : tier === 'Recliner'
                                            ? 'cursor-pointer border-[var(--mm-accent-2)] bg-[#231A38] text-[var(--mm-text)] hover:border-[var(--mm-accent)]'
                                            : 'cursor-pointer border-white/20 bg-[var(--mm-surface-elevated)] text-[var(--mm-text-muted)] hover:border-[var(--mm-accent)] hover:text-[var(--mm-accent-2)]'
                                        }`}
                                      >
                                        {num}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                              <span className="w-5 text-center font-mono text-xs text-[var(--mm-text-subtle)]">
                                {row}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* Legend */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-5 border-t border-[var(--mm-border)] pt-5 text-xs text-[var(--mm-text-muted)]">
                <span className="flex items-center gap-2">
                  <span className="inline-block h-4 w-4 rounded border border-white/20 bg-[#26344F]" />
                  Silver ({formatCurrency(showtime.prices.Silver)})
                </span>
                <span className="flex items-center gap-2">
                  <span className="inline-block h-4 w-4 rounded border border-white/25 bg-[#382A59]" />
                  Gold ({formatCurrency(showtime.prices.Gold)})
                </span>
                <span className="flex items-center gap-2">
                  <span className="inline-block h-4 w-4 rounded border border-[var(--mm-accent-2)] bg-[#4B1D34]" />
                  Royal Recliner ({formatCurrency(showtime.prices.Recliner)})
                </span>
                <span className="flex items-center gap-2">
                  <span className="inline-block h-4 w-4 rounded border border-[var(--mm-accent)] bg-[var(--mm-accent)]" />
                  Selected
                </span>
                <span className="flex items-center gap-2">
                  <span className="inline-block h-4 w-4 rounded border border-white/5 bg-[#1A1D26]" />
                  Booked / Held
                </span>
              </div>
            </div>
          )}

          {step === 'food' && (
            <div className="rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--mm-border)] pb-4">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--mm-text)]">
                    <Utensils className="h-4 w-4 text-[var(--mm-accent-2)]" />
                    Pre-order snacks & beverages
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--mm-text-muted)]">
                    Optional — skip anytime, or add ₹250+ to unlock SNACKCOMBO (₹100 off).
                  </p>
                </div>
                <div className="flex flex-wrap gap-1 rounded-lg bg-[var(--mm-bg-deep)] p-1">
                  {foodCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFoodCategory(cat)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        foodCategory === cat
                          ? 'bg-[var(--mm-accent)] text-[var(--mm-accent-ink)]'
                          : 'text-[var(--mm-text-muted)] hover:text-[var(--mm-text)]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {visibleFoods.map((item, idx) => {
                  const qty = foodQuantities[item.id] || 0;
                  return (
                    <div
                      key={item.id}
                      style={{ animationDelay: `${Math.min(idx * 45, 360)}ms` }}
                      className="mm-card-hover animate-mm-pop-in flex flex-col justify-between rounded-lg border border-[var(--mm-border)] bg-[var(--mm-surface-elevated)] p-4"
                    >
                      <div>
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[var(--mm-text)]">{item.name}</h3>
                          <span className="font-mono text-sm tabular-nums text-[var(--mm-accent-2)]">
                            {formatCurrency(item.price)}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--mm-text-muted)]">
                          {item.description}
                        </p>
                        <p className="mt-1.5 text-[11px] text-[#867F9B]">
                          {item.category} · {item.veg ? 'Vegetarian' : 'Non-Veg'} · {item.calories}
                        </p>
                      </div>

                      <div className="mt-4 flex justify-end">
                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setFoodQuantities((prev) => ({ ...prev, [item.id]: 1 }))
                            }
                            className="rounded-md border border-[var(--mm-border-strong)] px-3.5 py-1.5 text-xs font-medium text-[var(--mm-accent-2)] hover:bg-[var(--mm-accent-soft)] cursor-pointer"
                          >
                            Add
                          </button>
                        ) : (
                          <div className="flex items-center gap-3 rounded-md border border-[var(--mm-border-strong)] bg-[var(--mm-bg-deep)] px-2 py-1">
                            <button
                              type="button"
                              aria-label={`Remove one ${item.name}`}
                              onClick={() =>
                                setFoodQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: Math.max(0, (prev[item.id] || 0) - 1),
                                }))
                              }
                              className="text-[var(--mm-accent-2)] hover:text-white cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="font-mono text-xs tabular-nums text-[var(--mm-text)]">
                              {qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Add one ${item.name}`}
                              onClick={() =>
                                setFoodQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: Math.min(10, (prev[item.id] || 0) + 1),
                                }))
                              }
                              className="text-[var(--mm-accent-2)] hover:text-white cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 'payment' && pendingIntent && (
            <div className="rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-5 sm:p-7 space-y-6">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-semibold text-[var(--mm-text)]">
                  <ShieldCheck className="h-5 w-5 text-[var(--mm-accent-2)]" />
                  Verify payment
                </h2>
                <p className="mt-1 text-xs text-[var(--mm-text-muted)]">
                  Order reference <span className="font-mono text-[var(--mm-text)]">{pendingIntent.booking.bookingCode}</span> · Seats are locked until verification completes.
                </p>
              </div>

              {/* Honest Payment Gateway Disclosure */}
              {!pendingIntent.paymentConfig.liveGatewayConfigured ? (
                <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
                  <p className="font-semibold text-amber-200">
                    Sandbox Verification Mode — No real money will be charged
                  </p>
                  <p className="mt-1">
                    No live payment gateway key (<span className="font-mono">RAZORPAY_KEY_ID</span> / <span className="font-mono">STRIPE_SECRET_KEY</span>) is configured on this server. Confirming below runs a signed server-side sandbox verification so you can test QR ticket generation, booking history, and analytics honestly.
                  </p>
                  <label className="mt-3 flex items-center gap-2 text-amber-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sandboxAcknowledged}
                      onChange={(e) => setSandboxAcknowledged(e.target.checked)}
                      className="rounded border-amber-400"
                    />
                    <span>I understand this is a test verification and no live payment occurs.</span>
                  </label>
                </div>
              ) : (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-100">
                  Connected to live payment provider: <strong>{pendingIntent.paymentConfig.providerName}</strong>.
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-[var(--mm-text-muted)]">Select payment method</p>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {(['UPI', 'Credit / Debit Card', 'Net Banking'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`rounded-lg border px-4 py-3 text-xs font-medium transition-colors cursor-pointer ${
                        paymentMethod === m
                          ? 'border-[var(--mm-accent)] bg-[var(--mm-accent-soft)] text-[var(--mm-accent-2)]'
                          : 'border-[var(--mm-border)] bg-[var(--mm-bg)] text-[var(--mm-text-muted)] hover:border-white/25'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={verifyAndConfirmPayment}
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-md bg-[var(--mm-accent)] px-5 py-3 text-sm font-semibold text-[var(--mm-accent-ink)] transition-colors hover:bg-[var(--mm-accent-hover)] disabled:opacity-50 cursor-pointer"
              >
                <Ticket className="h-4 w-4" />
                {busy
                  ? 'Verifying signature…'
                  : pendingIntent.paymentConfig.liveGatewayConfigured
                  ? `Pay & Confirm ${formatCurrency(pendingIntent.booking.totalAmount)}`
                  : `Verify in Sandbox & Issue QR Ticket (${formatCurrency(pendingIntent.booking.totalAmount)})`}
              </button>
            </div>
          )}
        </div>

        {/* Right Sticky Order Summary */}
        <aside className="h-fit rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-5 sm:p-6 lg:sticky lg:top-24">
          <h2 className="font-display text-xl font-semibold text-[var(--mm-text)]">Booking summary</h2>

          <div className="mt-4 space-y-3 border-b border-[var(--mm-border)] pb-4 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-[var(--mm-text-subtle)]">Selected seats</span>
              <span className="font-mono text-right text-[var(--mm-text)]">
                {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None yet'}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[var(--mm-text-subtle)]">Tickets ({selectedSeats.length})</span>
              <span className="font-mono tabular-nums text-[var(--mm-text)]">
                {formatCurrency(ticketSubtotal)}
              </span>
            </div>
            {foodOrderItems.length > 0 && (
              <div className="space-y-1 pt-1">
                {foodOrderItems.map((item) => (
                  <div key={item.foodId} className="flex justify-between gap-2 text-[var(--mm-text-muted)]">
                    <span className="truncate">
                      {item.qty}× {item.name}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatCurrency(item.price * item.qty)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="text-[var(--mm-text-subtle)]">Convenience fee (₹28/seat)</span>
              <span className="font-mono tabular-nums text-[var(--mm-text)]">
                {formatCurrency(convenienceFee)}
              </span>
            </div>
            {appliedCoupon && appliedCoupon.discount > 0 && (
              <div className="flex justify-between gap-2 text-emerald-300">
                <span>Discount ({appliedCoupon.code})</span>
                <span className="font-mono tabular-nums">
                  -{formatCurrency(appliedCoupon.discount)}
                </span>
              </div>
            )}
          </div>

          {/* Coupon Entry */}
          {step !== 'payment' && selectedSeats.length > 0 && (
            <div className="mt-4 border-b border-[var(--mm-border)] pb-4">
              <p className="text-xs font-medium text-[var(--mm-text-muted)]">Promo code</p>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="MAGIC20"
                  className="flex-1 rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 font-mono text-xs text-[var(--mm-text)] placeholder:text-[#655F78] focus:border-[var(--mm-accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={applyManualCoupon}
                  className="rounded-md border border-white/15 px-3 py-2 text-xs font-medium text-[var(--mm-text)] hover:border-[var(--mm-accent)] cursor-pointer"
                >
                  Apply
                </button>
              </div>
              {couponError && <p className="mt-1.5 text-[11px] text-red-300">{couponError}</p>}
              {coupons.length > 0 && (
                <p className="mt-2 text-[11px] text-[var(--mm-text-subtle)]">
                  Available: {coupons.map((c) => c.code).join(' · ')}
                </p>
              )}
            </div>
          )}

          <div className="mt-4 flex items-baseline justify-between">
            <span className="text-sm font-semibold text-[var(--mm-text)]">Total payable</span>
            <span className="font-mono text-xl font-semibold tabular-nums text-[var(--mm-accent-2)]">
              {formatCurrency(pendingIntent && step === 'payment' ? pendingIntent.booking.totalAmount : estimatedTotal)}
            </span>
          </div>

          {step === 'seats' && (
            <button
              type="button"
              disabled={busy || selectedSeats.length === 0}
              onClick={proceedToFood}
              className="mt-5 w-full rounded-md bg-[var(--mm-accent)] px-4 py-3 text-sm font-semibold text-[var(--mm-accent-ink)] transition-colors hover:bg-[var(--mm-accent-hover)] disabled:opacity-45 cursor-pointer"
            >
              {busy ? 'Locking seats…' : 'Continue to Snacks'}
            </button>
          )}
          {step === 'food' && (
            <button
              type="button"
              disabled={busy}
              onClick={proceedToPayment}
              className="mt-5 w-full rounded-md bg-[var(--mm-accent)] px-4 py-3 text-sm font-semibold text-[var(--mm-accent-ink)] transition-colors hover:bg-[var(--mm-accent-hover)] disabled:opacity-45 cursor-pointer"
            >
              {busy ? 'Preparing checkout…' : foodOrderItems.length > 0 ? 'Proceed to Payment' : 'Skip Snacks & Pay'}
            </button>
          )}

          <a
            href={getBmsDirectMovieSearchUrl(movie.title, theatre.city)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-md border border-[var(--mm-border-strong)] bg-[var(--mm-bg-deep)] px-3 py-2 text-xs font-medium text-[var(--mm-text-muted)] transition-colors hover:border-[var(--mm-accent)] hover:text-[var(--mm-text)]"
          >
            Compare / Book on BookMyShow
            <ExternalLink className="h-3.5 w-3.5 text-[var(--mm-accent-2)]" />
          </a>
        </aside>
      </div>
    </div>
  );
}
