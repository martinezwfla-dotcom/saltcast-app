import { FlCoast, FlPlaces } from '@/data/fl-places';

export type Region = 'Atlantic' | 'Keys' | 'Gulf' | 'Panhandle';

export const Regions: Region[] = ['Gulf', 'Keys', 'Atlantic', 'Panhandle'];

export type TideStation = { id: string; name: string; backup?: { id: string; name: string } };

export type Spot = {
  id: string;
  name: string;
  region: Region;
  /** A point just offshore, used for the marine forecast. */
  lat: number;
  lon: number;
  /** Optional point for the Inshore forecast (inside the bay or sound), when stepping back from the beach isn't right. */
  inshore?: { lat: number; lon: number };
  /** Compass bearing the beach faces, toward open water. Used to tell offshore from onshore wind. */
  facing: number;
  /** NOAA tide prediction station at or next to the spot. backup is a nearby NOAA reference station, used if the first one has no predictions. */
  tideStation: TideStation;
  /** True for a place the user found with search. */
  custom?: boolean;
  /** Inland places (more than 5 mi from any shore): the nearest coastal town their water readings come from. */
  via?: Via;
  /** Inland places: the place itself, for air temps and the map dot (lat/lon and inshore are the coastal town's). */
  town?: { lat: number; lon: number };
  /** NWS tropical warnings and watches in force here, attached by useTropical. */
  tropical?: { event: string; level: 'warn' | 'watch'; until: number }[];
};

// NOAA CO-OPS tide prediction stations. Each spot uses the station at (or right next to) its own
// beach or inlet, not just the nearest big harbor. Checked against NOAA station names and ids, Nov 2026.
const Ref = {
  fernandina: { id: '8720030', name: 'Fernandina Beach' },
  mayport: { id: '8720218', name: 'Mayport' },
  trident: { id: '8721604', name: 'Port Canaveral (Trident Pier)' },
  lakeWorth: { id: '8722670', name: 'Lake Worth Pier' },
  virginiaKey: { id: '8723214', name: 'Virginia Key' },
  vacaKey: { id: '8723970', name: 'Vaca Key' },
  keyWest: { id: '8724580', name: 'Key West' },
  naples: { id: '8725110', name: 'Naples' },
  fortMyers: { id: '8725520', name: 'Fort Myers' },
  stPete: { id: '8726520', name: 'St. Petersburg' },
  clearwater: { id: '8726724', name: 'Clearwater Beach' },
  cedarKey: { id: '8727520', name: 'Cedar Key' },
  apalachicola: { id: '8728690', name: 'Apalachicola' },
  panamaCity: { id: '8729108', name: 'Panama City' },
  pensacola: { id: '8729840', name: 'Pensacola' },
};

const Stations = {
  fernandina: Ref.fernandina,
  jaxBeach: { id: '8720291', name: 'Jacksonville Beach', backup: Ref.mayport },
  stAugustineBeach: { id: '8720587', name: 'St. Augustine Beach', backup: Ref.mayport },
  ponceInlet: { id: '8721147', name: 'Ponce de Leon Inlet', backup: Ref.trident },
  cocoaBeach: { id: '8721649', name: 'Cocoa Beach', backup: Ref.trident },
  canovaBeach: { id: '8721804', name: 'Canova Beach', backup: Ref.trident },
  sebastianInlet: { id: '8722004', name: 'Sebastian Inlet', backup: Ref.trident },
  jupiterInlet: { id: '8722495', name: 'Jupiter Inlet', backup: Ref.lakeWorth },
  lakeWorth: Ref.lakeWorth,
  miamiHarbor: { id: '8723170', name: 'Miami Harbor Entrance', backup: Ref.virginiaKey },
  tavernier: { id: '8723747', name: 'Tavernier Harbor', backup: Ref.virginiaKey },
  upperMatecumbe: { id: '8723814', name: 'Upper Matecumbe Key', backup: Ref.vacaKey },
  vacaKey: Ref.vacaKey,
  keyWest: Ref.keyWest,
  naples: Ref.naples,
  fortMyersBeach: { id: '8725366', name: 'Fort Myers Beach (Matanzas Pass)', backup: Ref.fortMyers },
  bocaGrande: { id: '8725577', name: 'Port Boca Grande', backup: Ref.fortMyers },
  siestaKey: { id: '8726034', name: 'Siesta Key (Big Sarasota Pass)', backup: Ref.stPete },
  johnsPass: { id: '8726533', name: "John's Pass", backup: Ref.stPete },
  clearwater: Ref.clearwater,
  cedarKey: Ref.cedarKey,
  stGeorge: { id: '8728486', name: 'St. George Island', backup: Ref.apalachicola },
  pcb: { id: '8729210', name: 'Panama City Beach', backup: Ref.panamaCity },
  destin: { id: '8729511', name: 'Destin (East Pass)', backup: Ref.pensacola },
  pensacolaBeach: { id: '8729807', name: 'Pensacola Beach', backup: Ref.pensacola },
} satisfies Record<string, TideStation>;

