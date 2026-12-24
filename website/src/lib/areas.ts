import type { AreaOption } from './catalog-types';

export const DEMO_AREAS: readonly AreaOption[] = [
  { key: 'colombo-03', name: 'Colombo 03' },
  { key: 'dehiwala', name: 'Dehiwala' },
  { key: 'maharagama', name: 'Maharagama' },
  { key: 'nugegoda', name: 'Nugegoda' },
  { key: 'peliyagoda', name: 'Peliyagoda' },
] as const;

export function getAreaLabel(key: string | null | undefined): string {
  if (!key) return 'All Colombo demo areas';
  return DEMO_AREAS.find((a) => a.key === key)?.name ?? key;
}

/**
 * Approximate demo bounding boxes around the 5 Colombo-area neighborhoods.
 * Used strictly in-memory inside the browser when the visitor clicks "Use my location";
 * coordinates are immediately discarded and never stored or sent to the API.
 */
interface AreaBounds {
  key: string;
  name: string;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

const DEMO_AREA_BOUNDS: readonly AreaBounds[] = [
  { key: 'peliyagoda', name: 'Peliyagoda', minLat: 6.945, maxLat: 6.98, minLng: 79.875, maxLng: 79.915 },
  { key: 'colombo-03', name: 'Colombo 03', minLat: 6.895, maxLat: 6.925, minLng: 79.84, maxLng: 79.868 },
  { key: 'nugegoda', name: 'Nugegoda', minLat: 6.855, maxLat: 6.885, minLng: 79.88, maxLng: 79.91 },
  { key: 'dehiwala', name: 'Dehiwala', minLat: 6.835, maxLat: 6.87, minLng: 79.855, maxLng: 79.88 },
  { key: 'maharagama', name: 'Maharagama', minLat: 6.83, maxLat: 6.86, minLng: 79.91, maxLng: 79.945 },
];

export function matchCoordinatesToDemoArea(lat: number, lng: number): AreaOption | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  for (const box of DEMO_AREA_BOUNDS) {
    if (lat >= box.minLat && lat <= box.maxLat && lng >= box.minLng && lng <= box.maxLng) {
      return { key: box.key, name: box.name };
    }
  }
  return null;
}

export type LocationSuggestionOutcome =
  | { status: 'matched'; suggestedArea: AreaOption }
  | { status: 'outside' | 'denied' | 'timeout' | 'unavailable'; message: string };

/**
 * One-time optional discovery lookup (docs/02 "Discovery location").
 * Matches locally, discards raw coordinates, and asks the visitor to confirm before changing filters.
 */
export function requestAreaSuggestion(): Promise<LocationSuggestionOutcome> {
  if (typeof window === 'undefined' || !('geolocation' in navigator)) {
    return Promise.resolve({
      status: 'unavailable',
      message: 'Browser location is unavailable. Choose an area manually — your current filter is unchanged.',
    });
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const matched = matchCoordinatesToDemoArea(pos.coords.latitude, pos.coords.longitude);
        if (!matched) {
          resolve({
            status: 'outside',
            message:
              'Your location is outside the Colombo demo coverage areas. Your current area filter is unchanged.',
          });
          return;
        }
        resolve({ status: 'matched', suggestedArea: matched });
      },
      (err) => {
        if (err.code === 1) {
          resolve({
            status: 'denied',
            message: 'Location permission was declined. Choose any pickup area manually.',
          });
        } else if (err.code === 3) {
          resolve({
            status: 'timeout',
            message: 'Location lookup timed out. Choose any pickup area manually.',
          });
        } else {
          resolve({
            status: 'unavailable',
            message: 'Location could not be determined. Choose any pickup area manually.',
          });
        }
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 0 },
    );
  });
}
