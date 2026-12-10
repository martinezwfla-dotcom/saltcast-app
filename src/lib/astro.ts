/**
 * Sun and moon times worked out on the phone (no data needed), for the Daylight card, the day page and the
 * Saltcast Local moon calendar. Positions use the standard low-precision formulas (good to a few minutes for
 * Florida), and rise, set and overhead times are found by stepping through the day every 5 minutes.
 */

const rad = Math.PI / 180;
const e = rad * 23.4397; // tilt of the Earth's axis
const Day = 86400000;
const Step = 5 * 60 * 1000;

const toDays = (ms: number) => ms / Day - 0.5 + 2440588 - 2451545;

function sidereal(d: number, lw: number) {
  return rad * (280.16 + 360.9856235 * d) - lw;
}

function altitudeOf(ra: number, dec: number, ms: number, lat: number, lon: number) {
  const d = toDays(ms);
  const H = sidereal(d, rad * -lon) - ra;
  const phi = rad * lat;
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)) / rad;
}

function sunAltitude(ms: number, lat: number, lon: number) {
  const d = toDays(ms);
  const M = rad * (357.5291 + 0.98560028 * d);
  const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + rad * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L));
  return altitudeOf(ra, dec, ms, lat, lon);
}

function moonAltitude(ms: number, lat: number, lon: number) {
  const d = toDays(ms);
  const L = rad * (218.316 + 13.176396 * d);
  const M = rad * (134.963 + 13.064993 * d);
  const F = rad * (93.272 + 13.22935 * d);
  const l = L + rad * 6.289 * Math.sin(M);
  const b = rad * 5.128 * Math.sin(F);
  const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  return altitudeOf(ra, dec, ms, lat, lon);
}

type Crossings = { rise?: number; set?: number; high?: number; low?: number };

/** Steps through [start, start + 1 day) and finds where the altitude crosses h0, and its highest and lowest points. */
function scan(alt: (ms: number) => number, start: number, h0: number): Crossings {
  const out: Crossings = {};
  let prevT = start;
  let prev = alt(start);
  let hi = { t: start, a: prev };
  let lo = { t: start, a: prev };
  for (let t = start + Step; t <= start + Day; t += Step) {
    const a = alt(t);
    if (a > hi.a) hi = { t, a };
    if (a < lo.a) lo = { t, a };
    if ((prev - h0) * (a - h0) <= 0 && prev !== a) {
      const at = prevT + ((h0 - prev) / (a - prev)) * (t - prevT);
      if (a > prev) out.rise ??= at;
      else out.set ??= at;
    }
    prev = a;
    prevT = t;
  }
  // Only a real peak or dip counts, not the edge of the day.
  if (hi.t > start && hi.t < start + Day) out.high = hi.t;
  if (lo.t > start && lo.t < start + Day) out.low = lo.t;
  return out;
}

/** Sunrise and sunset for the local day that starts at `dayStart` (ms, local midnight). */
export function sunTimes(dayStart: number, lat: number, lon: number): { rise?: number; set?: number } {
  const c = scan((t) => sunAltitude(t, lat, lon), dayStart, -0.833);
  return { rise: c.rise, set: c.set };
}

/** Moonrise, moonset, moon overhead (high) and underfoot (low) for the local day that starts at `dayStart`. */
export function moonTimes(dayStart: number, lat: number, lon: number): Crossings {
  return scan((t) => moonAltitude(t, lat, lon), dayStart, 0.133);
}

export type SolunarPeriod = { start: number; end: number; kind: 'Major' | 'Minor'; why: string };

/**
 * Solunar bite times: major periods are about two hours around moon overhead and underfoot, minor periods about an
 * hour around moonrise and moonset. Sunrise or sunset inside a period makes it a better bet.
 */
export function solunar(dayStart: number, lat: number, lon: number): SolunarPeriod[] {
  const m = moonTimes(dayStart, lat, lon);
  const H = 3600000;
  const out: SolunarPeriod[] = [];
  if (m.high != null) out.push({ start: m.high - H, end: m.high + H, kind: 'Major', why: 'Moon overhead' });
  if (m.low != null) out.push({ start: m.low - H, end: m.low + H, kind: 'Major', why: 'Moon underfoot' });
  if (m.rise != null) out.push({ start: m.rise - H / 2, end: m.rise + H / 2, kind: 'Minor', why: 'Moonrise' });
  if (m.set != null) out.push({ start: m.set - H / 2, end: m.set + H / 2, kind: 'Minor', why: 'Moonset' });
  return out.sort((a, b) => a.start - b.start);
}

/**
 * Florida's offset from UTC in seconds on a date: Eastern or Central (the Panhandle west of the Apalachicola),
 * with US daylight saving time (second Sunday of March to the first Sunday of November). Used for days past
 * the forecast, where there is no forecast offset to borrow.
 */
export function floridaOffset(ms: number, lon: number): number {
  const base = lon < -85.3 ? -6 : -5;
  const y = new Date(ms).getUTCFullYear();
  const sunday = (month: number, nth: number) => {
    const first = new Date(Date.UTC(y, month, 1)).getUTCDay();
    return 1 + ((7 - first) % 7) + 7 * (nth - 1);
  };
  // 2am local standard time = 2 - base hours UTC; 2am local daylight time on the way back.
  const start = Date.UTC(y, 2, sunday(2, 2), 2 - base);
  const end = Date.UTC(y, 10, sunday(10, 1), 1 - base);
  return (ms >= start && ms < end ? base + 1 : base) * 3600;
}

/** Local midnight (as a UTC ms time) of the day that holds `ms`, for a fixed offset in seconds. */
export function localMidnight(ms: number, offset: number) {
  return Math.floor((ms + offset * 1000) / Day) * Day - offset * 1000;
}
