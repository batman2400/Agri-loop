/**
 * Sample Colombo-area locations for the simulated MVP (docs/01 "Language and area").
 * Boundaries for the optional "Use my location" suggestion live in the website bundle so raw
 * coordinates never leave the browser.
 */
export const DEMO_AREA_OPTIONS = [
  { key: 'colombo-03', name: 'Colombo 03' },
  { key: 'dehiwala', name: 'Dehiwala' },
  { key: 'maharagama', name: 'Maharagama' },
  { key: 'nugegoda', name: 'Nugegoda' },
  { key: 'peliyagoda', name: 'Peliyagoda' },
] as const;

export type DemoAreaKey = (typeof DEMO_AREA_OPTIONS)[number]['key'];

const AREA_NAMES: Record<string, string> = Object.fromEntries(
  DEMO_AREA_OPTIONS.map((a) => [a.key, a.name]),
);

export function isKnownArea(key: unknown): key is DemoAreaKey {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(AREA_NAMES, key);
}

export function areaName(key: string): string {
  return AREA_NAMES[key] ?? key;
}
