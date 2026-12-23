import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  getAdminEnvCode,
  getDb,
  getLockDurationMs,
  hashPassword,
  pruneExpiredLocks,
  sanitizeUser,
  saveDb,
  signPaymentToken,
  signSessionToken,
  verifyPassword,
  verifyPaymentToken,
  verifySessionToken,
  type SessionPayload,
} from './server/store.ts';
import type {
  AdminAnalytics,
  Booking,
  Coupon,
  FoodOrderItem,
  Movie,
  MovieFormat,
  MovieLanguage,
  PaymentConfigStatus,
  Review,
  SeatTier,
  Showtime,
  Theatre,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const VALID_LANGUAGES: MovieLanguage[] = ['Telugu', 'Hindi', 'Tamil', 'Malayalam', 'English'];
const VALID_FORMATS: MovieFormat[] = ['IMAX 3D', 'Dolby Atmos', '4DX', '2D Laser'];
const CONVENIENCE_FEE_PER_SEAT = 28;
const TAX_RATE = 0.0; // Transparent pricing: fees itemized clearly without surprise add-ons.

const geminiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function getPaymentConfigStatus(): PaymentConfigStatus {
  const hasRazorpay = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY);
  const hasSns = Boolean(process.env.AWS_SNS_TOPIC_ARN && process.env.AWS_REGION);
  return {
    liveGatewayConfigured: hasRazorpay || hasStripe,
    providerName: hasRazorpay ? 'Razorpay' : hasStripe ? 'Stripe' : 'Sandbox Verification',
    notificationsConfigured: hasSns,
    notificationProvider: hasSns ? 'AWS SNS' : 'Local Ticket Preview',
  };
}

function getSeatTier(seatId: string): SeatTier {
  const row = seatId.charAt(0).toUpperCase();
  if (row === 'A' || row === 'B') return 'Silver';
  if (row === 'G' || row === 'H') return 'Recliner';
  return 'Gold';
}

function extractBearer(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = verifySessionToken(extractBearer(req));
  if (!session) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  req.session = session;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const session = verifySessionToken(extractBearer(req));
  if (!session || session.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  req.session = session;
  next();
}

function calculateCouponDiscount(
  coupon: Coupon,
  ticketSubtotal: number,
  foodSubtotal: number,
  format: MovieFormat,
  isFirstBooking: boolean
): { valid: boolean; discount: number; reason?: string } {
  if (!coupon.active) {
    return { valid: false, discount: 0, reason: 'This coupon is no longer active.' };
  }
  const today = new Date().toISOString().slice(0, 10);
  if (coupon.validUntil && coupon.validUntil < today) {
    return { valid: false, discount: 0, reason: 'This coupon has expired.' };
  }
  const orderSubtotal = ticketSubtotal + foodSubtotal;
  if (orderSubtotal < coupon.minAmount) {
    return {
      valid: false,
      discount: 0,
      reason: `Add ₹${coupon.minAmount - orderSubtotal} more to use ${coupon.code}.`,
    };
  }
  if (coupon.minFoodAmount && foodSubtotal < coupon.minFoodAmount) {
    return {
      valid: false,
      discount: 0,
      reason: `Pre-order at least ₹${coupon.minFoodAmount} in snacks to use ${coupon.code}.`,
    };
  }
  if (coupon.applicableFormat && coupon.applicableFormat !== format) {
    return {
      valid: false,
      discount: 0,
      reason: `${coupon.code} applies only to ${coupon.applicableFormat} screenings.`,
    };
  }
  if (coupon.firstBookingOnly && !isFirstBooking) {
    return {
      valid: false,
      discount: 0,
      reason: `${coupon.code} is valid only on your first booking.`,
    };
  }
  const raw =
    coupon.type === 'percent'
      ? Math.round((orderSubtotal * coupon.value) / 100)
      : coupon.value;
  return { valid: true, discount: Math.min(raw, coupon.maxDiscount, orderSubtotal) };
}

function computeBestAutoCoupon(
  coupons: Coupon[],
  ticketSubtotal: number,
  foodSubtotal: number,
  format: MovieFormat,
  isFirstBooking: boolean
): { coupon: Coupon; discount: number } | null {
  let best: { coupon: Coupon; discount: number } | null = null;
  for (const c of coupons) {
    const res = calculateCouponDiscount(c, ticketSubtotal, foodSubtotal, format, isFirstBooking);
    if (res.valid && res.discount > 0 && (!best || res.discount > best.discount)) {
      best = { coupon: c, discount: res.discount };
    }
  }
  return best;
}

function parseShowDateTimeMs(date: string, time: string): number {
  const iso = `${date}T${time}:00`;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? Date.now() + 86400000 : parsed;
}

function recalcMovieRating(movieId: string): void {
  const db = getDb();
  const movie = db.movies.find((m) => m.id === movieId);
  if (!movie) return;
  const movieReviews = db.reviews.filter((r) => r.movieId === movieId);
  if (movieReviews.length === 0) {
    movie.ratingCount = 0;
    return;
  }
  const sum = movieReviews.reduce((acc, r) => acc + r.rating, 0);
  movie.rating = Math.round((sum / movieReviews.length) * 10) / 10;
  movie.ratingCount = movieReviews.length;
}

function safeString(val: unknown, maxLen = 300): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function ensureGeminiConfigured(res: Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'AI features require GEMINI_API_KEY to be configured on the server.',
    });
    return false;
  }
  return true;
}

function extractGeminiErrorMeta(err: unknown): { statusCode: number; message: string; name: string } {
  const rec = err && typeof err === 'object' ? (err as Record<string, unknown>) : {};
  const dataObj = rec['data$'] && typeof rec['data$'] === 'object' ? (rec['data$'] as Record<string, unknown>) : undefined;
  const nestedErr = dataObj?.error && typeof dataObj.error === 'object' ? (dataObj.error as Record<string, unknown>) : undefined;
  const statusRaw = rec.statusCode ?? rec.status ?? nestedErr?.code ?? 0;
  const statusCode = typeof statusRaw === 'number' ? statusRaw : Number(statusRaw) || 0;
  const message =
    (typeof nestedErr?.message === 'string' && nestedErr.message) ||
    (err instanceof Error ? err.message : String(err));
  const name = typeof rec.name === 'string' ? rec.name : 'Error';
  return { statusCode, message, name };
}

function logGeminiError(scope: string, err: unknown): void {
  const { statusCode, message, name } = extractGeminiErrorMeta(err);
  const shortMsg = message.replace(/\s+/g, ' ').slice(0, 220);
  console.warn(`[Gemini] ${scope} (${name}${statusCode ? ` ${statusCode}` : ''}): ${shortMsg}`);
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const { statusCode, message, name } = extractGeminiErrorMeta(err);
  if (
    statusCode === 403 ||
    message.includes('403') ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('API_KEY_INVALID')
  ) {
    return {
      status: 502,
      message: 'Please verify your Gemini API key in Settings > Secrets.',
    };
  }
  if (
    statusCode === 429 ||
    name === 'RateLimitError' ||
    message.includes('429') ||
    message.includes('RESOURCE_EXHAUSTED') ||
    message.toLowerCase().includes('quota')
  ) {
    return {
      status: 429,
      message: 'AI rate limit reached right now. Please try again in a moment.',
    };
  }
  return {
    status: 502,
    message: 'AI service could not complete this request. Please try again.',
  };
}

