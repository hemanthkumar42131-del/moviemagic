import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest, formatCurrency, formatDateShort, formatTime12h } from '../lib/api.ts';
import type {
  AdminAnalytics,
  Booking,
  Coupon,
  Movie,
  MovieFormat,
  MovieLanguage,
  Showtime,
  Theatre,
  UserPublic,
} from '../types.ts';

interface AdminViewProps {
  token: string | null;
  user: UserPublic | null;
  movies: Movie[];
  theatres: Theatre[];
  showtimes: Showtime[];
  coupons: Coupon[];
  onAdminAuthenticated: (token: string, user: UserPublic) => void;
  onCatalogChanged: () => void;
}

type AdminTab = 'analytics' | 'movies' | 'theatres' | 'showtimes' | 'bookings' | 'users' | 'coupons';

export function AdminView({
  token,
  user,
  movies,
  theatres,
  showtimes,
  coupons,
  onAdminAuthenticated,
  onCatalogChanged,
}: AdminViewProps) {
  const [setupStatus, setSetupStatus] = useState<{
    envConfigured: boolean;
    claimed: boolean;
    needsFirstRunClaim: boolean;
  } | null>(null);
  const [adminEmail, setAdminEmail] = useState('admin@moviemagic.app');
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('analytics');
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [users, setUsers] = useState<(UserPublic & { bookingCount: number })[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Add Movie form state
  const [mTitle, setMTitle] = useState('');
  const [mLang, setMLang] = useState<MovieLanguage>('Telugu');
  const [mGenres, setMGenres] = useState('Drama, Thriller');
  const [mDuration, setMDuration] = useState('140');
  const [mDirector, setMDirector] = useState('');
  const [mRelease, setMRelease] = useState('2026-12-25');

  // Add Theatre form state
  const [tName, setTName] = useState('');
  const [tCity, setTCity] = useState('Hyderabad');
  const [tArea, setTArea] = useState('');
  const [tPin, setTPin] = useState('500081');
  const [tLat, setTLat] = useState('17.4450');
  const [tLng, setTLng] = useState('78.3900');
  const [tScreens, setTScreens] = useState<'1' | '2'>('2');

  // Add Showtime form state
  const [sMovieId, setSMovieId] = useState(movies[0]?.id || '');
  const [sTheatreId, setSTheatreId] = useState(theatres[0]?.id || '');
  const [sDate, setSDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sTime, setSTime] = useState('19:30');
  const [sFormat, setSFormat] = useState<MovieFormat>('Dolby Atmos');
  const [sScreenNum, setSScreenNum] = useState<'1' | '2'>('1');
  const [sPrice, setSPrice] = useState('280');

  // Add Coupon form state
  const [cCode, setCCode] = useState('');
  const [cTitle, setCTitle] = useState('');
  const [cValue, setCValue] = useState('15');
  const [cMax, setCMax] = useState('200');
  const [cMin, setCMin] = useState('400');

  const isAdmin = Boolean(token && user?.role === 'admin');

  useEffect(() => {
    if (isAdmin) return;
    apiRequest<{ envConfigured: boolean; claimed: boolean; needsFirstRunClaim: boolean }>(
      '/api/admin/setup-status'
    )
      .then(setSetupStatus)
      .catch(() => {});
  }, [isAdmin]);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin || !token) return;
    try {
      const [aRes, bRes, uRes] = await Promise.all([
        apiRequest<{ analytics: AdminAnalytics }>('/api/admin/analytics', { token }),
        apiRequest<{ bookings: Booking[] }>('/api/admin/bookings', { token }),
        apiRequest<{ users: (UserPublic & { bookingCount: number })[] }>('/api/admin/users', { token }),
      ]);
      setAnalytics(aRes.analytics);
      setBookings(bRes.bookings);
      setUsers(uRes.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin metrics.');
    }
  }, [isAdmin, token]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleAdminAuth = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const endpoint = setupStatus?.needsFirstRunClaim ? '/api/admin/claim' : '/api/admin/login';
      const body = setupStatus?.needsFirstRunClaim
        ? { email: adminEmail, password: adminPassword }
        : { password: adminPassword };
      const res = await apiRequest<{ token: string; user: UserPublic }>(endpoint, {
        method: 'POST',
        body,
      });
      onAdminAuthenticated(res.token, res.user);
      setAdminPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-7">
          <p className="text-xs font-medium text-[var(--mm-accent-2)]">Protected Console</p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[var(--mm-text)]">
            {setupStatus?.needsFirstRunClaim ? 'Set up admin access' : 'Admin sign in'}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[var(--mm-text-muted)]">
            {setupStatus?.needsFirstRunClaim
              ? 'No admin password has been set yet. Choose an admin password (8+ characters) to claim this console. It locks permanently once saved.'
              : 'Enter the administrator password to manage movies, theatres, showtimes, bookings, and revenue reports.'}
          </p>

          <form onSubmit={handleAdminAuth} className="mt-6 space-y-4">
            {setupStatus?.needsFirstRunClaim && (
              <div>
                <label className="block text-xs text-[var(--mm-text-muted)]">Admin email</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2.5 text-sm text-[var(--mm-text)]"
                />
              </div>
            )}
            <div>
              <label className="block text-xs text-[var(--mm-text-muted)]">Admin password</label>
              <input
                type="password"
                required
                minLength={setupStatus?.needsFirstRunClaim ? 8 : 1}
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder={setupStatus?.needsFirstRunClaim ? 'Choose 8+ character password' : 'Enter admin password'}
                className="mt-1.5 w-full rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2.5 text-sm text-[var(--mm-text)]"
              />
            </div>
            {authError && (
              <p className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {authError}
              </p>
            )}
            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-md bg-[var(--mm-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--mm-accent-ink)] hover:bg-[var(--mm-accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              {authLoading
                ? 'Verifying…'
                : setupStatus?.needsFirstRunClaim
                ? 'Claim Admin Access'
                : 'Sign In to Admin'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const handleAddMovie = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      await apiRequest('/api/admin/movies', {
        method: 'POST',
        token,
        body: {
          title: mTitle,
          language: mLang,
          genres: mGenres.split(',').map((s) => s.trim()).filter(Boolean),
          durationMins: Number(mDuration),
          director: mDirector || 'Resident Director',
          releaseDate: mRelease,
        },
      });
      setMTitle('');
      setMDirector('');
      setNotice('Movie added to catalog.');
      onCatalogChanged();
      loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add movie.');
    }
  };

  const handleDeleteMovie = async (id: string) => {
    try {
      await apiRequest(`/api/admin/movies/${id}`, { method: 'DELETE', token });
      setNotice('Movie and its showtimes removed.');
      onCatalogChanged();
      loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete movie.');
    }
  };

  const handleAddTheatre = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      await apiRequest('/api/admin/theatres', {
        method: 'POST',
        token,
        body: {
          name: tName,
          city: tCity,
          area: tArea || tCity,
          address: `${tArea || tCity}, ${tCity}`,
          pinCode: tPin,
          lat: Number(tLat),
          lng: Number(tLng),
          screens: Number(tScreens),
          facilities: ['Dolby Atmos', 'Royal Recliners', 'Valet Parking'],
        },
      });
      setTName('');
      setTArea('');
      setNotice('Theatre added to map directory.');
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add theatre.');
    }
  };

  const handleAddShowtime = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      await apiRequest('/api/admin/showtimes', {
        method: 'POST',
        token,
        body: {
          movieId: sMovieId || movies[0]?.id,
          theatreId: sTheatreId || theatres[0]?.id,
          date: sDate,
          time: sTime,
          format: sFormat,
          screenNumber: Number(sScreenNum),
          basePrice: Number(sPrice),
        },
      });
      setNotice('Showtime scheduled.');
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to schedule showtime.');
    }
  };

  const handleAddCoupon = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      await apiRequest('/api/admin/coupons', {
        method: 'POST',
        token,
        body: {
          code: cCode,
          title: cTitle,
          type: 'percent',
          value: Number(cValue),
          maxDiscount: Number(cMax),
          minAmount: Number(cMin),
        },
      });
      setCCode('');
      setCTitle('');
      setNotice('Coupon activated.');
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create coupon.');
    }
  };

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'analytics', label: 'Analytics' },
    { id: 'movies', label: `Movies (${movies.length})` },
    { id: 'theatres', label: `Theatres (${theatres.length})` },
    { id: 'showtimes', label: `Showtimes (${showtimes.length})` },
    { id: 'bookings', label: `Bookings (${bookings.length})` },
    { id: 'users', label: `Users (${users.length})` },
    { id: 'coupons', label: `Coupons (${coupons.length})` },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 pb-20">
      <div className="border-b border-[var(--mm-border)] pb-5">
        <p className="text-xs font-medium text-[var(--mm-accent-2)]">Operations Console</p>
        <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[var(--mm-text)]">
          Admin dashboard
        </h1>
        <div className="mt-5 flex flex-wrap gap-1.5 rounded-lg bg-[var(--mm-surface)] p-1 w-fit max-w-full">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'bg-[var(--mm-accent)] text-[var(--mm-accent-ink)]'
                  : 'text-[var(--mm-text-muted)] hover:text-[var(--mm-text)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <p className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </p>
      )}
      {error && (
        <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
          {error}
        </p>
      )}

      <div key={tab} className="animate-mm-step-forward">
      {/* Analytics */}
      {tab === 'analytics' && analytics && (
        <div className="mt-8 space-y-8">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: 'Confirmed Revenue', value: formatCurrency(analytics.totalRevenue) },
              { label: 'Tickets Sold', value: analytics.totalTicketsSold.toLocaleString('en-IN') },
              { label: 'Food Revenue', value: formatCurrency(analytics.foodRevenue) },
              { label: 'Registered Users', value: analytics.totalUsers.toLocaleString('en-IN') },
            ].map((kpi, idx) => (
              <div
                key={kpi.label}
                style={{ animationDelay: `${idx * 60}ms` }}
                className="mm-card-hover animate-mm-pop-in rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-5"
              >
                <p className="text-xs text-[var(--mm-text-subtle)]">{kpi.label}</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--mm-accent-2)]">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div
              className="animate-mm-fade-up rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-6"
              style={{ animationDelay: '180ms' }}
            >
              <h2 className="text-base font-semibold text-[var(--mm-text)]">Revenue by movie</h2>
              {analytics.revenueByMovie.length === 0 ? (
                <p className="mt-6 text-sm text-[var(--mm-text-subtle)]">
                  Confirmed bookings will populate live movie revenue charts here.
                </p>
              ) : (
                <div className="mt-5 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.revenueByMovie}>
                      <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                      <XAxis dataKey="title" stroke="#9E97B4" tick={{ fontSize: 11 }} />
                      <YAxis stroke="#9E97B4" tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          background: '#14131E',
                          border: '1px solid rgba(212,175,55,0.35)',
                          color: '#F5F3EF',
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="revenue" fill="var(--mm-accent)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div
              className="animate-mm-fade-up rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-6"
              style={{ animationDelay: '260ms' }}
            >
              <h2 className="text-base font-semibold text-[var(--mm-text)]">Revenue by language</h2>
              {analytics.revenueByLanguage.length === 0 ? (
                <p className="mt-6 text-sm text-[var(--mm-text-subtle)]">
                  No language sales data recorded yet. Complete a booking to view live breakdowns.
                </p>
              ) : (
                <div className="mt-5 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.revenueByLanguage}>
                      <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
                      <XAxis dataKey="language" stroke="#9E97B4" tick={{ fontSize: 11 }} />
                      <YAxis stroke="#9E97B4" tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          background: '#14131E',
                          border: '1px solid rgba(139,92,246,0.45)',
                          color: '#F5F3EF',
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="revenue" fill="var(--mm-accent-2)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Movies Tab */}
      {tab === 'movies' && (
        <div className="mt-8 space-y-6">
          <form onSubmit={handleAddMovie} className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-5 sm:grid-cols-6">
            <input required placeholder="Movie title" value={mTitle} onChange={(e) => setMTitle(e.target.value)} className="sm:col-span-2 rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)]" />
            <select value={mLang} onChange={(e) => setMLang(e.target.value as MovieLanguage)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)]">
              {(['Telugu', 'Hindi', 'Tamil', 'Malayalam', 'English'] as MovieLanguage[]).map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
            <input placeholder="Genres (comma sep)" value={mGenres} onChange={(e) => setMGenres(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)]" />
            <input type="number" placeholder="Mins" value={mDuration} onChange={(e) => setMDuration(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)]" />
            <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-md bg-[var(--mm-accent)] px-3 py-2 text-xs font-semibold text-[var(--mm-accent-ink)] cursor-pointer">
              <Plus className="h-3.5 w-3.5" /> Add Movie
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--mm-border)] text-[var(--mm-text-subtle)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Language</th>
                  <th className="px-4 py-3 font-medium">Genres</th>
                  <th className="px-4 py-3 font-medium">Rating</th>
                  <th className="px-4 py-3 font-medium">Release</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mm-border)]">
                {movies.map((m) => (
                  <tr key={m.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-medium text-[var(--mm-text)]">{m.title}</td>
                    <td className="px-4 py-3 text-[var(--mm-text-muted)]">{m.language}</td>
                    <td className="px-4 py-3 text-[var(--mm-text-subtle)]">{m.genres.join(', ')}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[var(--mm-accent-2)]">★ {m.rating.toFixed(1)}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-[var(--mm-text-subtle)]">{m.releaseDate}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteMovie(m.id)}
                        className="inline-flex items-center gap-1 text-red-300 hover:text-red-200 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Theatres Tab */}
      {tab === 'theatres' && (
        <div className="mt-8 space-y-6">
          <form onSubmit={handleAddTheatre} className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-5 sm:grid-cols-7">
            <input required placeholder="Theatre name" value={tName} onChange={(e) => setTName(e.target.value)} className="sm:col-span-2 rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)]" />
            <input required placeholder="Area" value={tArea} onChange={(e) => setTArea(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)]" />
            <input required placeholder="City" value={tCity} onChange={(e) => setTCity(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)]" />
            <input required placeholder="PIN Code" value={tPin} onChange={(e) => setTPin(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)]" />
            <select
              aria-label="Number of screens (max 2)"
              value={tScreens}
              onChange={(e) => setTScreens(e.target.value === '1' ? '1' : '2')}
              className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-2.5 py-2 text-xs text-[var(--mm-text)]"
            >
              <option value="2">2 Screens (Max)</option>
              <option value="1">1 Screen</option>
            </select>
            <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-md bg-[var(--mm-accent)] px-3 py-2 text-xs font-semibold text-[var(--mm-accent-ink)] cursor-pointer">
              <Plus className="h-3.5 w-3.5" /> Add Theatre
            </button>
          </form>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {theatres.map((t) => (
              <div key={t.id} className="rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-4 flex justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--mm-text)]">{t.name}</p>
                  <p className="mt-1 text-xs text-[var(--mm-text-subtle)]">{t.address} · {t.pinCode}</p>
                  <p className="mt-1 text-[11px] text-[var(--mm-text-muted)]">{t.facilities.join(' · ')}</p>
                </div>
                <span className="font-mono text-xs text-[var(--mm-accent-2)] shrink-0">{t.screens} scr</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Showtimes Tab */}
      {tab === 'showtimes' && (
        <div className="mt-8 space-y-6">
          <form onSubmit={handleAddShowtime} className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-5 sm:grid-cols-7">
            <select value={sMovieId} onChange={(e) => setSMovieId(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-2.5 py-2 text-xs text-[var(--mm-text)]">
              {movies.map((m) => (
                <option key={m.id} value={m.id}>{m.title}</option>
              ))}
            </select>
            <select value={sTheatreId} onChange={(e) => setSTheatreId(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-2.5 py-2 text-xs text-[var(--mm-text)]">
              {theatres.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            <select
              aria-label="Screen number"
              value={sScreenNum}
              onChange={(e) => setSScreenNum(e.target.value === '2' ? '2' : '1')}
              className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-2.5 py-2 text-xs text-[var(--mm-text)]"
            >
              <option value="1">Screen 1</option>
              {(theatres.find((t) => t.id === (sTheatreId || theatres[0]?.id))?.screens ?? 2) >= 2 && (
                <option value="2">Screen 2</option>
              )}
            </select>
            <input type="date" value={sDate} onChange={(e) => setSDate(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-2.5 py-2 text-xs text-[var(--mm-text)]" />
            <input type="time" value={sTime} onChange={(e) => setSTime(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-2.5 py-2 text-xs text-[var(--mm-text)]" />
            <input type="number" placeholder="Gold ₹" value={sPrice} onChange={(e) => setSPrice(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-2.5 py-2 text-xs text-[var(--mm-text)]" />
            <button type="submit" className="rounded-md bg-[var(--mm-accent)] px-3 py-2 text-xs font-semibold text-[var(--mm-accent-ink)] cursor-pointer">
              Schedule
            </button>
          </form>

          <div className="overflow-x-auto rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--mm-border)] text-[var(--mm-text-subtle)]">
                <tr>
                  <th className="px-4 py-3">Movie</th>
                  <th className="px-4 py-3">Theatre</th>
                  <th className="px-4 py-3">Screen</th>
                  <th className="px-4 py-3">Date & Time</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3 text-right">Gold Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mm-border)]">
                {showtimes.slice(0, 25).map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 text-[var(--mm-text)]">{movies.find((m) => m.id === s.movieId)?.title || s.movieId}</td>
                    <td className="px-4 py-2.5 text-[var(--mm-text-muted)]">{theatres.find((t) => t.id === s.theatreId)?.name || s.theatreId}</td>
                    <td className="px-4 py-2.5 font-mono text-[var(--mm-accent-2)] whitespace-nowrap">{s.screenName}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[var(--mm-text-muted)]">{formatDateShort(s.date)} · {formatTime12h(s.time)}</td>
                    <td className="px-4 py-2.5 text-[var(--mm-text-subtle)]">{s.format}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--mm-accent-2)]">{formatCurrency(s.prices.Gold)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bookings Tab */}
      {tab === 'bookings' && (
        <div className="mt-8 overflow-x-auto rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)]">
          {bookings.length === 0 ? (
            <p className="p-8 text-sm text-[var(--mm-text-muted)]">No bookings recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--mm-border)] text-[var(--mm-text-subtle)]">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Guest</th>
                  <th className="px-4 py-3">Movie</th>
                  <th className="px-4 py-3">Seats</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mm-border)]">
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-mono text-[var(--mm-accent-2)]">{b.bookingCode}</td>
                    <td className="px-4 py-3 text-[var(--mm-text)]">{b.userName}</td>
                    <td className="px-4 py-3 text-[var(--mm-text-muted)]">{b.movieTitle}</td>
                    <td className="px-4 py-3 font-mono text-[var(--mm-text-muted)]">{b.seats.map((s) => s.id).join(', ')}</td>
                    <td className="px-4 py-3 text-[var(--mm-text-muted)]">{b.status}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--mm-text)]">{formatCurrency(b.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Users Tab */}
      {tab === 'users' && (
        <div className="mt-8 overflow-x-auto rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)]">
          {users.length === 0 ? (
            <p className="p-8 text-sm text-[var(--mm-text-muted)]">No registered customers yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--mm-border)] text-[var(--mm-text-subtle)]">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Languages</th>
                  <th className="px-4 py-3 text-right">Confirmed Bookings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--mm-border)]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 text-[var(--mm-text)]">{u.name}</td>
                    <td className="px-4 py-3 text-[var(--mm-text-muted)]">{u.email}</td>
                    <td className="px-4 py-3 text-[var(--mm-text-muted)]">{u.preferredLanguages.join(', ')}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--mm-accent-2)]">{u.bookingCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Coupons Tab */}
      {tab === 'coupons' && (
        <div className="mt-8 space-y-6">
          <form onSubmit={handleAddCoupon} className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-5 sm:grid-cols-6">
            <input required placeholder="CODE" value={cCode} onChange={(e) => setCCode(e.target.value.toUpperCase())} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 font-mono text-xs text-[var(--mm-text)]" />
            <input required placeholder="Offer title" value={cTitle} onChange={(e) => setCTitle(e.target.value)} className="sm:col-span-2 rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)]" />
            <input type="number" placeholder="% off" value={cValue} onChange={(e) => setCValue(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)]" />
            <input type="number" placeholder="Min ₹" value={cMin} onChange={(e) => setCMin(e.target.value)} className="rounded-md border border-white/12 bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)]" />
            <button type="submit" className="rounded-md bg-[var(--mm-accent)] px-3 py-2 text-xs font-semibold text-[var(--mm-accent-ink)] cursor-pointer">
              Add Coupon
            </button>
          </form>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {coupons.map((c) => (
              <div key={c.code} className="rounded-xl border border-[var(--mm-border)] bg-[var(--mm-surface)] p-4 flex justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-semibold text-[var(--mm-accent-2)]">{c.code}</p>
                  <p className="mt-1 text-sm text-[var(--mm-text)]">{c.title}</p>
                  <p className="mt-1 text-xs text-[var(--mm-text-subtle)]">Min {formatCurrency(c.minAmount)} · Valid to {c.validUntil}</p>
                </div>
                <span className="text-xs text-emerald-300 shrink-0">Active</span>
              </div>
            ))}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
