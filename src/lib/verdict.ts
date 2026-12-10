import type { Activity } from '@/data/activities';
import type { Spot } from '@/data/spots';
import type { HourForecast } from '@/lib/forecast';
import { surfJudge, type SurfJudgement } from '@/lib/surf';
import { tropicalAt } from '@/lib/tropical';

export type Verdict = 'go' | 'maybe' | 'nogo';

export type HourVerdict = {
  verdict: Verdict;
  /** 0 to 100, higher is better. Used to rank hours that share a verdict. */
  score: number;
  /** Short plain-language reasons, worst first. */
  reasons: string[];
  /** The 0-100 number shown next to the rating, kept inside the rating's band like the website:
   *  Favorable 70-100, Marginal 40-69, Unfavorable 0-39. */
  shown: number;
  /** Thunderstorms or pouring rain: the warning line shown under the rating. */
  warning?: string;
};

const Thunderstorm = (code: number | null) => code != null && code >= 95;

/** Smallest angle between two compass bearings, 0 to 180. */
function angleBetween(a: number, b: number) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/**
 * Wind direction is where wind comes FROM. Offshore wind comes from the land,
 * so it is opposite to the way the beach faces.
 */
export function windRelation(windDir: number, facing: number): 'offshore' | 'onshore' | 'cross' {
  const fromSea = angleBetween(windDir, facing);
  if (fromSea <= 60) return 'onshore';
  if (fromSea >= 120) return 'offshore';
  return 'cross';
}

/** 1 at or under `good`, 0 at `maybe`, below 0 past it. */
function under(value: number, good: number, maybe: number) {
  if (value <= good) return 1;
  return 1 - (value - good) / (maybe - good);
}

/** 1 at or over `good`, 0 at `maybe`, below 0 under it. */
function over(value: number, good: number, maybe: number) {
  if (value >= good) return 1;
  return 1 - (good - value) / (good - maybe);
}

const Rank: Record<Verdict, number> = { go: 2, maybe: 1, nogo: 0 };

/** 0 at or under `a`, `max` at or over `b`, straight line between. */
const ramp = (v: number | null | undefined, a: number, b: number, max: number) =>
  v == null ? 0 : v <= a ? 0 : v >= b ? max : ((v - a) / (b - a)) * max;

/** Activities rated on the user's seas + wind rule (Favorable under 1.5 ft and 15 kt). */
const CalmWater = new Set(['fishing', 'boating', 'diving', 'paddling']);

/**
 * Short, steep chop counts one step rougher than its height (same as the website and server alerts).
 * Seas 1.5 to 2.5 ft under 5 s apart: Unfavorable. Seas 1.2 to 1.5 ft under 4 s apart: Marginal.
 * Wave period is the combined seas' period; Inshore has none, so it is never chop there.
 */
export function chopStep(h: number | null, wp: number | null): 'maybe' | 'nogo' | null {
  if (h == null || wp == null) return null;
  if (h > 1.5 && h <= 2.5 && wp < 5) return 'nogo';
  if (h >= 1.2 && h <= 1.5 && wp < 4) return 'maybe';
  return null;
}

/**
 * Inside Favorable, how comfortable is it? Same as the website's score(): wind from 2 kt, seas from 0.2 ft,
 * short steep wind chop, gusts well above the wind and some rain chance each cost points. The biggest counts in
 * full and the rest at 60%, capped at 29, so the score drops to the 70s on a bumpy Favorable day but never
 * changes the rating. 100 is rare on purpose: near-glassy water only.
 */