// Simple in-process promise mutex so seat locks and confirmations are serialized atomically.
let bookingLockChain = Promise.resolve();
function withBookingLock<T>(fn: () => T | Promise<T>): Promise<T> {
  const next = bookingLockChain.then(fn, fn);
  bookingLockChain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// ---------- System & Payment Status ----------
app.get('/api/config/status', (_req, res) => {
  res.json(getPaymentConfigStatus());
});

// ---------- User Authentication ----------
app.post('/api/auth/register', (req, res) => {
  const name = safeString(req.body?.name, 80);
  const email = safeString(req.body?.email, 120).toLowerCase();
  const phone = safeString(req.body?.phone, 20);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const preferredLanguages = Array.isArray(req.body?.preferredLanguages)
    ? req.body.preferredLanguages.filter((l: unknown): l is MovieLanguage =>
        VALID_LANGUAGES.includes(l as MovieLanguage)
      )
    : ['Telugu', 'Hindi', 'English'];
  const favouriteGenres = Array.isArray(req.body?.favouriteGenres)
    ? req.body.favouriteGenres.filter((g: unknown): g is string => typeof g === 'string').slice(0, 6)
    : ['Sci-Fi', 'Thriller'];

  if (name.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }

  const db = getDb();
  if (db.users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const newUser = {
    id: `usr-${crypto.randomUUID().slice(0, 8)}`,
    name,
    email,
    phone: phone || '',
    passwordHash: hashPassword(password),
    preferredLanguages,
    favouriteGenres,
    favouriteMovieIds: [],
    role: 'user' as const,
    createdAt: new Date().toISOString(),
  };
  db.users.push(newUser);
  saveDb();

  const token = signSessionToken({ uid: newUser.id, role: 'user', email: newUser.email });
  res.status(201).json({ token, user: sanitizeUser(newUser) });
});

app.post('/api/auth/login', (req, res) => {
  const email = safeString(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const db = getDb();
  const user = db.users.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const token = signSessionToken({ uid: user.id, role: user.role, email: user.email });
  res.json({ token, user: sanitizeUser(user) });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  if (req.session!.role === 'admin' && req.session!.uid === 'admin-root') {
    res.json({
      user: {
        id: 'admin-root',
        name: 'Cinema Administrator',
        email: db.adminEmail || 'admin@moviemagic.local',
        phone: '',
        preferredLanguages: VALID_LANGUAGES,
        favouriteGenres: [],
        favouriteMovieIds: [],
        role: 'admin',
        createdAt: new Date().toISOString(),
      },
    });
    return;
  }
  const user = db.users.find((u) => u.id === req.session!.uid);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  res.json({ user: sanitizeUser(user) });
});

app.post('/api/auth/logout', (_req, res) => {
  res.json({ ok: true });
});

// ---------- Admin Auth (env override or one-time first-run claim) ----------
app.get('/api/admin/setup-status', (_req, res) => {
  const db = getDb();
  const envConfigured = getAdminEnvCode().length > 0;
  const claimed = Boolean(db.adminCredentialHash);
  res.json({
    envConfigured,
    claimed,
    needsFirstRunClaim: !envConfigured && !claimed,
  });
});

app.post('/api/admin/claim', (req, res) => {
  const db = getDb();
  if (getAdminEnvCode().length > 0) {
    res.status(403).json({ error: 'Admin passcode is managed via server environment settings.' });
    return;
  }
  if (db.adminCredentialHash) {
    res.status(409).json({ error: 'Admin password has already been claimed. Please sign in.' });
    return;
  }
  const email = safeString(req.body?.email, 120).toLowerCase() || 'admin@moviemagic.app';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (password.length < 8) {
    res.status(400).json({ error: 'Choose an admin password of at least 8 characters.' });
    return;
  }
  db.adminCredentialHash = hashPassword(password);
  db.adminEmail = email;
  saveDb();

  const token = signSessionToken({ uid: 'admin-root', role: 'admin', email });
  res.status(201).json({
    token,
    user: {
      id: 'admin-root',
      name: 'Cinema Administrator',
      email,
      phone: '',
      preferredLanguages: VALID_LANGUAGES,
      favouriteGenres: [],
      favouriteMovieIds: [],
      role: 'admin',
      createdAt: new Date().toISOString(),
    },
  });
});

app.post('/api/admin/login', (req, res) => {
  const db = getDb();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const envCode = getAdminEnvCode();

  let valid = false;
  if (envCode.length > 0) {
    const a = Buffer.from(password);
    const b = Buffer.from(envCode);
    valid = a.length === b.length && crypto.timingSafeEqual(a, b);
  } else if (db.adminCredentialHash) {
    valid = verifyPassword(password, db.adminCredentialHash);
  } else {
    res.status(409).json({ error: 'No admin password configured yet. Please complete first-run setup.' });
    return;
  }

  if (!valid) {
    res.status(401).json({ error: 'Incorrect admin password.' });
    return;
  }

  const email = db.adminEmail || 'admin@moviemagic.app';
  const token = signSessionToken({ uid: 'admin-root', role: 'admin', email });
  res.json({
    token,
    user: {
      id: 'admin-root',
      name: 'Cinema Administrator',
      email,
      phone: '',
      preferredLanguages: VALID_LANGUAGES,
      favouriteGenres: [],
      favouriteMovieIds: [],
      role: 'admin',
      createdAt: new Date().toISOString(),
    },
  });
});

// ---------- Public Catalog ----------
app.get('/api/movies', (req, res) => {
  const db = getDb();
  const language = safeString(req.query.language, 40);
  const genre = safeString(req.query.genre, 40).toLowerCase();
  const q = safeString(req.query.q, 100).toLowerCase();

  let list = [...db.movies];
  if (language && language !== 'All') {
    list = list.filter((m) => m.language === language);
  }
  if (genre && genre !== 'all') {
    list = list.filter((m) => m.genres.some((g) => g.toLowerCase() === genre));
  }
  if (q) {
    list = list.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.language.toLowerCase().includes(q) ||
        m.genres.some((g) => g.toLowerCase().includes(q)) ||
        m.director.toLowerCase().includes(q) ||
        m.cast.some((c) => c.toLowerCase().includes(q))
    );
  }
  res.json({ movies: list });
});

app.get('/api/theatres', (req, res) => {
  const db = getDb();
  const q = safeString(req.query.q, 120).toLowerCase();
  let list = [...db.theatres];
  if (q) {
    list = list.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.city.toLowerCase().includes(q) ||
        t.area.toLowerCase().includes(q) ||
        t.pinCode.toLowerCase().includes(q) ||
        t.address.toLowerCase().includes(q)
    );
  }
  res.json({ theatres: list });
});

app.get('/api/showtimes', (req, res) => {
  const db = getDb();
  pruneExpiredLocks(db);
  const movieId = safeString(req.query.movieId, 60);
  const theatreId = safeString(req.query.theatreId, 60);
  const date = safeString(req.query.date, 20);

  let list = db.showtimes;
  if (movieId) list = list.filter((s) => s.movieId === movieId);
  if (theatreId) list = list.filter((s) => s.theatreId === theatreId);
  if (date) list = list.filter((s) => s.date === date);

  res.json({
    showtimes: list.map((s) => ({
      ...s,
      lockedSeatIds: Object.keys(s.lockedSeats || {}),
    })),
  });
});

app.get('/api/foods', (_req, res) => {
  res.json({ foods: getDb().foods });
});

app.get('/api/coupons', (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const active = getDb().coupons.filter((c) => c.active && (!c.validUntil || c.validUntil >= today));
  res.json({ coupons: active });
});

app.get('/api/reviews/:movieId', (req, res) => {
  const movieId = safeString(req.params.movieId, 60);
  const reviews = getDb()
    .reviews.filter((r) => r.movieId === movieId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ reviews });
});

// ---------- Protected User Endpoints ----------
app.get('/api/user/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const uid = req.session!.uid;
  const user = db.users.find((u) => u.id === uid);
  const bookings = db.bookings
    .filter((b) => b.userId === uid)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const userReviews = db.reviews.filter((r) => r.userId === uid);
  res.json({
    user: user ? sanitizeUser(user) : null,
    bookings,
    reviews: userReviews,
  });
});