export const Spots: Spot[] = [
  // Atlantic
  { id: 'fernandina', name: 'Fernandina Beach', region: 'Atlantic', lat: 30.67, lon: -81.41, facing: 90, tideStation: Stations.fernandina },
  { id: 'jax-beach', name: 'Jacksonville Beach', region: 'Atlantic', lat: 30.29, lon: -81.37, facing: 90, tideStation: Stations.jaxBeach },
  { id: 'st-augustine', name: 'St. Augustine', region: 'Atlantic', lat: 29.86, lon: -81.18, facing: 90, tideStation: Stations.stAugustineBeach },
  { id: 'new-smyrna', name: 'New Smyrna Beach', region: 'Atlantic', lat: 29.03, lon: -80.88, facing: 75, tideStation: Stations.ponceInlet },
  { id: 'cocoa-beach', name: 'Cocoa Beach', region: 'Atlantic', lat: 28.32, lon: -80.58, facing: 90, tideStation: Stations.cocoaBeach },
  { id: 'melbourne-beach', name: 'Melbourne Beach', region: 'Atlantic', lat: 28.07, lon: -80.48, facing: 90, tideStation: Stations.canovaBeach },
  { id: 'sebastian', name: 'Sebastian Inlet', region: 'Atlantic', lat: 27.86, lon: -80.42, facing: 75, tideStation: Stations.sebastianInlet },
  { id: 'jupiter', name: 'Jupiter Inlet', region: 'Atlantic', lat: 26.94, lon: -79.98, facing: 90, tideStation: Stations.jupiterInlet },
  { id: 'palm-beach', name: 'Palm Beach', region: 'Atlantic', lat: 26.71, lon: -80.01, facing: 90, tideStation: Stations.lakeWorth },
  { id: 'miami', name: 'Miami Beach', region: 'Atlantic', lat: 25.79, lon: -80.11, facing: 90, tideStation: Stations.miamiHarbor },
  // Keys
  { id: 'key-largo', name: 'Key Largo', region: 'Keys', lat: 25.08, lon: -80.36, facing: 120, tideStation: Stations.tavernier },
  { id: 'islamorada', name: 'Islamorada', region: 'Keys', lat: 24.9, lon: -80.6, facing: 135, tideStation: Stations.upperMatecumbe },
  { id: 'marathon', name: 'Marathon', region: 'Keys', lat: 24.68, lon: -81.07, facing: 150, tideStation: Stations.vacaKey },
  { id: 'key-west', name: 'Key West', region: 'Keys', lat: 24.52, lon: -81.8, facing: 180, tideStation: Stations.keyWest },
  // Gulf
  { id: 'naples', name: 'Naples', region: 'Gulf', lat: 26.14, lon: -81.83, facing: 270, tideStation: Stations.naples },
  { id: 'fort-myers-beach', name: 'Fort Myers Beach', region: 'Gulf', lat: 26.43, lon: -81.96, facing: 240, tideStation: Stations.fortMyersBeach },
  { id: 'boca-grande', name: 'Boca Grande', region: 'Gulf', lat: 26.72, lon: -82.36, inshore: { lat: 26.82, lon: -82.25 }, facing: 255, tideStation: Stations.bocaGrande },
  { id: 'siesta-key', name: 'Siesta Key', region: 'Gulf', lat: 27.27, lon: -82.58, facing: 260, tideStation: Stations.siestaKey },
  { id: 'st-pete-beach', name: 'St. Pete Beach', region: 'Gulf', lat: 27.72, lon: -82.77, facing: 260, tideStation: Stations.johnsPass },
  { id: 'clearwater', name: 'Clearwater Beach', region: 'Gulf', lat: 27.98, lon: -82.85, facing: 270, tideStation: Stations.clearwater },
  { id: 'cedar-key', name: 'Cedar Key', region: 'Gulf', lat: 29.12, lon: -83.08, facing: 240, tideStation: Stations.cedarKey },
  // Panhandle
  { id: 'st-george', name: 'St. George Island', region: 'Panhandle', lat: 29.6, lon: -84.88, facing: 180, tideStation: Stations.stGeorge },
  { id: 'panama-city-beach', name: 'Panama City Beach', region: 'Panhandle', lat: 30.14, lon: -85.8, facing: 180, tideStation: Stations.pcb },
  { id: 'destin', name: 'Destin', region: 'Panhandle', lat: 30.36, lon: -86.5, facing: 180, tideStation: Stations.destin },
  { id: 'pensacola-beach', name: 'Pensacola Beach', region: 'Panhandle', lat: 30.31, lon: -87.15, facing: 180, tideStation: Stations.pensacolaBeach },
];

