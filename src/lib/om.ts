/**
 * The shared forecast (2026-12-07). Open-Meteo questions go to saltcastflorida.com/api/om first: the server asks
 * Open-Meteo once and hands every user who asks the same question the same cached answer (Open-Meteo's own answer,
 * unchanged, so ratings come out exactly the same). Open-Meteo use then no longer grows with the number of users,
 * and a paid Open-Meteo key can live on the server instead of in the app.
 * If our server can't answer, the app asks Open-Meteo directly, the way it always did.
 */
const Routes: [string, string][] = [
  ['https://api.open-meteo.com/v1/forecast?', 'https://saltcastflorida.com/api/om/forecast?'],
  ['https://marine-api.open-meteo.com/v1/marine?', 'https://saltcastflorida.com/api/om/marine?'],
];
/** How long to wait for our server before asking Open-Meteo directly. */
const SharedTimeout = 10_000;

async function timed(url: string, ms: number): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** fetch for an Open-Meteo forecast or marine URL: through the shared forecast first, then directly. */
export async function omFetch(url: string): Promise<Response> {
  const route = Routes.find(([direct]) => url.startsWith(direct));
  if (route) {
    try {
      const r = await timed(route[1] + url.slice(route[0].length), SharedTimeout);
      // Open-Meteo refusing the question itself (400, marked x-om) is passed on as is, like a direct answer would be.
      if (r.ok || (r.status === 400 && r.headers.get('x-om'))) return r;
    } catch {
      // Our server is down or slow: ask Open-Meteo directly.
    }
  }
  return fetch(url);
}
