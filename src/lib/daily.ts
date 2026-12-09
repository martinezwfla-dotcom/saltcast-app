import type { Activity } from '@/data/activities';
import type { Spot } from '@/data/spots';
import { effectiveCloud, isWetHour, type Forecast, type HourForecast } from '@/lib/forecast';
import { rateHour, verdictRank, type HourVerdict, type Verdict } from '@/lib/verdict';

/** Days from this one on (today is day 1) are an outlook: wind and rain only, no rating. */
export const OutlookFromDay = 11;

export type DaySummary = {
  /** Start of the day's first forecast hour. */
  time: number;
  high: number | null;
  low: number | null;
  /** Storms if any daylight hour has them, otherwise the most common daylight weather. */
  weatherCode: number | null;
  precipChance: number | null;
  windMin: number | null;
  windMax: number | null;
  /** Average daylight wind direction, weighted by speed. */
  windDir: number | null;
  waveMax: number | null;
  gustMax: number | null;
  /** Daylight sky: 0 sunny to 4 cloudy, and 0 dry, 1 a few showers, 2 showers. */
  sky: DaySky | null;
  /** True when any daylight hour has thunderstorms. */
  storm: boolean;
  /** Reasons from the hour that set the day's rating, worst first. Used to explain the rating. */
  reasons: string[];
  /**
   * Days 11 to 14 (and later days with no wave forecast): wind, rain and temperature only, no rating,
   * because the rating needs seas and the long-range models are rough that far out.
   */
  outlook?: boolean;
  /** The best daylight hour for the activity. */
  best?: { hour: HourForecast; rating: HourVerdict };
  /**
   * The rating of the worst daylight hour, so it matches the max wind and seas shown for the day.
   * A calm morning doesn't make a windy afternoon a Go; the better window is shown separately.
   */
  verdict?: Verdict;
  /** The day's 0-100 score: the lowest score among the hours with the day's rating (Saltcast Local shows it). */
  score?: number;
  /** The longest daylight stretch at the best hour's verdict, when it beats the day's rating. */
  window?: { start: number; end: number; verdict: Verdict };
  /**
   * Today only: how the rating changes over the rest of the daylight, e.g. Favorable now,
   * Marginal by 12p, Unfavorable by 3p. Set only when it changes. Same rule as the website.
   */
  trend?: TrendStep[];
};

export type TrendStep = { verdict: Verdict; time: number; now?: boolean };

/** A change has to last 2 hours (or run to sunset) to count, so one odd hour doesn't flip it. */
function trendOf(rated: { hour: HourForecast; rating: HourVerdict }[], startsNow: boolean): TrendStep[] | undefined {
  if (rated.length < 2) return undefined;
  const steps: TrendStep[] = [{ verdict: rated[0].rating.verdict, time: rated[0].hour.time, now: startsNow }];
  for (let i = 1; i < rated.length; i++) {
    const v = rated[i].rating.verdict;
    if (v !== steps[steps.length - 1].verdict && (i === rated.length - 1 || rated[i + 1].rating.verdict === v)) {
      steps.push({ verdict: v, time: rated[i].hour.time });
    }
  }
  return steps.length > 1 ? steps.slice(0, 4) : undefined;
}

const max = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? Math.max(...v) : null;
};
const min = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? Math.min(...v) : null;
};

