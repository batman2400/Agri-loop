/**
 * Quantity and money helpers (docs/02-technical-requirements.md, P04/P05/P07).
 *
 * - Retail quantities are whole bundles.
 * - Wholesale quantities are entered in kg with up to three decimals and stored as integer grams.
 * - LKR is stored as integer minor units (cents). Bulk totals round `rate × grams ÷ 1000` once,
 *   halves up.
 *
 * Everything here is pure so it can be unit-tested against boundary cases.
 */

export const MAX_RETAIL_BUNDLES = 10_000;
export const MAX_WHOLESALE_GRAMS = 100_000_000; // 100 tonnes per lot (demo cap)
export const MAX_UNIT_PRICE_MINOR = 10_000_000; // LKR 100,000 per bundle / kg (demo cap)
export const MAX_TOTAL_MINOR = 2_000_000_000; // stays inside INTEGER columns

const DECIMAL_PATTERN = /^\d+(?:\.\d+)?$/;

/**
 * Parses a non-negative decimal into an integer scaled by `10^scale`.
 * Returns null for negatives, exponents, blanks or more fraction digits than `scale`.
 * Operates on the decimal string so binary floating point never rounds user input.
 */
export function parseScaledDecimal(raw: unknown, scale: number): number | null {
  if (typeof raw !== 'number' && typeof raw !== 'string') {
    return null;
  }
  if (typeof raw === 'number' && !Number.isFinite(raw)) {
    return null;
  }
  // Number#toString never emits exponents for the magnitudes accepted by the API, but guard anyway.
  const text = (typeof raw === 'number' ? raw.toString() : raw).trim();
  if (!DECIMAL_PATTERN.test(text)) {
    return null;
  }
  const [whole, fraction = ''] = text.split('.');
  if (fraction.length > scale) {
    return null;
  }
  const scaled = Number(whole) * 10 ** scale + Number(fraction.padEnd(scale, '0') || '0');
  return Number.isSafeInteger(scaled) ? scaled : null;
}

/** Kilograms (up to 3 decimals) to integer grams. */
export function kgToGrams(raw: unknown): number | null {
  return parseScaledDecimal(raw, 3);
}

/** LKR (up to 2 decimals) to integer minor units. */
export function lkrToMinor(raw: unknown): number | null {
  return parseScaledDecimal(raw, 2);
}

/** Integer grams to kilograms as a number with at most three decimals. */
export function gramsToKg(grams: number): number {
  return grams / 1000;
}

/** Integer minor units to LKR as a number with at most two decimals. */
export function minorToLkr(minor: number): number {
  return minor / 100;
}

/**
 * Total for `grams` at `ratePerKgMinor` — round(rate × grams ÷ 1000) once, halves up.
 * Uses BigInt so intermediate products never lose precision.
 */
export function bulkTotalMinor(ratePerKgMinor: number, grams: number): number {
  const numerator = BigInt(ratePerKgMinor) * BigInt(grams);
  return Number((numerator * 2n + 1000n) / 2000n);
}

/** Total for whole retail bundles. */
export function retailTotalMinor(ratePerBundleMinor: number, bundles: number): number {
  return ratePerBundleMinor * bundles;
}

/**
 * Wholesale effective minimum: the smaller of the published minimum and the current
 * available grams. A remainder below the published minimum is claimable only in full.
 */
export function effectiveMinimumGrams(publishedMinGrams: number, availableGrams: number): number {
  return Math.min(publishedMinGrams, availableGrams);
}

export function isRemainderOnly(publishedMinGrams: number, availableGrams: number): boolean {
  return availableGrams > 0 && availableGrams < publishedMinGrams;
}

/** Display quantity: bundles for retail, kilograms for wholesale. */
export function displayQuantity(stream: 'RETAIL' | 'WHOLESALE', baseQty: number): number {
  return stream === 'WHOLESALE' ? gramsToKg(baseQty) : baseQty;
}
