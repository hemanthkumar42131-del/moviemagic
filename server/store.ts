import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  Booking,
  Coupon,
  FoodItem,
  Movie,
  MovieLanguage,
  Review,
  Showtime,
  Theatre,
} from '../src/types.ts';
import {
  INITIAL_COUPONS,
  INITIAL_FOODS,
  INITIAL_MOVIES,
  INITIAL_REVIEWS,
  INITIAL_THEATRES,
  SHOWTIME_ASSIGNMENTS,
  buildInitialShowtimes,
  buildShowtimesForMovieIds,
} from '../src/data/seed.ts';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  preferredLanguages: MovieLanguage[];
  favouriteGenres: string[];
  favouriteMovieIds: string[];
  role: 'user' | 'admin';
  createdAt: string;
}

export interface PersistedDatabase {
  movies: Movie[];
  theatres: Theatre[];
  showtimes: Showtime[];
  foods: FoodItem[];
  coupons: Coupon[];
  reviews: Review[];
  bookings: Booking[];
  users: StoredUser[];
  adminCredentialHash: string | null;
  adminEmail: string | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'moviemagic.json');

// Session signing secret stays in server memory if SESSION_SECRET is not set.
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const LOCK_DURATION_MS = 1000 * 60 * 10; // 10 minutes

let cachedDb: PersistedDatabase | null = null;

function createSeedDatabase(): PersistedDatabase {
  return {
    movies: structuredClone(INITIAL_MOVIES),
    theatres: structuredClone(INITIAL_THEATRES),
    showtimes: buildInitialShowtimes(),
    foods: structuredClone(INITIAL_FOODS),
    coupons: structuredClone(INITIAL_COUPONS),
    reviews: structuredClone(INITIAL_REVIEWS),
    bookings: [],
    users: [],
    adminCredentialHash: null,
    adminEmail: null,
  };
}

function syncMissingSeedEntries(db: PersistedDatabase): boolean {
  let changed = false;
  const existingMovieIds = new Set(db.movies.map((m) => m.id));
  const newlyAddedMovieIds: string[] = [];

  for (const seedMovie of INITIAL_MOVIES) {
    if (!existingMovieIds.has(seedMovie.id)) {
      newlyAddedMovieIds.push(seedMovie.id);
      existingMovieIds.add(seedMovie.id);
    }
  }

  if (newlyAddedMovieIds.length > 0) {
    const moviesToInsert = INITIAL_MOVIES.filter((m) => newlyAddedMovieIds.includes(m.id)).map((m) =>
      structuredClone(m),
    );
    db.movies.unshift(...moviesToInsert);
    const existingShowtimeIds = new Set(db.showtimes.map((s) => s.id));
    const existingSlotKeys = new Set(
      db.showtimes.map((s) => `${s.movieId}|${s.theatreId}|${s.date}|${s.time}`),
    );
    const extraShowtimes = buildShowtimesForMovieIds(newlyAddedMovieIds, existingShowtimeIds).filter(
      (s) => !existingSlotKeys.has(`${s.movieId}|${s.theatreId}|${s.date}|${s.time}`),
    );
    if (extraShowtimes.length > 0) {
      db.showtimes.push(...extraShowtimes);
    }
    changed = true;
  }

  const existingReviewIds = new Set(db.reviews.map((r) => r.id));
  for (const seedReview of INITIAL_REVIEWS) {
    if (!existingReviewIds.has(seedReview.id)) {
      db.reviews.push(structuredClone(seedReview));
      existingReviewIds.add(seedReview.id);
      changed = true;
    }
  }

  // Enforce max 2 screens per theatre across all locations and normalize showtime labels.
  for (const theatre of db.theatres) {
    const capped = Math.min(2, Math.max(1, Number(theatre.screens) || 2));
    if (theatre.screens !== capped) {
      theatre.screens = capped;
      changed = true;
    }
  }

  const assignmentScreenByPair = new Map<string, { screen: string; format: Showtime['format'] }>();
  for (const a of SHOWTIME_ASSIGNMENTS) {
    assignmentScreenByPair.set(`${a.movieId}|${a.theatreId}`, {
      screen: a.screen,
      format: a.format,
    });
  }

  const formatShort = (fmt: Showtime['format']): string => {
    if (fmt === 'IMAX 3D') return 'IMAX';
    if (fmt === 'Dolby Atmos') return 'Atmos';
    if (fmt === '2D Laser') return 'Laser';
    return '4DX';
  };

  for (const show of db.showtimes) {
    const mapped = assignmentScreenByPair.get(`${show.movieId}|${show.theatreId}`);
    if (mapped) {
      if (show.screenName !== mapped.screen || show.format !== mapped.format) {
        show.screenName = mapped.screen;
        show.format = mapped.format;
        changed = true;
      }
      continue;
    }
    const lower = (show.screenName || '').toLowerCase();
    const num = lower.includes('screen 2') || lower.includes('audi 2') || lower.includes('audi 4') ? 2 : 1;
    const normalized = `Screen ${num} · ${formatShort(show.format)}`;
    if (show.screenName !== normalized) {
      show.screenName = normalized;
      changed = true;
    }
  }

  return changed;
}

export function getDb(): PersistedDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as PersistedDatabase;
      if (parsed && Array.isArray(parsed.movies) && Array.isArray(parsed.showtimes)) {
        cachedDb = parsed;
        pruneExpiredLocks(cachedDb);
        if (syncMissingSeedEntries(cachedDb)) {
          saveDb();
        }
        return cachedDb;
      }
    }
  } catch {
    // Fall through to clean seed
  }
  cachedDb = createSeedDatabase();
  saveDb();
  return cachedDb;
}

export function saveDb(): void {
  if (!cachedDb) return;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(cachedDb, null, 2), 'utf8');
    fs.renameSync(tmpPath, DB_PATH);
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

export function pruneExpiredLocks(db: PersistedDatabase): void {
  const now = Date.now();
  for (const show of db.showtimes) {
    if (!show.lockedSeats) continue;
    for (const [seatId, lock] of Object.entries(show.lockedSeats)) {
      if (lock.expiresAt <= now) {
        delete show.lockedSeats[seatId];
      }
    }
  }
}

export function getLockDurationMs(): number {
  return LOCK_DURATION_MS;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export interface SessionPayload {
  uid: string;
  role: 'user' | 'admin';
  email: string;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function signPaymentToken(bookingId: string, amount: number): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`pay:${bookingId}:${amount}`)
    .digest('hex');
}

export function verifyPaymentToken(bookingId: string, amount: number, token: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const expected = signPaymentToken(bookingId, amount);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sanitizeUser(u: StoredUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    preferredLanguages: u.preferredLanguages,
    favouriteGenres: u.favouriteGenres,
    favouriteMovieIds: u.favouriteMovieIds,
    role: u.role,
    createdAt: u.createdAt,
  };
}

export function getAdminEnvCode(): string {
  return (process.env.ADMIN_SETUP_CODE || '').trim();
}