function comfort(hour: HourForecast) {
  const w = hour.wind, h = hour.waveHeight, g = hour.gusts, wp = hour.wavePeriod;
  const pens: { v: number; reason: string }[] = [
    { v: w != null && w <= 14.5 ? ramp(w, 2, 14.5, 22) : 0, reason: `Wind ${Math.round(w ?? 0)} kt` },
    { v: g != null && g <= 20.5 ? ramp(g, 16.5, 20.5, 25) : 0, reason: `Gusts to ${Math.round(g ?? 0)} kt` },
    { v: h != null && h <= 1.5 ? ramp(h, 0.2, 1.5, 22) : 0, reason: `Seas ${(h ?? 0).toFixed(1)} ft` },
    {
      v: h != null && wp != null && wp < 8 ? ramp(-wp, -8, -3, 14) * ramp(h, 0.2, 1, 1) : 0,
      reason: `Short, choppy waves ${Math.round(wp ?? 0)} s apart`,
    },
    {
      v: !hour.sheltered && g != null && w != null && g <= 20.5 ? ramp(g - w, 3, 10, 8) : 0,
      reason: `Gusty, ${Math.round((g ?? 0) - (w ?? 0))} kt above the wind`,
    },
    { v: ramp(hour.precipChance, 50, 90, 20), reason: `${hour.precipChance}% chance of rain` },
  ].filter((p) => p.v > 0.5).sort((x, y) => y.v - x.v);
  const total = pens.reduce((s, p) => s + p.v, 0);
  const pen = pens.length ? Math.min(29, pens[0].v + (total - pens[0].v) * 0.6) : 0;
  return { score: Math.round(100 - pen), reasons: pens.filter((p) => p.v >= 6).map((p) => p.reason) };
}

/** The surf rules (src/lib/surf.ts) for one hour at a spot: rating, score, reasons and the wave-quality line. */
export function surfQuality(hour: HourForecast, spot: Spot): SurfJudgement | null {
  if (hour.waveHeight == null && hour.swellHeight == null) return null;
  return surfJudge({
    size: Math.max(hour.waveHeight ?? 0, hour.swellHeight ?? 0),
    per: hour.swellPeriod ?? hour.wavePeriod,
    sd: hour.swellDir,
    w: hour.wind,
    wd: hour.windDir,
    faces: spot.facing,
  });
}