export const DefaultSpotId = 'cocoa-beach';

/**
 * Spots with no known surf break: surfing isn't rated there ("Not a surf spot"), they stay off the map's surf
 * pins and get no surf alerts. Same list as the website: the Keys (the reef stops the swell) and Cedar Key
 * (Big Bend, no surf). Boca Grande gets Gulf surf like Clearwater and Naples, so it is rated (beach faces 255).
 */
const NoSurfIds = new Set(['key-largo', 'islamorada', 'marathon', 'key-west', 'cedar-key']);

/** Same rule as the website's surfGuess(): where a searched place can be rated for surf. */
function surfGuess(lat: number, lon: number) {
  if (lat < 25.35) return false; // Florida Keys
  if (lat < 25.9 && lon < -80.9) return false; // Florida Bay, the Everglades, Ten Thousand Islands
  if (lat < 25.6 && lon > -80.9) return false; // south Biscayne Bay (Homestead, Cutler Bay)
  if (lat >= 28 && lon < -82.4 && lon >= -84.7) return false; // Big Bend, Dunedin to Carrabelle
  if (lat > 29.69 && lon > -85.1 && lon < -84.7) return false; // Apalachicola Bay, behind St. George Island
  if (lat >= 27.55 && lat <= 28.05 && lon > -82.72 && lon < -82.3) return false; // inside Tampa Bay
  // Charlotte Harbor, Fort Myers, Pine Island; but Gasparilla Island (Boca Grande) and Cayo Costa Gulf beaches get surf
  if (lat >= 26.5 && lat <= 27.05 && lon > -82.27 && lon < -81.6 && !(lat < 26.8 && lon <= -82.24)) return false;
  return true;
}

/** True when surfing can be rated at this spot. Searched places use the place itself (kept as the Inshore point). */
export function isSurfSpot(spot: Spot): boolean {
  if (!spot.custom) return !NoSurfIds.has(spot.id);
  const p = spot.inshore ?? spot;
  return surfGuess(p.lat, p.lon);
}

/** True when the activity is surfing and the spot isn't a surf spot. */
export const notSurfSpot = (activityId: string, spot: Spot) => activityId === 'surfing' && !isSurfSpot(spot);

/** The closest surf spot we rate, as the crow flies. From the Keys it points up to the Atlantic side (the drive is US-1). */
export function nearestSurfSpot(spot: Spot): { spot: Spot; miles: number } | undefined {
  const r = Math.PI / 180;
  const p = spot.inshore ?? spot;
  let best: Spot | undefined;
  let bd = Infinity;
  for (const s of Spots) {
    if (!isSurfSpot(s) || (spot.region === 'Keys' && s.region !== 'Atlantic')) continue;
    const x = Math.sin(((s.lat - p.lat) * r) / 2) ** 2 + Math.cos(p.lat * r) * Math.cos(s.lat * r) * Math.sin(((s.lon - p.lon) * r) / 2) ** 2;
    const d = 2 * 3959 * Math.asin(Math.sqrt(x));
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best ? { spot: best, miles: Math.max(5, Math.round(bd / 5) * 5) } : undefined;
}

/** Places the user found with search. Kept in sync by the settings provider. */
let customSpots: Spot[] = [];

export function setCustomSpots(spots: Spot[]) {
  customSpots = spots;
}

export function getSpot(id: string): Spot {
  return Spots.find((s) => s.id === id) ?? customSpots.find((s) => s.id === id) ?? Spots.find((s) => s.id === DefaultSpotId)!;
}

/** A place from the Open-Meteo geocoding search. */
export type Place = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  admin1?: string;
  admin2?: string;
};

