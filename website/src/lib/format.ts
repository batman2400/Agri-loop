const COLOMBO_TZ = 'Asia/Colombo';

/**
 * Formats integer minor units (cents) into plain LKR strings, e.g. "LKR 250" or "LKR 250.50".
 */
export function formatLkr(minor: number): string {
  const whole = Math.trunc(minor / 100);
  const cents = Math.abs(minor % 100);
  if (cents === 0) {
    return `LKR ${whole.toLocaleString('en-US')}`;
  }
  return `LKR ${(minor / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatQuantity(qty: number, unit: 'bundle' | 'kg'): string {
  if (unit === 'bundle') {
    return `${qty} ${qty === 1 ? 'bundle' : 'bundles'}`;
  }
  const formatted = Number.isInteger(qty)
    ? qty.toString()
    : qty.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  return `${formatted} kg`;
}

function colomboDayKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: COLOMBO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

/**
 * Formats a pickup window in Asia/Colombo time, pairing relative labels ("Today", "Tomorrow")
 * with the actual calendar date ("24 Dec") as required by docs/05-ui-ux.md.
 */
export function formatPickupWindow(
  startIso: string | null,
  endIso: string | null,
  now: Date = new Date(),
): string {
  if (!startIso || !endIso) {
    return 'Pickup window not set yet';
  }
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 'Pickup window invalid';
  }

  const startDay = colomboDayKey(start);
  const endDay = colomboDayKey(end);
  const todayKey = colomboDayKey(now);
  const tomorrowKey = colomboDayKey(new Date(now.getTime() + 86_400_000));

  const dateFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: COLOMBO_TZ,
    day: 'numeric',
    month: 'short',
  });
  const timeFmt = new Intl.DateTimeFormat('en-US', {
    timeZone: COLOMBO_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const dateText = dateFmt.format(start);
  const relativePrefix =
    startDay === todayKey ? `Today, ${dateText}` : startDay === tomorrowKey ? `Tomorrow, ${dateText}` : dateText;

  const startTime = timeFmt.format(start).toLowerCase();
  const endTime = timeFmt.format(end).toLowerCase();
  if (startDay === endDay) {
    return `${relativePrefix} · ${startTime} – ${endTime}`;
  }
  return `${relativePrefix}, ${startTime} – ${dateFmt.format(end)}, ${endTime}`;
}

export function formatColomboTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: COLOMBO_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

/**
 * Converts a local Colombo date ("YYYY-MM-DD") and time ("HH:MM") into an explicit
 * +05:30 ISO 8601 timestamp regardless of the browser's host timezone.
 */
export function colomboDateTimeToIso(dateStr: string, timeStr: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}$/.test(timeStr)) {
    return null;
  }
  const isoWithOffset = `${dateStr}T${timeStr}:00+05:30`;
  const parsed = new Date(isoWithOffset);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function isoToColomboParts(iso: string | null): { date: string; time: string } {
  const target = iso ? new Date(iso) : null;
  if (!target || Number.isNaN(target.getTime())) {
    return { date: '', time: '' };
  }
  const date = colomboDayKey(target);
  const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: COLOMBO_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(target);
  return { date, time: timeParts };
}

export function defaultColomboWindowInputs(now: Date = new Date()): {
  date: string;
  startTime: string;
  endTime: string;
} {
  const candidateStart = new Date(now.getTime() + 90 * 60_000);
  candidateStart.setUTCMinutes(0, 0, 0);
  if (candidateStart.getTime() <= now.getTime() + 30 * 60_000) {
    candidateStart.setTime(candidateStart.getTime() + 3_600_000);
  }
  const s = isoToColomboParts(candidateStart.toISOString());
  const startHour = Number.parseInt(s.time.split(':')[0] ?? '0', 10);

  // Late night in Colombo (>= 21:00): default to tomorrow morning 09:00–12:00 so start < end always holds on one date
  if (startHour >= 21) {
    const tomorrow = new Date(candidateStart.getTime() + (24 - startHour + 9) * 3_600_000);
    const t = isoToColomboParts(tomorrow.toISOString());
    return {
      date: t.date,
      startTime: '09:00',
      endTime: '12:00',
    };
  }

  const endHour = Math.min(23, startHour + 3);
  return {
    date: s.date,
    startTime: `${String(startHour).padStart(2, '0')}:00`,
    endTime: `${String(endHour).padStart(2, '0')}:00`,
  };
}

/**
 * Exact decimal kg -> integer grams parser (up to 3 decimals) and half-up bulk total calculation,
 * matching backend/src/common/domain/units.ts without binary float drift.
 */
export function parseKgToGrams(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+(?:\.\d{1,3})?$/.test(trimmed)) return null;
  const [whole, frac = ''] = trimmed.split('.');
  const grams = Number(whole) * 1000 + Number(frac.padEnd(3, '0'));
  return Number.isSafeInteger(grams) ? grams : null;
}

export function computeBulkTotalMinor(ratePerKgMinor: number, grams: number): number {
  const numerator = BigInt(ratePerKgMinor) * BigInt(grams);
  return Number((numerator * 2n + 1000n) / 2000n);
}
