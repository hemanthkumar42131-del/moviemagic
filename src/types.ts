export type MovieLanguage = 'Telugu' | 'Hindi' | 'Tamil' | 'Malayalam' | 'English';

export type MovieFormat = 'IMAX 3D' | 'Dolby Atmos' | '4DX' | '2D Laser';

export type SeatTier = 'Silver' | 'Gold' | 'Recliner';

export type ViewRoute =
  | 'home'
  | 'theatres'
  | 'bookmyshow'
  | 'tickets'
  | 'offers'
  | 'dashboard'
  | 'admin'
  | 'booking'
  | 'ticket';

export interface Movie {
  id: string;
  title: string;
  language: MovieLanguage;
  genres: string[];
  rating: number;
  ratingCount: number;
  durationMins: number;
  certificate: string;
  releaseDate: string;
  director: string;
  cast: string[];
  synopsis: string;
  tagline: string;
  posterUrl?: string;
  posterTheme: {
    from: string;
    via: string;
    to: string;
    accent: string;
    motif: 'eclipse' | 'noir' | 'waves' | 'compass' | 'velocity' | 'lantern' | 'ember';
  };
  formats: MovieFormat[];
  featured?: boolean;
  trendingScore: number;
}

export interface Theatre {
  id: string;
  name: string;
  address: string;
  area: string;
  city: string;
  pinCode: string;
  lat: number;
  lng: number;
  facilities: string[];
  screens: number;
  phone: string;
}

export interface Showtime {
  id: string;
  movieId: string;
  theatreId: string;
  screenName: string;
  format: MovieFormat;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm (24h)
  prices: Record<SeatTier, number>;
  bookedSeats: string[];
  lockedSeats?: Record<string, { userId: string; expiresAt: number }>;
}

export interface FoodItem {
  id: string;
  name: string;
  category: 'Popcorn' | 'Snacks' | 'Beverages' | 'Combos' | 'Desserts';
  description: string;
  price: number;
  veg: boolean;
  calories: string;
}

export interface Coupon {
  code: string;
  title: string;
  description: string;
  type: 'percent' | 'flat';
  value: number;
  maxDiscount: number;
  minAmount: number;
  minFoodAmount?: number;
  applicableFormat?: MovieFormat;
  firstBookingOnly?: boolean;
  validUntil: string;
  active: boolean;
}

export interface Review {
  id: string;
  movieId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface FoodOrderItem {
  foodId: string;
  name: string;
  price: number;
  qty: number;
}

export type BookingStatus =
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'CANCELLED';

export type PaymentMode = 'LIVE_GATEWAY' | 'SANDBOX_VERIFICATION';

export interface Booking {
  id: string;
  bookingCode: string;
  userId: string;
  userName: string;
  userEmail: string;
  movieId: string;
  movieTitle: string;
  movieLanguage: MovieLanguage;
  theatreId: string;
  theatreName: string;
  theatreAddress: string;
  showtimeId: string;
  showDate: string;
  showTime: string;
  screenName: string;
  format: MovieFormat;
  seats: { id: string; tier: SeatTier; price: number }[];
  foodItems: FoodOrderItem[];
  ticketSubtotal: number;
  foodSubtotal: number;
  convenienceFee: number;
  discountAmount: number;
  couponCode: string | null;
  totalAmount: number;
  status: BookingStatus;
  paymentMode: PaymentMode;
  paymentReference: string;
  notificationStatus: string;
  qrPayload: string;
  createdAt: string;
  cancelledAt?: string;
  refundAmount?: number;
}

export interface UserPublic {
  id: string;
  name: string;
  email: string;
  phone: string;
  preferredLanguages: MovieLanguage[];
  favouriteGenres: string[];
  favouriteMovieIds: string[];
  role: 'user' | 'admin';
  createdAt: string;
}

export interface AuthState {
  token: string | null;
  user: UserPublic | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  suggestedMovieIds?: string[];
}

export interface AISearchResult {
  query: string;
  summary: string;
  matchedMovieIds: string[];
  filtersApplied: {
    languages?: string[];
    genres?: string[];
    minRating?: number;
    releaseWindow?: string;
  };
  suggestions: string[];
}

export interface AIRecommendation {
  movieId: string;
  reason: string;
  matchLabel: string;
}

export interface AdminAnalytics {
  totalRevenue: number;
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  totalTicketsSold: number;
  foodRevenue: number;
  avgOrderValue: number;
  totalUsers: number;
  revenueByMovie: { movieId: string; title: string; language: string; revenue: number; tickets: number }[];
  revenueByLanguage: { language: string; revenue: number; bookings: number }[];
  revenueByDate: { date: string; revenue: number; bookings: number }[];
  popularTheatres: { theatreId: string; name: string; city: string; bookings: number; revenue: number }[];
}

export interface PaymentConfigStatus {
  liveGatewayConfigured: boolean;
  providerName: string;
  notificationsConfigured: boolean;
  notificationProvider: string;
}