/** Rough guess of which way the coast faces and which region a Florida place is in. */
function guessCoast(lat: number, lon: number): { facing: number; region: Region } {
  if (lat < 25.35) return { facing: 150, region: 'Keys' };
  if (lon < -84.2) return { facing: 180, region: 'Panhandle' };
  if (lat >= 28.9 && lon < -82.4) return { facing: 225, region: 'Gulf' };
  if (lon < -81.3) return { facing: 260, region: 'Gulf' };
  return { facing: 90, region: 'Atlantic' };
}

const Abbr: Record<string, string> = { st: 'saint', ste: 'sainte', ft: 'fort', mt: 'mount' };
/** Lower case, accents and apostrophes (straight or curly) dropped, St/Ft/Mt spelled out. Same as the website. */
export function normName(t: string): string {
  return String(t || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc`\u00b4']/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((w) => Abbr[w] ?? w)
    .join(' ');
}

const milesApart = (a: number, b: number, c: number, d: number) => {
  const t = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(t(c - a) / 2) ** 2 + Math.cos(t(a)) * Math.cos(t(c)) * Math.sin(t(d - b) / 2) ** 2;
  return 2 * 3959 * Math.asin(Math.sqrt(h));
};

/**
 * Florida places that match the search text, best matches first (2026-12-12, same as the website).
 * The outside finder (Open-Meteo) only matches whole names spelled its way, so "Land", "Land o'lakes", the
 * iPhone's curly apostrophe, "St Augustine" and "Port St. Lucie" found nothing. Our own list of ~800 Florida towns
 * is searched first; the outside finder, with the name cleaned up, fills in anything else.
 */
export async function searchPlaces(query: string): Promise<Place[]> {
  const nq = normName(query);
  const cq = nq.replace(/ /g, '');
  if (!cq) return [];
  const mine: (Place & { r: number })[] = [];
  for (const [n, la, lo] of FlPlaces) {
    const nn = normName(n);
    const cn = nn.replace(/ /g, '');
    let r = -1;
    if (cn === cq) r = 0;
    else if (cn.startsWith(cq)) r = 1;
    else if ((' ' + nn).includes(' ' + nq)) r = 2;
    else if (cq.length >= 4 && cn.includes(cq)) r = 3;
    if (r >= 0) mine.push({ r, id: Math.round(la * 1000) * 1e6 + Math.round(Math.abs(lo) * 1000), name: n, latitude: la, longitude: lo });
  }
  mine.sort((a, b) => a.r - b.r || a.name.length - b.name.length || a.name.localeCompare(b.name));
  const out: Place[] = mine.slice(0, 8).map(({ r: _r, ...p }) => p);
  if (out.length < 8) {
    const clean = query
      .replace(/[\u2018\u2019\u02bc`\u00b4]/g, "'")
      .replace(/\b(st|ste|ft|mt)\b\.?/gi, (m) => ({ st: 'Saint', ste: 'Sainte', ft: 'Fort', mt: 'Mount' } as Record<string, string>)[m.replace('.', '').toLowerCase()])
      .trim();
    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=20&language=en&format=json&countryCode=US`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('Search is not available right now');
      const data = (await res.json()) as { results?: Place[] };
      for (const p of (data.results ?? []).filter((x) => x.admin1 === 'Florida')) {
        if (out.length >= 8) break;
        if (out.some((o) => normName(o.name) === normName(p.name) && milesApart(o.latitude, o.longitude, p.latitude, p.longitude) < 3)) continue;
        out.push(p);
      }
    } catch (e) {
      if (!out.length) throw e;
    }
  }
  return out;
}

export type Via = { name: string; lat: number; lon: number; miles: number; dir: string };

/*
 * Inland places (2026-12-12, user, same as the website): a place more than 5 mi from any shore (Lutz, Land O' Lakes,
 * Orlando) has no seas of its own. Its forecast point used to land on dry ground, so Nearshore had no wave data.
 * Its water readings (seas, swell, water wind, tides, Inshore and Offshore points, surf rule) now come from the
 * NEAREST COASTAL TOWN, named on Today ("Water conditions from Port Richey, 18 mi northwest") with a button to open
 * it. Air temps stay the place's own. Coastal towns = FlPlaces marked 1 (beach/open-coast towns within 3 mi of the
 * shore, each checked to get seas from the marine forecast).
 */
const InlandMiles = 5;
let coastPts: [number, number][] | null = null;
function shoreMiles(lat: number, lon: number): number {
  if (!coastPts) {
    coastPts = [];
    for (let i = 0; i + 1 < FlCoast.length; i += 2) coastPts.push([(FlCoast[i] + 2400) / 100, -(FlCoast[i + 1] + 7900) / 100]);
  }
  let best = Infinity;
  for (const [a, b] of coastPts) best = Math.min(best, milesApart(lat, lon, a, b));
  return best;
}
const Dir8 = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
function dirTo(lat: number, lon: number, a: number, b: number) {
  const y = a - lat;
  const x = (b - lon) * Math.cos((lat * Math.PI) / 180);
  return Dir8[Math.round((((Math.atan2(x, y) * 180) / Math.PI + 360) % 360) / 45) % 8];
}
/** The nearest coastal town for a place more than 5 mi from the shore, or undefined for a coastal place. */
export function inlandRef(lat: number, lon: number): Via | undefined {
  if (lat < 24 || lat > 31.2 || lon < -87.8 || lon > -79.8) return undefined;
  if (shoreMiles(lat, lon) <= InlandMiles) return undefined;
  let best: (typeof FlPlaces)[number] | undefined;
  let bd = Infinity;
  for (const t of FlPlaces) {
    if (t[3] !== 1) continue;
    const d = milesApart(lat, lon, t[1], t[2]);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  return best ? { name: best[0], lat: best[1], lon: best[2], miles: Math.max(1, Math.round(bd)), dir: dirTo(lat, lon, best[1], best[2]) } : undefined;
}

/**
 * Turns a searched place into a spot, with its forecast point a few miles offshore and the nearest tide station.
 * An inland place takes all of that from its nearest coastal town (see inlandRef).
 */
export function makeCustomSpot(place: Place): Spot {
  const via = inlandRef(place.latitude, place.longitude);
  const wLat = via ? via.lat : place.latitude;
  const wLon = via ? via.lon : place.longitude;
  const { facing, region } = guessCoast(wLat, wLon);
  const rad = (facing * Math.PI) / 180;
  const off = 0.08;
  const lat = +(wLat + off * Math.cos(rad)).toFixed(3);
  const lon = +(wLon + (off * Math.sin(rad)) / Math.cos((wLat * Math.PI) / 180)).toFixed(3);
  let nearest = Spots[0];
  let best = Infinity;
  for (const s of Spots) {
    const d = (s.lat - lat) ** 2 + (s.lon - lon) ** 2;
    if (d < best) {
      best = d;
      nearest = s;
    }
  }
  return {
    id: `place-${place.id}`,
    name: place.name,
    region,
    lat,
    lon,
    inshore: { lat: wLat, lon: wLon },
    facing,
    tideStation: nearest.tideStation,
    custom: true,
    ...(via ? { via, town: { lat: place.latitude, lon: place.longitude } } : {}),
  };
}

/** A place saved before inland places got a coastal town (2026-12-12): rebuilt once, keeping its id. */
export function upgradeCustomSpot(spot: Spot): Spot {
  if (!spot.custom || spot.via || spot.town || !spot.inshore) return spot;
  const p = spot.inshore;
  if (!inlandRef(p.lat, p.lon)) return spot;
  return { ...makeCustomSpot({ id: 0, name: spot.name, latitude: p.lat, longitude: p.lon }), id: spot.id };
}
