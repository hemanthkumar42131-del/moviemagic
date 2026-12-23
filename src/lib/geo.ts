export interface GeoCoords {
  lat: number;
  lng: number;
}

export interface LiveGeoSnapshot {
  coords: GeoCoords;
  accuracyMeters: number | null;
  headingDeg: number | null;
  speedMps: number | null;
  updatedAt: number;
}

export function haversineDistanceKm(a: GeoCoords, b: GeoCoords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function estimateDriveTimeLabel(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.max(3, Math.round(distanceKm * 5))} min drive`;
  }
  const avgSpeedKmh = distanceKm > 15 ? 42 : 24;
  const mins = Math.round((distanceKm / avgSpeedKmh) * 60);
  if (mins < 60) return `~${mins} min drive`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `~${h}h ${m}m drive` : `~${h}h drive`;
}

export function formatDistanceMeters(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatDurationMillis(durationMs: number): string {
  const totalMins = Math.max(1, Math.round(durationMs / 60000));
  if (totalMins < 60) return `${totalMins} min`;
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function buildGoogleMapsDirectionsUrl(
  destLat: number,
  destLng: number,
  destLabel: string,
  origin?: GeoCoords | null
): string {
  const params = new URLSearchParams({
    api: '1',
    destination: `${destLat},${destLng}`,
    travelmode: 'driving',
  });
  if (origin) {
    params.set('origin', `${origin.lat},${origin.lng}`);
  }
  if (destLabel) {
    params.set('destination_place_id', '');
    params.delete('destination_place_id');
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