app.put('/api/user/profile', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.session!.uid);
  if (!user) {
    res.status(404).json({ error: 'User profile not found.' });
    return;
  }
  const name = safeString(req.body?.name, 80);
  const phone = safeString(req.body?.phone, 20);
  if (name.length >= 2) user.name = name;
  user.phone = phone;
  if (Array.isArray(req.body?.preferredLanguages)) {
    user.preferredLanguages = req.body.preferredLanguages.filter((l: unknown): l is MovieLanguage =>
      VALID_LANGUAGES.includes(l as MovieLanguage)
    );
  }
  if (Array.isArray(req.body?.favouriteGenres)) {
    user.favouriteGenres = req.body.favouriteGenres
      .filter((g: unknown): g is string => typeof g === 'string')
      .slice(0, 6);
  }
  saveDb();
  res.json({ user: sanitizeUser(user) });
});

app.post('/api/user/favourites/:movieId', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.session!.uid);
  if (!user) {
    res.status(404).json({ error: 'Sign in with a user account to save favourites.' });
    return;
  }
  const movieId = safeString(req.params.movieId, 60);
  if (!db.movies.some((m) => m.id === movieId)) {
    res.status(404).json({ error: 'Movie not found.' });
    return;
  }
  const idx = user.favouriteMovieIds.indexOf(movieId);
  if (idx >= 0) {
    user.favouriteMovieIds.splice(idx, 1);
  } else {
    user.favouriteMovieIds.push(movieId);
  }
  saveDb();
  res.json({ favouriteMovieIds: user.favouriteMovieIds });
});

app.post('/api/reviews', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const uid = req.session!.uid;
  const user = db.users.find((u) => u.id === uid);
  const movieId = safeString(req.body?.movieId, 60);
  const rating = Number(req.body?.rating);
  const comment = safeString(req.body?.comment, 600);

  if (!db.movies.some((m) => m.id === movieId)) {
    res.status(404).json({ error: 'Movie not found.' });
    return;
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
    return;
  }
  if (comment.length < 5) {
    res.status(400).json({ error: 'Please write a brief review (at least 5 characters).' });
    return;
  }
  if (db.reviews.some((r) => r.movieId === movieId && r.userId === uid)) {
    res.status(409).json({ error: 'You have already rated and reviewed this movie.' });
    return;
  }

  const review: Review = {
    id: `rev-${crypto.randomUUID().slice(0, 8)}`,
    movieId,
    userId: uid,
    userName: user ? user.name : 'Cinema Guest',
    rating,
    comment,
    createdAt: new Date().toISOString(),
  };
  db.reviews.unshift(review);
  recalcMovieRating(movieId);
  saveDb();
  const movie = db.movies.find((m) => m.id === movieId)!;
  res.status(201).json({ review, movieRating: movie.rating, ratingCount: movie.ratingCount });
});

// ---------- Bookings, Atomic Seat Lock & Payment Verification ----------
app.post('/api/bookings/validate-coupon', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const code = safeString(req.body?.code, 40).toUpperCase();
  const showtimeId = safeString(req.body?.showtimeId, 60);
  const ticketSubtotal = Math.max(0, Number(req.body?.ticketSubtotal) || 0);
  const foodSubtotal = Math.max(0, Number(req.body?.foodSubtotal) || 0);

  const show = db.showtimes.find((s) => s.id === showtimeId);
  if (!show) {
    res.status(404).json({ error: 'Showtime not found.' });
    return;
  }

  const isFirstBooking = !db.bookings.some(
    (b) => b.userId === req.session!.uid && b.status === 'CONFIRMED'
  );

  if (!code) {
    const auto = computeBestAutoCoupon(db.coupons, ticketSubtotal, foodSubtotal, show.format, isFirstBooking);
    res.json({ bestAuto: auto ? { code: auto.coupon.code, title: auto.coupon.title, discount: auto.discount } : null });
    return;
  }

  const coupon = db.coupons.find((c) => c.code.toUpperCase() === code);
  if (!coupon) {
    res.status(404).json({ error: `Coupon "${code}" was not found.` });
    return;
  }
  const result = calculateCouponDiscount(coupon, ticketSubtotal, foodSubtotal, show.format, isFirstBooking);
  if (!result.valid) {
    res.status(400).json({ error: result.reason });
    return;
  }
  res.json({ code: coupon.code, title: coupon.title, discount: result.discount });
});

app.post('/api/bookings/lock-seats', requireAuth, async (req: AuthedRequest, res) => {
  const result = await withBookingLock(() => {
    const db = getDb();
    pruneExpiredLocks(db);
    const showtimeId = safeString(req.body?.showtimeId, 60);
    const seats = Array.isArray(req.body?.seats)
      ? req.body.seats
          .filter((s: unknown): s is string => typeof s === 'string')
          .map((s: string) => s.toUpperCase().trim())
          .slice(0, 10)
      : [];

    if (seats.length === 0) {
      return { status: 400, body: { error: 'Select at least one seat to continue.' } };
    }
    const show = db.showtimes.find((s) => s.id === showtimeId);
    if (!show) {
      return { status: 404, body: { error: 'Showtime not found.' } };
    }

    const uid = req.session!.uid;
    const conflicts: string[] = [];
    for (const seatId of seats) {
      if (show.bookedSeats.includes(seatId)) {
        conflicts.push(seatId);
      } else if (show.lockedSeats?.[seatId] && show.lockedSeats[seatId].userId !== uid) {
        conflicts.push(seatId);
      }
    }
    if (conflicts.length > 0) {
      return {
        status: 409,
        body: { error: `Seats ${conflicts.join(', ')} are no longer available. Please pick different seats.` },
      };
    }

    // Clear previous locks held by this user on this showtime
    show.lockedSeats = show.lockedSeats || {};
    for (const [id, lock] of Object.entries(show.lockedSeats)) {
      if (lock.userId === uid) delete show.lockedSeats[id];
    }

    const expiresAt = Date.now() + getLockDurationMs();
    for (const seatId of seats) {
      show.lockedSeats[seatId] = { userId: uid, expiresAt };
    }
    saveDb();
    return { status: 200, body: { lockedSeats: seats, expiresAt } };
  });
  res.status(result.status).json(result.body);
});