export function rateHour(hour: HourForecast, activity: Activity, spot: Spot): HourVerdict {
  const r = activity.rules;
  const checks: { name: string; value: number; reason: string }[] = [];
  // Surfing has its own rules (user, 2026-12-09): surfable at all, then how good. See src/lib/surf.ts.
  const surf = activity.id === 'surfing' ? surfQuality(hour, spot) : null;
  if (surf) {
    for (const [step, reason] of surf.why) checks.push({ name: 'surf', value: step === 2 ? -0.5 : 0.4, reason });
  }

  if (surf) {
    // wind, size and period are all in the surf rules
  } else if (hour.wind != null) {
    checks.push({
      name: 'wind',
      value: under(hour.wind, r.wind.good, r.wind.maybe),
      reason: `Wind ${Math.round(hour.wind)} kt`,
    });
    if (r.minWind) {
      checks.push({
        name: 'light wind',
        value: over(hour.wind, r.minWind.good, r.minWind.maybe),
        reason: `Light wind, ${Math.round(hour.wind)} kt`,
      });
    }
  }
  if (hour.gusts != null && !surf) {
    checks.push({
      name: 'gusts',
      value: under(hour.gusts, r.wind.good + 6, r.wind.maybe + 6),
      reason: `Gusts to ${Math.round(hour.gusts)} kt`,
    });
    // Gusts far above the steady wind make for a bumpy, unpredictable day.
    // Not on Inshore: there the wind is the town's, and over land the model's gusts run far above the
    // steady wind even when the sound is calm.
    if (!hour.sheltered && hour.wind != null && hour.gusts > r.wind.good && hour.gusts - hour.wind >= 10) {
      checks.push({ name: 'gusty', value: 0.5, reason: `Gusty, ${Math.round(hour.gusts - hour.wind)} kt above the wind` });
    }
  }
  const chop = CalmWater.has(activity.id) || activity.id === 'sailing' ? chopStep(hour.waveHeight, hour.wavePeriod) : null;
  if (surf) {
    // seas are rated by the surf rules
  } else if (chop && hour.waveHeight != null && hour.wavePeriod != null) {
    checks.push({
      name: 'chop',
      value: chop === 'nogo' ? -0.5 : 0.5,
      reason: `Short, choppy ${hour.waveHeight.toFixed(1)} ft seas, ${+hour.wavePeriod.toFixed(1)} s apart`,
    });
  } else if (hour.waveHeight != null) {
    checks.push({
      name: 'waves',
      value: under(hour.waveHeight, r.waves.good, r.waves.maybe),
      reason: `Seas ${hour.waveHeight.toFixed(1)} ft`,
    });
  }
  if (r.minSwell && !surf) {
    const swell = hour.swellHeight ?? hour.waveHeight;
    if (swell != null) {
      checks.push({
        name: 'swell',
        value: over(swell, r.minSwell.good, r.minSwell.maybe),
        reason: `Small surf, ${swell.toFixed(1)} ft`,
      });
    }
  }
  if (r.prefersOffshore && !surf && hour.wind != null && hour.windDir != null) {
    const rel = windRelation(hour.windDir, spot.facing);
    if (rel === 'onshore' && hour.wind > 6) {
      checks.push({ name: 'onshore', value: under(hour.wind, 6, 14), reason: 'Onshore wind, choppy surf' });
    }
    if (rel === 'offshore') {
      checks.push({ name: 'offshore', value: 1, reason: 'Offshore wind' });
    }
  }

  let worst = Math.min(1, ...checks.map((c) => c.value));
  const reasons = [...checks].filter((c) => c.value < 1).sort((a, b) => a.value - b.value).map((c) => c.reason);

  // Never Favorable while it pours (same as the website): heavy rain or violent showers (codes 65, 82) are
  // Unfavorable, steady moderate rain (63, 81) Marginal at most, whatever the seas and wind.
  const code = hour.weatherCode;
  const pour = code === 65 || code === 82 ? 'Heavy rain' : code === 63 || code === 81 ? 'Steady rain' : null;
  let warning: string | undefined;
  if (Thunderstorm(code)) {
    worst = -1;
    reasons.unshift('Thunderstorms and lightning');
    warning = 'Thunderstorms and lightning in the area. Stay off the water until they pass.';
  } else if (pour) {
    const fine = worst >= 0.75;
    const water = activity.id === 'surfing' ? 'the surf is fine' : 'seas and wind are fine';
    worst = Math.min(worst, pour === 'Heavy rain' ? -0.5 : 0.4);
    reasons.unshift(fine ? `${pour}, though ${water}` : pour);
    warning = fine
      ? `${water[0].toUpperCase()}${water.slice(1)}, but ${pour.toLowerCase()} is in the area. Expect low visibility.`
      : `${pour} in the area too. Expect low visibility.`;
  } else if (hour.precipChance != null && hour.precipChance >= 60) {
    worst = Math.min(worst, 0.4);
    reasons.push(`${hour.precipChance}% chance of rain`);
  }

  // NWS tropical warnings at this spot force Unfavorable; watches cap the hour at Marginal (same as the website).
  const trop = tropicalAt(spot, hour.time);
  if (trop?.level === 'warn') {
    worst = -1;
    reasons.unshift(`${trop.event} in effect`);
  } else if (trop) {
    worst = Math.min(worst, 0.4);
    reasons.unshift(`${trop.event} in effect`);
  }

  const verdict: Verdict = worst >= 0.75 ? 'go' : worst >= 0 ? 'maybe' : 'nogo';
  const avg = checks.length ? checks.reduce((s, c) => s + Math.max(-1, c.value), 0) / checks.length : 0;
  let score = Math.round(Math.max(0, Math.min(100, (worst * 0.6 + avg * 0.4) * 100)));
  let why = reasons;
  if (surf) {
    score = verdict === surf.st.replace('meh', 'maybe') ? surf.sc : score;
    if (verdict === 'go') why = [surf.good];
  } else if (verdict === 'go' && CalmWater.has(activity.id)) {
    const c = comfort(hour);
    score = c.score;
    why = c.reasons;
  }

  const shown = surf && verdict === surf.st.replace('meh', 'maybe')
    ? surf.sc
    : verdict === 'go'
      ? Math.max(70, Math.min(100, score))
      : verdict === 'maybe'
        ? 40 + Math.round((Math.max(0, Math.min(0.75, worst)) / 0.75) * 29)
        : Math.max(5, Math.min(39, Math.round(39 * (1 + Math.max(-1, worst)))));
  return { verdict, score, shown, reasons: why.slice(0, 3), warning };
}

export function betterVerdict(a: Verdict, b: Verdict) {
  return Rank[a] >= Rank[b] ? a : b;
}

export function verdictRank(v: Verdict) {
  return Rank[v];
}

export const VerdictLabel: Record<Verdict, string> = { go: 'Favorable', maybe: 'Marginal', nogo: 'Unfavorable' };