function averageDirection(hours: HourForecast[]) {
  let x = 0;
  let y = 0;
  for (const h of hours) {
    if (h.windDir == null || h.wind == null) continue;
    const r = (h.windDir * Math.PI) / 180;
    x += Math.sin(r) * h.wind;
    y += Math.cos(r) * h.wind;
  }
  if (x === 0 && y === 0) return null;
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

function dayWeather(hours: HourForecast[]) {
  const codes = hours.map((h) => h.weatherCode).filter((c): c is number => c != null);
  if (!codes.length) return null;
  if (codes.some((c) => c >= 95)) return Math.max(...codes);
  const counts = new Map<number, number>();
  for (const c of codes) counts.set(c, (counts.get(c) ?? 0) + 1);
  // Most common code; ties go to the wetter or cloudier one.
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
}

export type DaySky = { level: number | null; rain: 0 | 1 | 2 };

/** Average daylight cloud cover (weather codes when it is missing) and how many hours have showers. */
function daySky(hours: HourForecast[]): DaySky | null {
  if (!hours.length) return null;
  const v = hours.map(effectiveCloud).filter((x): x is number => x != null);
  const mean = v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  const wet = hours.filter(isWetHour).length;
  const level = mean == null ? null : mean < 15 ? 0 : mean < 35 ? 1 : mean < 65 ? 2 : mean < 85 ? 3 : 4;
  return { level, rain: wet >= Math.max(3, hours.length * 0.4) ? 2 : wet > 0 ? 1 : 0 };
}

/** Reasons from the lowest-scoring hour with the day's verdict. */
function worstReasons(rated: { rating: HourVerdict }[], verdict: Verdict) {
  const same = rated.filter((r) => r.rating.verdict === verdict).sort((a, b) => a.rating.score - b.rating.score);
  return same[0]?.rating.reasons ?? [];
}

/** Groups the forecast into the spot's local days, starting with today. */
export function summarizeDays(forecast: Forecast, activity: Activity, spot: Spot, now: number, days = 10): DaySummary[] {
  return rateDays(forecast, activity, spot, now, days).map((d, i) => {
    const noSeas = i >= 7 && d.waveMax == null;
    if (i + 1 < OutlookFromDay && !noSeas) return d;
    return { ...d, outlook: true, verdict: undefined, score: undefined, window: undefined, best: undefined, trend: undefined, reasons: [] };
  });
}

function rateDays(forecast: Forecast, activity: Activity, spot: Spot, now: number, days: number): DaySummary[] {
  const dayOf = (t: number) => Math.floor((t + forecast.utcOffset * 1000) / 86400000);
  const today = dayOf(now);
  const groups = new Map<number, HourForecast[]>();
  for (const h of forecast.hours) {
    const d = dayOf(h.time);
    if (d < today) continue;
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d)!.push(h);
  }

  return [...groups.entries()]
    .sort((a, b) => a[0] - b[0])
    .slice(0, days)
    .map(([d, hours]) => {
      // Today only counts the hours still ahead.
      const relevant = d === today ? hours.filter((h) => h.time + 3600 * 1000 > now) : hours;
      const daylight = relevant.filter((h) => h.isDay);
      const pick = daylight.length ? daylight : relevant;

      const rated = daylight.map((hour) => ({ hour, rating: rateHour(hour, activity, spot) }));
      let best: DaySummary['best'];
      for (const { hour, rating } of rated) {
        if (
          !best ||
          verdictRank(rating.verdict) > verdictRank(best.rating.verdict) ||
          (rating.verdict === best.rating.verdict && rating.score > best.rating.score)
        ) {
          best = { hour, rating };
        }
      }

      // The day is rated by its worst daylight hour, to match the day's max wind and seas shown in the row.
      // The best window, if better, is shown next to it.
      const worst = rated.reduce<(typeof rated)[number] | undefined>(
        (w, r) => (!w || verdictRank(r.rating.verdict) < verdictRank(w.rating.verdict) ? r : w),
        undefined,
      );
      const verdict = worst?.rating.verdict;

      let window: DaySummary['window'];
      if (best && verdict && verdictRank(best.rating.verdict) > verdictRank(verdict)) {
        let run: HourForecast[] = [];
        let longest: HourForecast[] = [];
        for (const { hour, rating } of rated) {
          const adjacent = run.length && hour.time - run[run.length - 1].time <= 3600 * 1000;
          if (rating.verdict === best.rating.verdict) run = adjacent ? [...run, hour] : [hour];
          else run = [];
          if (run.length > longest.length) longest = run;
        }
        window = {
          start: longest[0].time,
          end: longest[longest.length - 1].time + 3600 * 1000,
          verdict: best.rating.verdict,
        };
      }

      return {
        time: hours[0].time,
        high: max(hours.map((h) => h.airTemp)),
        low: min(hours.map((h) => h.airTemp)),
        weatherCode: dayWeather(pick),
        precipChance: max(relevant.map((h) => h.precipChance)),
        windMin: min(pick.map((h) => h.wind)),
        windMax: max(pick.map((h) => h.wind)),
        windDir: averageDirection(pick),
        waveMax: max(pick.map((h) => h.waveHeight)),
        gustMax: max(pick.map((h) => h.gusts)),
        sky: daySky(pick),
        storm: pick.some((h) => h.weatherCode != null && h.weatherCode >= 95),
        reasons: worst ? worstReasons(rated, worst.rating.verdict) : [],
        best,
        verdict,
        score: worst ? Math.min(...rated.filter((r) => r.rating.verdict === worst.rating.verdict).map((r) => r.rating.shown)) : undefined,
        window,
        trend: d === today ? trendOf(rated, relevant.length > 0 && relevant[0].isDay) : undefined,
      };
    });
}
