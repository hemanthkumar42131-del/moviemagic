import type { SeatTier } from '../types.ts';

export const SEAT_ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'] as const;
export const SEATS_PER_ROW = 12;

export function getRowTier(row: string): SeatTier {
  if (row === 'A' || row === 'B') return 'Silver';
  if (row === 'G' || row === 'H') return 'Recliner';
  return 'Gold';
}

export function getSeatTierFromId(seatId: string): SeatTier {
  return getRowTier(seatId.charAt(0).toUpperCase());
}

/**
 * Recommends the best contiguous centre seats in preferred rows (Gold E/D/F, then Recliner G, then Silver).
 */
export function suggestSmartSeats(
  count: number,
  unavailable: Set<string>,
  preferredTier?: SeatTier
): string[] {
  const qty = Math.min(8, Math.max(1, count));
  const rowOrder =
    preferredTier === 'Recliner'
      ? ['G', 'H', 'F', 'E', 'D', 'C', 'B', 'A']
      : preferredTier === 'Silver'
      ? ['B', 'A', 'C', 'D', 'E', 'F', 'G', 'H']
      : ['E', 'D', 'F', 'C', 'G', 'H', 'B', 'A'];

  const idealCentre = (SEATS_PER_ROW + 1) / 2;

  let bestBlock: string[] = [];
  let bestScore = Infinity;

  for (let rIdx = 0; rIdx < rowOrder.length; rIdx++) {
    const row = rowOrder[rIdx];
    for (let start = 1; start <= SEATS_PER_ROW - qty + 1; start++) {
      const candidate: string[] = [];
      let blocked = false;
      for (let offset = 0; offset < qty; offset++) {
        const id = `${row}${start + offset}`;
        if (unavailable.has(id)) {
          blocked = true;
          break;
        }
        candidate.push(id);
      }
      if (blocked) continue;
      // Avoid crossing the centre aisle if possible for small pairs
      const spansAisle = start <= 6 && start + qty - 1 >= 7;
      const mid = start + (qty - 1) / 2;
      const distScore = Math.abs(mid - idealCentre) * 2 + rIdx * 3.5 + (spansAisle && qty <= 3 ? 1.8 : 0);
      if (distScore < bestScore) {
        bestScore = distScore;
        bestBlock = candidate;
      }
    }
  }
  return bestBlock;
}