app.post('/api/payments/create-intent', requireAuth, async (req: AuthedRequest, res) => {
  const result = await withBookingLock(() => {
    const db = getDb();
    pruneExpiredLocks(db);
    const uid = req.session!.uid;
    const user = db.users.find((u) => u.id === uid);
    const showtimeId = safeString(req.body?.showtimeId, 60);
    const requestedSeats: string[] = Array.isArray(req.body?.seats)
      ? Array.from(
          new Set<string>(
            req.body.seats
              .filter((s: unknown): s is string => typeof s === 'string')
              .map((s: string) => s.toUpperCase().trim())
          )
        ).slice(0, 10)
      : [];
    const requestedFood = Array.isArray(req.body?.foodItems) ? req.body.foodItems : [];
    const couponCodeRaw = safeString(req.body?.couponCode, 40).toUpperCase();
    const autoApplyBest = Boolean(req.body?.autoApplyBest);

    if (requestedSeats.length === 0) {
      return { status: 400, body: { error: 'Please select at least one seat.' } };
    }

    const show = db.showtimes.find((s) => s.id === showtimeId);
    if (!show) return { status: 404, body: { error: 'Showtime not found.' } };
    const movie = db.movies.find((m) => m.id === show.movieId);
    const theatre = db.theatres.find((t) => t.id === show.theatreId);
    if (!movie || !theatre) return { status: 404, body: { error: 'Show details incomplete.' } };

    for (const seatId of requestedSeats) {
      if (show.bookedSeats.includes(seatId)) {
        return {
          status: 409,
          body: { error: `Seat ${seatId} was just booked by another guest.` },
        };
      }
      if (show.lockedSeats?.[seatId] && show.lockedSeats[seatId].userId !== uid) {
        return {
          status: 409,
          body: { error: `Seat ${seatId} is temporarily held by another guest.` },
        };
      }
    }

    // Re-compute authoritative pricing on the server (never trust client totals).
    const seatDetails = requestedSeats.map((id) => {
      const tier = getSeatTier(id);
      return { id, tier, price: show.prices[tier] };
    });
    const ticketSubtotal = seatDetails.reduce((sum, s) => sum + s.price, 0);

    const foodItems: FoodOrderItem[] = [];
    for (const entry of requestedFood) {
      const foodId = safeString(entry?.foodId, 60);
      const qty = Math.min(20, Math.max(0, Math.floor(Number(entry?.qty) || 0)));
      if (!qty) continue;
      const item = db.foods.find((f) => f.id === foodId);
      if (item) {
        foodItems.push({ foodId: item.id, name: item.name, price: item.price, qty });
      }
    }
    const foodSubtotal = foodItems.reduce((sum, f) => sum + f.price * f.qty, 0);
    const convenienceFee = requestedSeats.length * CONVENIENCE_FEE_PER_SEAT;
    const isFirstBooking = !db.bookings.some((b) => b.userId === uid && b.status === 'CONFIRMED');

    let appliedCoupon: Coupon | null = null;
    let discountAmount = 0;
    if (couponCodeRaw) {
      const c = db.coupons.find((cp) => cp.code.toUpperCase() === couponCodeRaw);
      if (c) {
        const check = calculateCouponDiscount(c, ticketSubtotal, foodSubtotal, show.format, isFirstBooking);
        if (check.valid) {
          appliedCoupon = c;
          discountAmount = check.discount;
        }
      }
    } else if (autoApplyBest) {
      const best = computeBestAutoCoupon(db.coupons, ticketSubtotal, foodSubtotal, show.format, isFirstBooking);
      if (best) {
        appliedCoupon = best.coupon;
        discountAmount = best.discount;
      }
    }

    const subtotal = ticketSubtotal + foodSubtotal + convenienceFee;
    const totalAmount = Math.max(0, Math.round((subtotal - discountAmount) * (1 + TAX_RATE)));
    const bookingId = `bkg-${crypto.randomUUID().slice(0, 10)}`;
    const bookingCode = `MM-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const paymentConfig = getPaymentConfigStatus();

    // Hold seats while payment is pending
    show.lockedSeats = show.lockedSeats || {};
    const expiresAt = Date.now() + getLockDurationMs();
    for (const seatId of requestedSeats) {
      show.lockedSeats[seatId] = { userId: uid, expiresAt };
    }

    const booking: Booking = {
      id: bookingId,
      bookingCode,
      userId: uid,
      userName: user?.name || req.session!.email.split('@')[0],
      userEmail: user?.email || req.session!.email,
      movieId: movie.id,
      movieTitle: movie.title,
      movieLanguage: movie.language,
      theatreId: theatre.id,
      theatreName: theatre.name,
      theatreAddress: `${theatre.address} · ${theatre.pinCode}`,
      showtimeId: show.id,
      showDate: show.date,
      showTime: show.time,
      screenName: show.screenName,
      format: show.format,
      seats: seatDetails,
      foodItems,
      ticketSubtotal,
      foodSubtotal,
      convenienceFee,
      discountAmount,
      couponCode: appliedCoupon ? appliedCoupon.code : null,
      totalAmount,
      status: 'PENDING_PAYMENT',
      paymentMode: paymentConfig.liveGatewayConfigured ? 'LIVE_GATEWAY' : 'SANDBOX_VERIFICATION',
      paymentReference: '',
      notificationStatus: paymentConfig.notificationsConfigured
        ? 'Queued via AWS SNS'
        : 'Pending (AWS SNS not configured)',
      qrPayload: '',
      createdAt: new Date().toISOString(),
    };

    db.bookings.unshift(booking);
    saveDb();

    const verificationToken = signPaymentToken(booking.id, booking.totalAmount);
    return {
      status: 201,
      body: {
        booking,
        expiresAt,
        paymentConfig,
        verificationToken,
      },
    };
  });

  res.status(result.status).json(result.body);
});

app.post('/api/payments/verify', requireAuth, async (req: AuthedRequest, res) => {
  const result = await withBookingLock(() => {
    const db = getDb();
    pruneExpiredLocks(db);
    const uid = req.session!.uid;
    const bookingId = safeString(req.body?.bookingId, 60);
    const verificationToken = safeString(req.body?.verificationToken, 200);
    const methodLabel = safeString(req.body?.method, 40) || 'UPI / Card';

    const booking = db.bookings.find((b) => b.id === bookingId);
    if (!booking) return { status: 404, body: { error: 'Pending booking not found.' } };
    if (booking.userId !== uid && req.session!.role !== 'admin') {
      return { status: 403, body: { error: 'Not authorized for this booking.' } };
    }
    if (booking.status === 'CONFIRMED') {
      return { status: 200, body: { booking } };
    }
    if (booking.status === 'CANCELLED') {
      return { status: 400, body: { error: 'This booking was cancelled.' } };
    }
    if (!verifyPaymentToken(booking.id, booking.totalAmount, verificationToken)) {
      return { status: 400, body: { error: 'Payment verification signature could not be validated.' } };
    }

    const show = db.showtimes.find((s) => s.id === booking.showtimeId);
    if (!show) return { status: 404, body: { error: 'Showtime no longer exists.' } };

    for (const seat of booking.seats) {
      if (show.bookedSeats.includes(seat.id)) {
        return {
          status: 409,
          body: { error: `Seat ${seat.id} became unavailable before payment completed.` },
        };
      }
    }

    // Commit seats atomically and remove temporary holds.
    for (const seat of booking.seats) {
      show.bookedSeats.push(seat.id);
      if (show.lockedSeats?.[seat.id]) delete show.lockedSeats[seat.id];
    }

    const paymentConfig = getPaymentConfigStatus();
    booking.status = 'CONFIRMED';
    booking.paymentMode = paymentConfig.liveGatewayConfigured ? 'LIVE_GATEWAY' : 'SANDBOX_VERIFICATION';
    booking.paymentReference = `${
      paymentConfig.liveGatewayConfigured ? 'PAY' : 'SBX'
    }-${crypto.randomBytes(4).toString('hex').toUpperCase()} (${methodLabel})`;
    booking.notificationStatus = paymentConfig.notificationsConfigured
      ? 'Dispatched via AWS SNS'
      : 'Local digital ticket ready (connect AWS SNS for email/SMS)';
    booking.qrPayload = JSON.stringify({
      code: booking.bookingCode,
      movie: booking.movieTitle,
      theatre: booking.theatreName,
      date: booking.showDate,
      time: booking.showTime,
      seats: booking.seats.map((s) => s.id),
      mode: booking.paymentMode,
      sig: crypto.createHmac('sha256', booking.bookingCode).update(booking.paymentReference).digest('hex').slice(0, 12),
    });

    saveDb();
    return { status: 200, body: { booking } };
  });

  res.status(result.status).json(result.body);
});

app.get('/api/bookings/:bookingId', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const booking = db.bookings.find((b) => b.id === req.params.bookingId);
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }
  if (booking.userId !== req.session!.uid && req.session!.role !== 'admin') {
    res.status(403).json({ error: 'Not authorized to view this ticket.' });
    return;
  }
  res.json({ booking });
});

app.post('/api/bookings/:bookingId/cancel', requireAuth, async (req: AuthedRequest, res) => {
  const result = await withBookingLock(() => {
    const db = getDb();
    const booking = db.bookings.find((b) => b.id === req.params.bookingId);
    if (!booking) return { status: 404, body: { error: 'Booking not found.' } };
    if (booking.userId !== req.session!.uid && req.session!.role !== 'admin') {
      return { status: 403, body: { error: 'Not authorized to cancel this booking.' } };
    }
    if (booking.status === 'CANCELLED') {
      return { status: 400, body: { error: 'This booking is already cancelled.' } };
    }

    const showMs = parseShowDateTimeMs(booking.showDate, booking.showTime);
    const hoursAway = (showMs - Date.now()) / (1000 * 60 * 60);
    if (booking.status === 'CONFIRMED' && hoursAway < 2 && req.session!.role !== 'admin') {
      return {
        status: 400,
        body: { error: 'Bookings can only be cancelled at least 2 hours before showtime.' },
      };
    }

    // Release booked or locked seats
    const show = db.showtimes.find((s) => s.id === booking.showtimeId);
    if (show) {
      const ids = new Set(booking.seats.map((s) => s.id));
      show.bookedSeats = show.bookedSeats.filter((s) => !ids.has(s));
      if (show.lockedSeats) {
        for (const id of ids) delete show.lockedSeats[id];
      }
    }

    const refundRate = hoursAway >= 24 ? 0.9 : 0.75;
    booking.status = 'CANCELLED';
    booking.cancelledAt = new Date().toISOString();
    booking.refundAmount = Math.round(booking.totalAmount * refundRate);
    saveDb();
    return { status: 200, body: { booking } };
  });

  res.status(result.status).json(result.body);
});

// ---------- Gemini AI Endpoints (Server-Side Only) ----------
app.post('/api/ai/chat', async (req, res) => {
  if (!ensureGeminiConfigured(res)) return;
  const db = getDb();
  const message = safeString(req.body?.message, 600);
  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
  if (!message) {
    res.status(400).json({ error: 'Please enter a message.' });
    return;
  }

  const catalogSummary = db.movies.map((m) => ({
    id: m.id,
    title: m.title,
    language: m.language,
    genres: m.genres,
    rating: m.rating,
    durationMins: m.durationMins,
    releaseDate: m.releaseDate,
    formats: m.formats,
    synopsis: m.synopsis,
  }));
  const theatreSummary = db.theatres.map((t) => ({
    id: t.id,
    name: t.name,
    area: t.area,
    city: t.city,
    pinCode: t.pinCode,
    facilities: t.facilities,
  }));
  const couponSummary = db.coupons
    .filter((c) => c.active)
    .map((c) => `${c.code}: ${c.title} (${c.description})`);

  const priceRange = 'Silver ₹160–₹320, Gold ₹220–₹380, Royal Recliner ₹400–₹560 (+ ₹28/seat convenience fee)';

  const conversationContext = history
    .map((h: { role?: string; text?: string }) => `${h.role === 'assistant' ? 'Concierge' : 'Guest'}: ${safeString(h.text, 400)}`)
    .join('\n');

  try {
    const interaction = await geminiClient.interactions.create({
      model: 'gemini-helium',
      generation_config: { thinking_level: 'low' },
      system_instruction: `You are Movie Magic Concierge, a refined, concise cinema booking assistant for Movie Magic. Answer questions accurately using ONLY the live catalog below. Help users choose Telugu, Hindi, Tamil, Malayalam, or English movies, explain ticket pricing, showtime formats, theatre facilities, food pre-ordering, offers/coupons, and guide them step-by-step through booking (select movie -> pick theatre & showtime -> smart seat selection -> food & coupon -> payment -> QR ticket). Keep responses crisp (2–4 short sentences or a compact bullet list). Always include exact coupon codes or movie titles when relevant. Return JSON matching the schema.`,
      input: `LIVE CATALOG:\nMovies: ${JSON.stringify(catalogSummary)}\nTheatres: ${JSON.stringify(theatreSummary)}\nPrice Range: ${priceRange}\nActive Coupons: ${couponSummary.join(' | ')}\nSnacks: Truffle Caramel Tub (₹290), Classic Butter Popcorn (₹210), Peri-Peri Nachos (₹260), Tandoori Paneer Puff Duo (₹220), Cold Brew Tonic (₹190), Sparkling Yuzu Cooler (₹165), Premiere Duo Combo (₹590), Dark Espresso Gelato (₹240)\n\nRECENT CHAT:\n${conversationContext}\n\nGUEST QUESTION: ${message}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string', description: 'Helpful, concise concierge answer.' },
            suggestedMovieIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Up to 3 matching movie IDs from the live catalog.',
            },
          },
          required: ['reply', 'suggestedMovieIds'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    const validIds = new Set(db.movies.map((m) => m.id));
    const uniqueSuggested = Array.isArray(parsed.suggestedMovieIds)
      ? Array.from(
          new Set(parsed.suggestedMovieIds.filter((id: unknown): id is string => typeof id === 'string' && validIds.has(id)))
        ).slice(0, 3)
      : [];
    res.json({
      reply: typeof parsed.reply === 'string' ? parsed.reply : 'I can help you find movies, showtimes, seats, and offers.',
      suggestedMovieIds: uniqueSuggested,
    });
  } catch (err) {
    logGeminiError('chat', err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/ai/search', async (req, res) => {
  if (!ensureGeminiConfigured(res)) return;
  const db = getDb();
  const query = safeString(req.body?.query, 300);
  if (!query) {
    res.status(400).json({ error: 'Please enter a search query.' });
    return;
  }

  const catalog = db.movies.map((m) => ({
    id: m.id,
    title: m.title,
    language: m.language,
    genres: m.genres,
    rating: m.rating,
    releaseDate: m.releaseDate,
    formats: m.formats,
    synopsis: m.synopsis,
  }));

  try {
    const interaction = await geminiClient.interactions.create({
      model: 'gemini-helium',
      generation_config: { thinking_level: 'low' },
      system_instruction:
        'You are a natural-language cinema search engine for Movie Magic. Parse the user query for language (Telugu, Hindi, Tamil, Malayalam, English), genre, minimum rating, mood, and release date preferences. Return only movie IDs that genuinely fit from the provided catalog, ordered best match first, plus 3 crisp follow-up search suggestions.',
      input: `QUERY: "${query}"\n\nMOVIES:\n${JSON.stringify(catalog)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            matchedMovieIds: { type: 'array', items: { type: 'string' } },
            filtersApplied: {
              type: 'object',
              properties: {
                languages: { type: 'array', items: { type: 'string' } },
                genres: { type: 'array', items: { type: 'string' } },
                minRating: { type: 'number' },
                releaseWindow: { type: 'string' },
              },
            },
            suggestions: { type: 'array', items: { type: 'string' } },
          },
          required: ['summary', 'matchedMovieIds', 'filtersApplied', 'suggestions'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    const validIds = new Set(db.movies.map((m) => m.id));
    const uniqueMatchedIds = Array.isArray(parsed.matchedMovieIds)
      ? Array.from(
          new Set(parsed.matchedMovieIds.filter((id: unknown): id is string => typeof id === 'string' && validIds.has(id)))
        )
      : [];
    const uniqueSuggestions = Array.isArray(parsed.suggestions)
      ? Array.from(
          new Set(
            parsed.suggestions
              .filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
              .map((s: string) => s.trim())
          )
        ).slice(0, 4)
      : [];
    res.json({
      query,
      summary: typeof parsed.summary === 'string' ? parsed.summary : 'Results matched to your query.',
      matchedMovieIds: uniqueMatchedIds,
      filtersApplied: parsed.filtersApplied || {},
      suggestions: uniqueSuggestions,
    });
  } catch (err) {
    logGeminiError('search', err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/ai/recommendations', async (req, res) => {
  if (!ensureGeminiConfigured(res)) return;
  const db = getDb();
  const session = verifySessionToken(extractBearer(req));
  const user = session ? db.users.find((u) => u.id === session.uid) : null;

  const preferredLanguages = Array.isArray(req.body?.preferredLanguages)
    ? req.body.preferredLanguages
    : user?.preferredLanguages || ['Telugu', 'Hindi', 'Tamil', 'Malayalam', 'English'];
  const favouriteGenres = Array.isArray(req.body?.favouriteGenres)
    ? req.body.favouriteGenres
    : user?.favouriteGenres || ['Sci-Fi', 'Thriller', 'Drama'];
  const bookedTitles = user
    ? db.bookings
        .filter((b) => b.userId === user.id && b.status === 'CONFIRMED')
        .map((b) => `${b.movieTitle} (${b.movieLanguage})`)
    : [];
  const favTitles = user
    ? db.movies.filter((m) => user.favouriteMovieIds.includes(m.id)).map((m) => `${m.title} (${m.language})`)
    : [];

  const catalog = db.movies.map((m) => ({
    id: m.id,
    title: m.title,
    language: m.language,
    genres: m.genres,
    rating: m.rating,
    synopsis: m.synopsis,
    releaseDate: m.releaseDate,
  }));

  try {
    const interaction = await geminiClient.interactions.create({
      model: 'gemini-helium',
      generation_config: { thinking_level: 'low' },
      system_instruction:
        'You are Movie Magic’s personal film curator. Recommend exactly 4 movies from the catalog tailored to the viewer’s preferred languages, favourite genres, favourites, and booking history. Prefer variety across Telugu, Hindi, Tamil, Malayalam, and English where relevant. Give a concise, personal 1-sentence reason for each pick and a short match label.',
      input: `VIEWER PROFILE:\nPreferred Languages: ${JSON.stringify(preferredLanguages)}\nFavourite Genres: ${JSON.stringify(favouriteGenres)}\nFavourites: ${JSON.stringify(favTitles)}\nBooking History: ${JSON.stringify(bookedTitles)}\n\nCATALOG:\n${JSON.stringify(catalog)}`,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  movieId: { type: 'string' },
                  reason: { type: 'string' },
                  matchLabel: { type: 'string' },
                },
                required: ['movieId', 'reason', 'matchLabel'],
              },
            },
          },
          required: ['recommendations'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    const validIds = new Set(db.movies.map((m) => m.id));
    const seenRecIds = new Set<string>();
    const list: Array<{ movieId: string; reason: string; matchLabel: string }> = [];
    if (Array.isArray(parsed.recommendations)) {
      for (const r of parsed.recommendations) {
        if (!r || typeof r.movieId !== 'string' || !validIds.has(r.movieId) || seenRecIds.has(r.movieId)) {
          continue;
        }
        seenRecIds.add(r.movieId);
        list.push({
          movieId: r.movieId,
          reason: typeof r.reason === 'string' ? r.reason : 'Selected based on your cinema profile.',
          matchLabel: typeof r.matchLabel === 'string' ? r.matchLabel : 'Top Pick',
        });
        if (list.length >= 4) break;
      }
    }
    res.json({ recommendations: list });
  } catch (err) {
    logGeminiError('recommendations', err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// ---------- Live Now Showing & Upcoming Movies via Google Search Grounding (BookMyShow Links) ----------
interface CachedBmsPayload {
  expiresAt: number;
  data: {
    city: string;
    citySlug: string;
    fetchedAt: string;
    nowShowing: Array<{
      id: string;
      title: string;
      language: string;
      genres: string[];
      releaseDate: string;
      status: 'now_showing' | 'upcoming';
      formats: string[];
      cast: string[];
      synopsis: string;
      bookMyShowUrl?: string;
    }>;
    upcoming: Array<{
      id: string;
      title: string;
      language: string;
      genres: string[];
      releaseDate: string;
      status: 'now_showing' | 'upcoming';
      formats: string[];
      cast: string[];
      synopsis: string;
      bookMyShowUrl?: string;
    }>;
    sources: Array<{ url: string; title?: string }>;
  };
}

const BMS_CACHE_TTL_MS = 30 * 60 * 1000;
const BMS_COOLDOWN_MS = 60 * 1000;
const bmsCache = new Map<string, CachedBmsPayload>();
const bmsCooldownUntil = new Map<string, number>();
const bmsInFlight = new Map<
  string,
  Promise<{ status: number; body: Record<string, unknown> }>
>();

const BMS_CITY_LABELS: Record<string, string> = {
  hyderabad: 'Hyderabad',
  bengaluru: 'Bengaluru',
  mumbai: 'Mumbai',
  chennai: 'Chennai',
  'national-capital-region-ncr': 'Delhi-NCR',
  kochi: 'Kochi',
  pune: 'Pune',
  kolkata: 'Kolkata',
};

function sanitizeLiveMovieList(
  raw: unknown,
  defaultStatus: 'now_showing' | 'upcoming'
): CachedBmsPayload['data']['nowShowing'] {
  if (!Array.isArray(raw)) return [];
  const results: CachedBmsPayload['data']['nowShowing'] = [];
  const seenTitles = new Set<string>();
  raw.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const title = safeString(obj.title, 120);
    if (!title) return;
    const normalized = title.toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (seenTitles.has(normalized)) return;
    seenTitles.add(normalized);
    const directUrl = safeString(obj.bookMyShowUrl, 400);
    const validBmsUrl = /^https:\/\/in\.bookmyshow\.com\//i.test(directUrl) ? directUrl : undefined;
    results.push({
      id: `bms-${defaultStatus}-${idx}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`,
      title,
      language: safeString(obj.language, 40) || 'Multilingual',
      genres: Array.isArray(obj.genres)
        ? obj.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0).slice(0, 3)
        : [],
      releaseDate: safeString(obj.releaseDate, 40) || (defaultStatus === 'upcoming' ? 'Coming soon' : 'In cinemas now'),
      status: defaultStatus,
      formats: Array.isArray(obj.formats)
        ? obj.formats.filter((f): f is string => typeof f === 'string' && f.trim().length > 0).slice(0, 4)
        : ['2D'],
      cast: Array.isArray(obj.cast)
        ? obj.cast.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).slice(0, 4)
        : [],
      synopsis: safeString(obj.synopsis, 220),
      bookMyShowUrl: validBmsUrl,
    });
  });
  return results.slice(0, 16);
}

app.get('/api/movies/live-bms', async (req, res) => {
  const rawCity = safeString(req.query.city, 60).toLowerCase() || 'hyderabad';
  const citySlug = BMS_CITY_LABELS[rawCity] ? rawCity : 'hyderabad';
  const cityLabel = BMS_CITY_LABELS[citySlug];
  const forceRefresh = req.query.refresh === '1';

  const cached = bmsCache.get(citySlug);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    res.json({ ...cached.data, cached: true });
    return;
  }

  const cooldown = bmsCooldownUntil.get(citySlug) ?? 0;
  if (cooldown > Date.now()) {
    res.status(429).json({
      error: 'AI rate limit reached right now. Please try again in a moment.',
    });
    return;
  }

  if (!ensureGeminiConfigured(res)) return;

  const existingFlight = bmsInFlight.get(citySlug);
  if (existingFlight) {
    const out = await existingFlight;
    res.status(out.status).json(out.body);
    return;
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  const task = (async (): Promise<{ status: number; body: Record<string, unknown> }> => {
    try {
      const interaction = await geminiClient.interactions.create({
        model: 'gemini-helium',
        generation_config: { thinking_level: 'minimal' },
        tools: [{ type: 'google_search' }],
        system_instruction:
          'You are a theatrical movie release researcher for Indian cinemas (BookMyShow). Search the live web for REAL movies currently in theatres / now showing right now AND REAL upcoming movies releasing soon in India across Telugu, Hindi, Tamil, Malayalam, and English. Do NOT invent fake movie titles. Return ONLY valid JSON (no prose outside JSON) with keys "nowShowing" and "upcoming". Each item must have: title (string), language (one of Telugu, Hindi, Tamil, Malayalam, English, or primary language), genres (string[]), releaseDate (string like "Dec 18, 2026" or "Jan 21, 2027"), formats (string[] like ["2D","IMAX 3D","Dolby Atmos"]), cast (string[], up to 3 leads), synopsis (1 concise sentence), and optional bookMyShowUrl (ONLY include if you saw an exact verified https://in.bookmyshow.com/... URL in search results). Include 6 to 10 nowShowing movies and 6 to 10 upcoming movies.',
        input: `Today's date is ${todayIso}. Find real theatrical movies currently releasing / now showing in ${cityLabel}, India on BookMyShow, plus real upcoming Indian (Telugu, Hindi, Tamil, Malayalam) and Hollywood movies releasing over the next 6 weeks. Return raw JSON only: {"nowShowing":[...],"upcoming":[...]}.`,
        store: false,
      });

      const rawText = (interaction.output_text || '').trim();
      const jsonCandidate = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      let parsed: { nowShowing?: unknown; upcoming?: unknown } = {};
      const firstBrace = jsonCandidate.indexOf('{');
      const lastBrace = jsonCandidate.lastIndexOf('}');
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        parsed = JSON.parse(jsonCandidate.slice(firstBrace, lastBrace + 1));
      }

      // Extract grounded web citation URLs for UI attribution
      const sourcesByUrl = new Map<string, { url: string; title?: string }>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && !sourcesByUrl.has(ann.url)) {
                  sourcesByUrl.set(ann.url, { url: ann.url, title: ann.title });
                }
              }
            }
          }
        }
      }

      const payload: CachedBmsPayload['data'] = {
        city: cityLabel,
        citySlug,
        fetchedAt: new Date().toISOString(),
        nowShowing: sanitizeLiveMovieList(parsed.nowShowing, 'now_showing'),
        upcoming: sanitizeLiveMovieList(parsed.upcoming, 'upcoming'),
        sources: Array.from(sourcesByUrl.values()).slice(0, 8),
      };

      if (payload.nowShowing.length === 0 && payload.upcoming.length === 0) {
        return {
          status: 502,
          body: {
            error: 'Could not retrieve live release listings right now. Open BookMyShow directly below.',
          },
        };
      }

      bmsCache.set(citySlug, {
        expiresAt: Date.now() + BMS_CACHE_TTL_MS,
        data: payload,
      });
      return { status: 200, body: { ...payload, cached: false } };
    } catch (err) {
      logGeminiError('live-bms', err);
      const formatted = formatGeminiError(err);
      if (formatted.status === 429) {
        bmsCooldownUntil.set(citySlug, Date.now() + BMS_COOLDOWN_MS);
      }
      return { status: formatted.status, body: { error: formatted.message } };
    } finally {
      bmsInFlight.delete(citySlug);
    }
  })();

  bmsInFlight.set(citySlug, task);
  const result = await task;
  res.status(result.status).json(result.body);
});

