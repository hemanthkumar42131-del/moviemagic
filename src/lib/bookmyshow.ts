export interface BmsCityOption {
  slug: string;
  label: string;
}

export const BMS_CITIES: BmsCityOption[] = [
  { slug: 'hyderabad', label: 'Hyderabad' },
  { slug: 'bengaluru', label: 'Bengaluru' },
  { slug: 'mumbai', label: 'Mumbai' },
  { slug: 'chennai', label: 'Chennai' },
  { slug: 'national-capital-region-ncr', label: 'Delhi-NCR' },
  { slug: 'kochi', label: 'Kochi' },
  { slug: 'pune', label: 'Pune' },
  { slug: 'kolkata', label: 'Kolkata' },
];

export interface LiveBmsMovie {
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
}

export interface LiveBmsResponse {
  city: string;
  citySlug: string;
  fetchedAt: string;
  nowShowing: LiveBmsMovie[];
  upcoming: LiveBmsMovie[];
  sources: { url: string; title?: string }[];
  cached?: boolean;
}

export function getBmsCityMoviesUrl(citySlug: string): string {
  const safeSlug = encodeURIComponent(citySlug || 'hyderabad');
  return `https://in.bookmyshow.com/${safeSlug}/movies`;
}

export function getBmsCityUpcomingUrl(citySlug: string): string {
  const safeSlug = encodeURIComponent(citySlug || 'hyderabad');
  return `https://in.bookmyshow.com/${safeSlug}/movies/upcoming`;
}

export function getBmsCityCinemasUrl(citySlug: string): string {
  const safeSlug = encodeURIComponent(citySlug || 'hyderabad');
  return `https://in.bookmyshow.com/${safeSlug}/cinemas`;
}

export function getBmsGlobalUpcomingUrl(): string {
  return 'https://in.bookmyshow.com/explore/upcoming-movies';
}

export function findBmsCitySlug(cityLabel?: string): string {
  if (!cityLabel) return 'hyderabad';
  const norm = cityLabel.trim().toLowerCase();
  const match = BMS_CITIES.find(
    (c) =>
      c.label.toLowerCase() === norm ||
      c.slug.toLowerCase() === norm ||
      norm.includes(c.slug.toLowerCase()) ||
      (norm.includes('delhi') && c.slug === 'national-capital-region-ncr') ||
      (norm.includes('bangalore') && c.slug === 'bengaluru')
  );
  return match?.slug || 'hyderabad';
}

export function getBmsMovieLink(title: string, citySlug: string, directUrl?: string): string {
  if (directUrl && /^https:\/\/in\.bookmyshow\.com\//i.test(directUrl)) {
    return directUrl;
  }
  const q = encodeURIComponent(`site:in.bookmyshow.com ${title} ${citySlug.replace(/-/g, ' ')}`);
  return `https://www.google.com/search?q=${q}`;
}

export function getBmsDirectMovieSearchUrl(title: string, cityLabel?: string): string {
  const q = encodeURIComponent(`site:in.bookmyshow.com ${title}${cityLabel ? ` ${cityLabel}` : ''}`);
  return `https://www.google.com/search?q=${q}`;
}
