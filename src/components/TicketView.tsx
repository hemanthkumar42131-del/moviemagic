import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, CheckCircle2, ExternalLink, LocateFixed, Printer, Route as RouteIcon } from 'lucide-react';
import { formatCurrency, formatDateShort, formatTime12h } from '../lib/api.ts';
import { buildGoogleMapsDirectionsUrl, type LiveGeoSnapshot } from '../lib/geo.ts';
import type { Booking, Theatre } from '../types.ts';
import { GoogleTheatreMap } from './GoogleTheatreMap.tsx';
import { Tilt3DCard } from './Tilt3DCard.tsx';

interface TicketViewProps {
  booking: Booking;
  theatre?: Theatre;
  liveLocation: LiveGeoSnapshot | null;
  isTrackingLive: boolean;
  onStartLiveTracking: () => void;
  onGoTickets: () => void;
  onGoDashboard: () => void;
  onGoHome: () => void;
}

export function TicketView({
  booking,
  theatre,
  liveLocation,
  isTrackingLive,
  onStartLiveTracking,
  onGoTickets,
  onGoDashboard,
  onGoHome,
}: TicketViewProps) {
  const isCancelled = booking.status === 'CANCELLED';
  const [showLiveMap, setShowLiveMap] = useState(Boolean(theatre && !isCancelled));

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 pb-20 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={onGoTickets}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--mm-text-muted)] hover:text-[var(--mm-accent-2)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            My Tickets
          </button>
          <button
            type="button"
            onClick={onGoDashboard}
            className="text-xs font-medium text-[var(--mm-text-subtle)] hover:text-[var(--mm-text)] cursor-pointer"
          >
            Dashboard
          </button>
        </div>
        <div className="flex items-center gap-3 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3.5 py-2 text-xs font-medium text-[var(--mm-text)] hover:border-[var(--mm-accent)] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Ticket
          </button>
        </div>
      </div>

      {!isCancelled && (
        <div
          className="animate-mm-fade-up flex flex-wrap items-center justify-between gap-4 rounded-xl border px-5 py-4"
          style={{
            borderColor: 'var(--mm-border-strong)',
            backgroundColor: 'var(--mm-surface)',
          }}
        >
          <div className="flex items-center gap-3.5">
            <div
              className="mm-confirm-seal flex h-11 w-11 shrink-0 items-center justify-center rounded-full border"
              style={{
                borderColor: 'var(--mm-accent)',
                backgroundColor: 'var(--mm-accent-soft)',
                color: 'var(--mm-accent)',
              }}
            >
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="font-display text-lg font-semibold text-[var(--mm-text)]">
                Your seats are confirmed
              </p>
              <p className="text-xs text-[var(--mm-text-muted)]">
                {booking.paymentMode === 'SANDBOX_VERIFICATION'
                  ? 'Sandbox verified digital pass ready to scan at the cinema entrance.'
                  : 'Digital QR ticket issued and ready to scan at the cinema entrance.'}
              </p>
            </div>
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--mm-accent)]">
            {booking.bookingCode}
          </span>
        </div>
      )}

      {/* Interactive 3D Holographic Ticket Card */}
      <Tilt3DCard maxTilt={6} liftPx={6} className="rounded-xl">
        <div className="mm-gold-gradient-border rounded-xl">
        <article className="animate-mm-ticket-unfurl overflow-hidden rounded-[11px] bg-[var(--mm-surface)] shadow-2xl">
          {/* Ticket Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-dashed border-white/15 bg-[var(--mm-surface-elevated)] p-6 sm:p-8">
            <div>
              <p className="text-xs font-medium text-[var(--mm-accent-2)]">
                {isCancelled
                  ? 'Booking Cancelled'
                  : booking.paymentMode === 'SANDBOX_VERIFICATION'
                  ? 'Sandbox Verified Digital Ticket'
                  : 'Confirmed Digital Ticket'}
              </p>
              <h1 className="mt-1 font-display text-3xl font-semibold text-[var(--mm-text)]">
                {booking.movieTitle}
              </h1>
              <p className="mt-1 text-sm text-[var(--mm-text-muted)]">
                {booking.movieLanguage} · {booking.format} · {booking.screenName}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[11px] text-[var(--mm-text-subtle)]">Booking ID</p>
              <p className="font-mono text-base font-semibold tabular-nums text-[var(--mm-accent-2)]">
                {booking.bookingCode}
              </p>
            </div>
          </div>

          {/* Ticket Body + QR */}
          <div className="grid grid-cols-1 gap-8 p-6 sm:grid-cols-[1fr_200px] sm:p-8">
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-[11px] text-[var(--mm-text-subtle)]">Date</p>
                  <p className="mt-0.5 font-medium tabular-nums text-[var(--mm-text)]">
                    {formatDateShort(booking.showDate)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--mm-text-subtle)]">Showtime</p>
                  <p className="mt-0.5 font-mono font-medium tabular-nums text-[var(--mm-text)]">
                    {formatTime12h(booking.showTime)}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-[11px] text-[var(--mm-text-subtle)]">Theatre</p>
                  <p className="mt-0.5 font-medium text-[var(--mm-text)]">{booking.theatreName}</p>
                  <p className="text-xs text-[var(--mm-text-muted)]">{booking.theatreAddress}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-[11px] text-[var(--mm-text-subtle)]">Seats</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-[var(--mm-accent-2)]">
                    {booking.seats.map((s) => `${s.id} (${s.tier})`).join(', ')}
                  </p>
                </div>
              </div>

              {booking.foodItems.length > 0 && (
                <div className="border-t border-[var(--mm-border)] pt-4 text-xs">
                  <p className="font-medium text-[var(--mm-text)]">Food & beverage pre-order</p>
                  <div className="mt-2 space-y-1 text-[var(--mm-text-muted)]">
                    {booking.foodItems.map((item) => (
                      <div key={item.foodId} className="flex justify-between">
                        <span>
                          {item.qty}× {item.name}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatCurrency(item.price * item.qty)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-t border-[var(--mm-border)] pt-4 space-y-1 text-xs">
                <div className="flex justify-between text-[var(--mm-text-muted)]">
                  <span>Tickets + convenience fee</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(booking.ticketSubtotal + booking.convenienceFee)}
                  </span>
                </div>
                {booking.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-300">
                    <span>Discount ({booking.couponCode})</span>
                    <span className="font-mono tabular-nums">
                      -{formatCurrency(booking.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-1.5 text-sm font-semibold text-[var(--mm-text)]">
                  <span>Total Paid</span>
                  <span className="font-mono tabular-nums text-[var(--mm-accent-2)]">
                    {formatCurrency(booking.totalAmount)}
                  </span>
                </div>
                <p className="pt-2 text-[11px] text-[var(--mm-text-subtle)]">
                  Ref: <span className="font-mono">{booking.paymentReference}</span> · {booking.notificationStatus}
                </p>
                {isCancelled && booking.refundAmount !== undefined && (
                  <p className="text-xs text-amber-300">
                    Cancellation refund estimate: {formatCurrency(booking.refundAmount)}
                  </p>
                )}
              </div>
            </div>

            <div
              className="animate-mm-pop-in flex flex-col items-center justify-center rounded-xl border border-[var(--mm-border)] bg-[#F8F7F4] p-4 text-center"
              style={{ animationDelay: '220ms' }}
            >
              {booking.qrPayload && !isCancelled ? (
                <QRCodeSVG
                  value={booking.qrPayload}
                  size={156}
                  level="M"
                  bgColor="#F8F7F4"
                  fgColor="#09090D"
                />
              ) : (
                <div className="flex h-[156px] w-[156px] items-center justify-center text-xs font-medium text-neutral-600">
                  {isCancelled ? 'Ticket Voided' : 'Pending Verification'}
                </div>
              )}
              <p className="mt-2 font-mono text-[11px] font-semibold text-[#09090D]">
                {booking.bookingCode}
              </p>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--mm-border)] bg-[var(--mm-bg-deep)] px-6 py-4 print:hidden">
            <div className="flex flex-wrap items-center gap-4">
              {theatre && !isCancelled && (
                <button
                  type="button"
                  onClick={() => setShowLiveMap((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--mm-accent)] hover:underline cursor-pointer"
                >
                  <RouteIcon className="h-3.5 w-3.5" />
                  {showLiveMap ? 'Hide Route Map' : 'Show Live Route Map'}
                </button>
              )}
              {theatre && (
                <a
                  href={buildGoogleMapsDirectionsUrl(
                    theatre.lat,
                    theatre.lng,
                    theatre.name,
                    liveLocation?.coords ?? null
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--mm-accent-2)] hover:underline"
                >
                  Open in Google Maps
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={onGoHome}
              className="text-xs font-semibold text-[var(--mm-accent-2)] hover:underline cursor-pointer"
            >
              Book another show
            </button>
          </div>
        </article>
        </div>
      </Tilt3DCard>

      {/* Embedded Live Google Maps Route Preview */}
      {theatre && !isCancelled && showLiveMap && (
        <section className="space-y-3 print:hidden animate-mm-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--mm-text)]">
                Live route to {theatre.name}
              </h2>
              <p className="text-xs text-[var(--mm-text-muted)]">
                {liveLocation
                  ? 'Showing live route from your GPS location.'
                  : 'Enable live GPS tracking to plot your real-time route to the theatre.'}
              </p>
            </div>
            {!isTrackingLive && (
              <button
                type="button"
                onClick={onStartLiveTracking}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--mm-border-strong)] bg-[var(--mm-surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--mm-accent)] hover:bg-[var(--mm-surface-elevated)] cursor-pointer"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                Track Live
              </button>
            )}
          </div>
          <GoogleTheatreMap
            theatres={[theatre]}
            activeTheatre={theatre}
            liveLocation={liveLocation}
            isTrackingLive={isTrackingLive}
            followUser={false}
            showRoute={Boolean(liveLocation)}
            heightClassName="h-[290px] min-h-[260px]"
            compact
          />
        </section>
      )}
    </div>
  );
}