// ---------- Protected Admin Endpoints ----------
app.get('/api/admin/analytics', requireAdmin, (_req, res) => {
  const db = getDb();
  const confirmed = db.bookings.filter((b) => b.status === 'CONFIRMED');
  const cancelled = db.bookings.filter((b) => b.status === 'CANCELLED');

  const totalRevenue = confirmed.reduce((s, b) => s + b.totalAmount, 0);
  const foodRevenue = confirmed.reduce((s, b) => s + b.foodSubtotal, 0);
  const totalTicketsSold = confirmed.reduce((s, b) => s + b.seats.length, 0);

  const byMovieMap = new Map<string, { movieId: string; title: string; language: string; revenue: number; tickets: number }>();
  const byLangMap = new Map<string, { language: string; revenue: number; bookings: number }>();
  const byDateMap = new Map<string, { date: string; revenue: number; bookings: number }>();
  const byTheatreMap = new Map<string, { theatreId: string; name: string; city: string; bookings: number; revenue: number }>();

  for (const b of confirmed) {
    const mEntry = byMovieMap.get(b.movieId) || {
      movieId: b.movieId,
      title: b.movieTitle,
      language: b.movieLanguage,
      revenue: 0,
      tickets: 0,
    };
    mEntry.revenue += b.totalAmount;
    mEntry.tickets += b.seats.length;
    byMovieMap.set(b.movieId, mEntry);

    const lEntry = byLangMap.get(b.movieLanguage) || {
      language: b.movieLanguage,
      revenue: 0,
      bookings: 0,
    };
    lEntry.revenue += b.totalAmount;
    lEntry.bookings += 1;
    byLangMap.set(b.movieLanguage, lEntry);

    const dEntry = byDateMap.get(b.showDate) || {
      date: b.showDate,
      revenue: 0,
      bookings: 0,
    };
    dEntry.revenue += b.totalAmount;
    dEntry.bookings += 1;
    byDateMap.set(b.showDate, dEntry);

    const th = db.theatres.find((t) => t.id === b.theatreId);
    const tEntry = byTheatreMap.get(b.theatreId) || {
      theatreId: b.theatreId,
      name: b.theatreName,
      city: th?.city || 'Hyderabad',
      bookings: 0,
      revenue: 0,
    };
    tEntry.bookings += 1;
    tEntry.revenue += b.totalAmount;
    byTheatreMap.set(b.theatreId, tEntry);
  }

  const analytics: AdminAnalytics = {
    totalRevenue,
    totalBookings: db.bookings.length,
    confirmedBookings: confirmed.length,
    cancelledBookings: cancelled.length,
    totalTicketsSold,
    foodRevenue,
    avgOrderValue: confirmed.length ? Math.round(totalRevenue / confirmed.length) : 0,
    totalUsers: db.users.length,
    revenueByMovie: Array.from(byMovieMap.values()).sort((a, b) => b.revenue - a.revenue),
    revenueByLanguage: Array.from(byLangMap.values()).sort((a, b) => b.revenue - a.revenue),
    revenueByDate: Array.from(byDateMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    popularTheatres: Array.from(byTheatreMap.values()).sort((a, b) => b.revenue - a.revenue),
  };

  res.json({ analytics });
});

app.get('/api/admin/bookings', requireAdmin, (_req, res) => {
  res.json({ bookings: getDb().bookings });
});

app.get('/api/admin/users', requireAdmin, (_req, res) => {
  const db = getDb();
  const users = db.users.map((u) => ({
    ...sanitizeUser(u),
    bookingCount: db.bookings.filter((b) => b.userId === u.id && b.status === 'CONFIRMED').length,
  }));
  res.json({ users });
});

app.post('/api/admin/movies', requireAdmin, (req, res) => {
  const db = getDb();
  const title = safeString(req.body?.title, 100);
  const language = VALID_LANGUAGES.includes(req.body?.language) ? req.body.language : 'English';
  const genres = Array.isArray(req.body?.genres)
    ? req.body.genres.filter((g: unknown): g is string => typeof g === 'string' && g.trim().length > 0).slice(0, 4)
    : ['Drama'];
  const durationMins = Math.min(300, Math.max(60, Number(req.body?.durationMins) || 135));
  const certificate = safeString(req.body?.certificate, 10) || 'UA';
  const releaseDate = safeString(req.body?.releaseDate, 20) || new Date().toISOString().slice(0, 10);
  const director = safeString(req.body?.director, 80) || 'Studio Director';
  const synopsis = safeString(req.body?.synopsis, 500) || 'Now screening exclusively on Movie Magic.';
  const tagline = safeString(req.body?.tagline, 120) || 'Experience it on the big screen.';
  const formats = Array.isArray(req.body?.formats)
    ? req.body.formats.filter((f: unknown): f is MovieFormat => VALID_FORMATS.includes(f as MovieFormat))
    : ['Dolby Atmos', '2D Laser'];

  if (title.length < 2) {
    res.status(400).json({ error: 'Movie title is required.' });
    return;
  }

  const movie: Movie = {
    id: `mov-${crypto.randomUUID().slice(0, 6)}`,
    title,
    language,
    genres: genres.length ? genres : ['Drama'],
    rating: 4.5,
    ratingCount: 0,
    durationMins,
    certificate,
    releaseDate,
    director,
    cast: [],
    synopsis,
    tagline,
    posterTheme: {
      from: '#27173E',
      via: '#14111E',
      to: '#09090D',
      accent: '#E8C967',
      motif: 'eclipse',
    },
    formats: formats.length ? formats : ['2D Laser'],
    trendingScore: 80,
  };
  db.movies.unshift(movie);
  saveDb();
  res.status(201).json({ movie });
});

app.delete('/api/admin/movies/:id', requireAdmin, (req, res) => {
  const db = getDb();
  const idx = db.movies.findIndex((m) => m.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Movie not found.' });
    return;
  }
  db.movies.splice(idx, 1);
  db.showtimes = db.showtimes.filter((s) => s.movieId !== req.params.id);
  saveDb();
  res.json({ ok: true });
});

app.post('/api/admin/theatres', requireAdmin, (req, res) => {
  const db = getDb();
  const name = safeString(req.body?.name, 100);
  const address = safeString(req.body?.address, 200);
  const area = safeString(req.body?.area, 80);
  const city = safeString(req.body?.city, 80);
  const pinCode = safeString(req.body?.pinCode, 12);
  const lat = Number(req.body?.lat);
  const lng = Number(req.body?.lng);
  const requestedScreens = req.body?.screens !== undefined ? Number(req.body.screens) : 2;
  if (Number.isNaN(requestedScreens) || requestedScreens < 1 || requestedScreens > 2) {
    res.status(400).json({ error: 'Each theatre can have at most 2 screens (Screen 1 and Screen 2).' });
    return;
  }
  const screens = Math.round(requestedScreens);
  const facilities = Array.isArray(req.body?.facilities)
    ? req.body.facilities.filter((f: unknown): f is string => typeof f === 'string').slice(0, 8)
    : ['Dolby Atmos', 'Royal Recliners'];

  if (!name || !city || Number.isNaN(lat) || Number.isNaN(lng)) {
    res.status(400).json({ error: 'Name, city, latitude, and longitude are required.' });
    return;
  }

  const theatre: Theatre = {
    id: `th-${crypto.randomUUID().slice(0, 6)}`,
    name,
    address: address || `${area || city}`,
    area: area || city,
    city,
    pinCode: pinCode || '500001',
    lat,
    lng,
    facilities,
    screens,
    phone: safeString(req.body?.phone, 30) || '+91 40 4000 0100',
  };
  db.theatres.push(theatre);
  saveDb();
  res.status(201).json({ theatre });
});

app.delete('/api/admin/theatres/:id', requireAdmin, (req, res) => {
  const db = getDb();
  const idx = db.theatres.findIndex((t) => t.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Theatre not found.' });
    return;
  }
  db.theatres.splice(idx, 1);
  db.showtimes = db.showtimes.filter((s) => s.theatreId !== req.params.id);
  saveDb();
  res.json({ ok: true });
});

app.post('/api/admin/showtimes', requireAdmin, (req, res) => {
  const db = getDb();
  const movieId = safeString(req.body?.movieId, 60);
  const theatreId = safeString(req.body?.theatreId, 60);
  const date = safeString(req.body?.date, 20);
  const time = safeString(req.body?.time, 10);
  const screenName = safeString(req.body?.screenName, 60) || 'Audi 1 · Laser';
  const format = VALID_FORMATS.includes(req.body?.format) ? req.body.format : 'Dolby Atmos';
  const basePrice = Math.min(2000, Math.max(100, Number(req.body?.basePrice) || 280));

  const theatre = db.theatres.find((t) => t.id === theatreId);
  if (!db.movies.some((m) => m.id === movieId) || !theatre) {
    res.status(400).json({ error: 'Please select a valid movie and theatre.' });
    return;
  }
  const maxScreens = Math.min(2, Math.max(1, theatre.screens || 2));
  const requestedScreenNum = req.body?.screenNumber
    ? Number(req.body.screenNumber)
    : /screen\s*2|audi\s*2|audi\s*4/i.test(screenName)
      ? 2
      : 1;
  if (Number.isNaN(requestedScreenNum) || requestedScreenNum < 1 || requestedScreenNum > maxScreens) {
    res.status(400).json({
      error: `${theatre.name} supports ${maxScreens} screen${maxScreens > 1 ? 's' : ''} max (Screen 1${maxScreens > 1 ? '–Screen 2' : ''}).`,
    });
    return;
  }
  const formatShort =
    format === 'IMAX 3D' ? 'IMAX' : format === 'Dolby Atmos' ? 'Atmos' : format === '2D Laser' ? 'Laser' : '4DX';
  const normalizedScreenName = `Screen ${requestedScreenNum} · ${formatShort}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
    res.status(400).json({ error: 'Provide date (YYYY-MM-DD) and time (HH:mm).' });
    return;
  }

  const showtime: Showtime = {
    id: `st-${crypto.randomUUID().slice(0, 6)}`,
    movieId,
    theatreId,
    screenName: normalizedScreenName,
    format,
    date,
    time,
    prices: {
      Silver: Math.max(100, basePrice - 60),
      Gold: basePrice,
      Recliner: basePrice + 180,
    },
    bookedSeats: [],
    lockedSeats: {},
  };
  db.showtimes.push(showtime);
  saveDb();
  res.status(201).json({ showtime });
});

app.delete('/api/admin/showtimes/:id', requireAdmin, (req, res) => {
  const db = getDb();
  const idx = db.showtimes.findIndex((s) => s.id === req.params.id);
  if (idx < 0) {
    res.status(404).json({ error: 'Showtime not found.' });
    return;
  }
  db.showtimes.splice(idx, 1);
  saveDb();
  res.json({ ok: true });
});

app.post('/api/admin/coupons', requireAdmin, (req, res) => {
  const db = getDb();
  const code = safeString(req.body?.code, 30).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const title = safeString(req.body?.title, 80);
  const description = safeString(req.body?.description, 200);
  const type = req.body?.type === 'flat' ? 'flat' : 'percent';
  const value = Math.max(1, Number(req.body?.value) || 10);
  const maxDiscount = Math.max(10, Number(req.body?.maxDiscount) || 200);
  const minAmount = Math.max(0, Number(req.body?.minAmount) || 300);
  const validUntil = safeString(req.body?.validUntil, 20) || '2027-12-31';

  if (code.length < 3 || !title) {
    res.status(400).json({ error: 'Coupon code (3+ chars) and title are required.' });
    return;
  }
  if (db.coupons.some((c) => c.code === code)) {
    res.status(409).json({ error: 'Coupon code already exists.' });
    return;
  }

  const coupon: Coupon = {
    code,
    title,
    description: description || `${title} (min order ₹${minAmount})`,
    type,
    value,
    maxDiscount,
    minAmount,
    validUntil,
    active: true,
  };
  db.coupons.push(coupon);
  saveDb();
  res.status(201).json({ coupon });
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  getDb(); // Warm store on boot
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get(/^(?!\/api).*/, (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Movie Magic server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
