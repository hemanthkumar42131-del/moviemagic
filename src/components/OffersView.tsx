import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { formatCurrency, formatDateShort } from '../lib/api.ts';
import type { Coupon } from '../types.ts';
import { Tilt3DCard } from './Tilt3DCard.tsx';

interface OffersViewProps {
  coupons: Coupon[];
  onBrowseMovies: () => void;
}

export function OffersView({ coupons, onBrowseMovies }: OffersViewProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 pb-20">
      <div className="border-b border-[var(--mm-border)] pb-6">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--mm-text)]">
          Offers & coupons
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[var(--mm-text-muted)]">
          Valid offers are automatically applied at checkout to give you the highest discount. You can also enter any code manually during booking.
        </p>
      </div>

      {coupons.length === 0 ? (
        <div className="mt-10 rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-8 text-sm text-[var(--mm-text-muted)]">
          No promotional offers are currently active.
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          {coupons.map((c, idx) => (
            <Tilt3DCard
              key={c.code}
              maxTilt={7}
              liftPx={6}
              className="rounded-xl animate-mm-pop-in"
              style={{ animationDelay: `${Math.min(idx * 70, 420)}ms` }}
            >
            <article
              className="mm-sheen-card flex h-full flex-col justify-between rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-6"
            >
              <div>
                <p className="text-xs font-medium text-[var(--mm-accent-2)]">
                  {c.type === 'percent' ? `${c.value}% Off` : `Flat ${formatCurrency(c.value)} Off`}
                  {c.applicableFormat ? ` · ${c.applicableFormat} Only` : ''}
                  {c.firstBookingOnly ? ' · First Booking' : ''}
                </p>
                <h2 className="mt-2 font-display text-2xl font-semibold text-[var(--mm-text)]">
                  {c.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--mm-text-muted)]">{c.description}</p>
                <p className="mt-3 text-xs text-[var(--mm-text-subtle)]">
                  Min order {formatCurrency(c.minAmount)} · Max savings {formatCurrency(c.maxDiscount)} · Valid until{' '}
                  <span className="tabular-nums">{formatDateShort(c.validUntil)}</span>
                </p>
              </div>

              <div className="mt-6 flex items-center justify-between gap-3 border-t border-[var(--mm-border)] pt-4">
                <div className="font-mono text-sm font-semibold tracking-wider text-[var(--mm-text)]">
                  {c.code}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleCopy(c.code)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-1.5 text-xs font-medium text-[var(--mm-text)] hover:border-[var(--mm-accent)] cursor-pointer"
                  >
                    {copiedCode === c.code ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Code
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onBrowseMovies}
                    className="text-xs font-semibold text-[var(--mm-accent-2)] hover:underline cursor-pointer"
                  >
                    Book Now
                  </button>
                </div>
              </div>
            </article>
            </Tilt3DCard>
          ))}
        </div>
      )}
    </div>
  );
}
