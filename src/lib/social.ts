import AsyncStorage from '@react-native-async-storage/async-storage';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ExpoLinking from 'expo-linking';
import type { SFSymbol } from 'expo-symbols';

import type { ActivityId } from '@/data/activities';

/**
 * Saltcast Social: the Saltcast community board, shared with saltcastflorida.com/social/.
 *
 * Accounts and posts live in the same Supabase project as the website, so one account works in both.
 * Tables and safety rules: saltcast-site .server/supabase/community.sql (row level security, bad-word filter,
 * 3 reports hide a post, 10 posts an hour, delete_my_account).
 *
 * This talks to Supabase's REST endpoints directly (JSON only, so plain fetch is fine; no supabase-js needed).
 * Never use fetch for file uploads in this app: Expo's fetch can't send file parts. Use XMLHttpRequest for those.
 *
 * Sign in: email link. The email's link opens saltcast://dock-talk#access_token=..., which this file reads.
 * Supabase must allow that address: Authentication > URL Configuration > Redirect URLs: saltcast://**
 * If the email ever shows a 6-digit code instead (custom email template), the code box signs in too.
 */
export const SB_URL = 'https://ouuylshkawqqireesifg.supabase.co';
/** Public key (safe in the app; the database rules protect the data). Same as the website's community.js. */
export const SB_KEY = 'sb_publishable_RFwblEDHWQCEc8RIV8Levg_ONsvcPB_';

/** Board ids, same as the website. The app's "paddling" activity is the board "paddle". */
export type BoardId = 'fishing' | 'boating' | 'sailing' | 'surfing' | 'paddle' | 'diving' | 'general';
export const Boards: { id: BoardId; name: string; icon: SFSymbol }[] = [
  { id: 'fishing', name: 'Fishing', icon: 'fish' },
  { id: 'boating', name: 'Boating', icon: 'ferry' },
  { id: 'sailing', name: 'Sailing', icon: 'sailboat' },
  { id: 'surfing', name: 'Surfing', icon: 'figure.surfing' },
  { id: 'paddle', name: 'Kayak & SUP', icon: 'figure.water.fitness' },
  { id: 'diving', name: 'Dive & Snorkel', icon: 'water.waves' },
  { id: 'general', name: 'General', icon: 'bubble.left.and.bubble.right' },
];
export const AllBoards: BoardId[] = Boards.map((b) => b.id);
export const boardName = (id: string) => Boards.find((b) => b.id === id)?.name ?? id;
export const boardFor = (a: ActivityId): BoardId => (a === 'paddling' ? 'paddle' : a);

/** The website's spot ids (posts made there store these). Other towns are stored by name. */
const SiteSpots: [string, string][] = [
  ['cdk', 'Cedar Key'],
  ['clw', 'Clearwater Beach'],
  ['tpa', 'Tampa Bay / St. Pete'],
  ['srq', 'Sarasota / Siesta Key'],
  ['bgr', 'Boca Grande'],
  ['fmb', 'Fort Myers Beach'],
  ['npl', 'Naples'],
  ['kwt', 'Key West'],
  ['mth', 'Marathon'],
  ['isl', 'Islamorada'],
  ['mia', 'Miami / Biscayne'],
  ['jup', 'Jupiter Inlet'],
  ['seb', 'Sebastian Inlet'],
  ['mlb', 'Melbourne Beach'],
  ['coc', 'Cocoa Beach'],
  ['nsb', 'New Smyrna Beach'],
  ['sta', 'St. Augustine'],
  ['jax', 'Jacksonville Beach'],
  ['dst', 'Destin / Pensacola'],
  ['pcb', 'Panama City Beach'],
];
/** Name to show for a post's place (a site spot id or a town name). */
export function placeName(v: string | null | undefined): string {
  if (!v) return '';
  return SiteSpots.find((s) => s[0] === v)?.[1] ?? v;
}
/** What to store for a chosen town: the website's spot id when it is one of its spots, else the name. */
export function placeValue(name: string): string {
  const k = name.trim().toLowerCase();
  return SiteSpots.find((s) => s[1].toLowerCase() === k)?.[0] ?? name.trim();
}

/** Florida towns for the type-ahead (same list as the website), plus the website's spot names. */
let towns: string[] | null = null;
export async function loadTowns(): Promise<string[]> {
  if (towns) return towns;
  let list: string[] = [];
  try {
    const r = await fetch('https://saltcastflorida.com/fl-places.json');
    const j = (await r.json()) as [string, number, number][];
    if (Array.isArray(j)) list = j.map((x) => x[0]);
  } catch {}
  const seen = new Set<string>();
  const out: string[] = [];
  for (const n of [...list, ...SiteSpots.map((s) => s[1])]) {
    const k = String(n).toLowerCase();
    if (n && !seen.has(k)) {
      seen.add(k);
      out.push(n);
    }
  }
  out.sort((a, b) => a.localeCompare(b));
  if (list.length) towns = out;
  return out;
}
export function matchTowns(all: string[], q: string, max = 8): string[] {
  const k = q.trim().toLowerCase();
  if (!k) return [];
  const a: string[] = [];
  const b: string[] = [];
  for (const t of all) {
    const i = t.toLowerCase().indexOf(k);
    if (i === 0) a.push(t);
    else if (i > 0) b.push(t);
  }
  return [...a, ...b].slice(0, max);
}

/* ------------------------------------------------------------------ Types */

export type Profile = {
  id: string;
  display_name: string;
  home_spot: string | null;
  follows: BoardId[];
  avatar_url: string | null;
  is_admin: boolean;
  banned: boolean;
};

export type Post = {
  id: number;
  author: string;
  activity: BoardId;
  spot: string | null;
  title: string;
  body: string;
  hidden: boolean;
  created_at: string;
  display_name: string;
  avatar_url: string | null;
  reply_count: number;
  like_count: number;
  /** Storage paths (<author id>/<name>.jpg) in the post-photos bucket; up to 4. */
  photos: string[] | null;
  /** One short clip (<author id>/<name>.mp4 in post-videos, still at the same name .jpg). A video post has no photos. */
  video?: string | null;
};

export type Reply = {
  id: number;
  post_id: number;
  author: string;
  body: string;
  created_at: string;
  profiles: { display_name: string; avatar_url: string | null } | null;
};

export type Report = {
  id: number;
  reason: string;
  created_at: string;
  post_id: number | null;
  reply_id: number | null;
  posts: {
    id: number;
    title: string;
    body: string;
    hidden: boolean;
    author: string;
    photos: string[] | null;
    video?: string | null;
  } | null;
  replies: { id: number; body: string; hidden: boolean; author: string } | null;
};

type Session = { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email?: string } };

/* ------------------------------------------------------------------ Session */

const SessionKey = 'saltcast.social.session.v1';
let session: Session | null = null;
let loaded = false;
const listeners = new Set<(s: Session | null) => void>();

function emit() {
  for (const l of listeners) l(session);
}
export function onSession(cb: (s: Session | null) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export async function loadSession(): Promise<Session | null> {
  if (!loaded) {
    loaded = true;
    try {
      const raw = await AsyncStorage.getItem(SessionKey);
      if (raw) session = JSON.parse(raw) as Session;
    } catch {}
  }
  return session;
}

async function saveSession(s: Session | null) {
  session = s;
  if (s) await AsyncStorage.setItem(SessionKey, JSON.stringify(s)).catch(() => {});
  else await AsyncStorage.removeItem(SessionKey).catch(() => {});
  emit();
}

export const currentUserId = () => session?.user.id ?? null;
export const currentEmail = () => session?.user.email ?? null;

/** Turns Supabase/Postgres errors into plain words (same wording as the website). */
export function nice(m: string): string {
  if (/duplicate key.*profiles_name/i.test(m)) return 'That name is taken. Please pick another.';
  if (/(expired|invalid)/i.test(m) && /(otp|token|code|link)/i.test(m)) return "That code or link didn't work. Send a new one.";
  if (/rate limit|too many/i.test(m)) return 'Too many tries. Please wait a minute and try again.';
  if (/network request failed|failed to fetch|timed out|aborted/i.test(m))
    return "Couldn't reach Saltcast Social. Check your connection and try again.";
  if (/row-level security/i.test(m)) return "You can't do that.";
  return m.replace(/^.*?:\s*(Please)/, '$1');
}

async function call(url: string, init: RequestInit, timeoutMs = 20000): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function readError(r: Response): Promise<Error> {
  let m = `Something went wrong (${r.status}).`;
  try {
    const j = (await r.json()) as { message?: string; msg?: string; error_description?: string; error?: string };
    m = j.message || j.msg || j.error_description || j.error || m;
  } catch {}
  return new Error(nice(m));
}

function sessionFrom(
  j: { access_token: string; refresh_token: string; expires_in?: number; expires_at?: number; user?: Session['user'] },
  user?: Session['user'],
): Session {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expires_at: j.expires_at ?? now + (j.expires_in ?? 3600),
    user: { id: (j.user ?? user)!.id, email: (j.user ?? user)?.email },
  };
}

let refreshing: Promise<Session | null> | null = null;
async function refresh(): Promise<Session | null> {
  if (!session) return null;
  if (!refreshing) {
    const rt = session.refresh_token;
    refreshing = (async () => {
      try {
        const r = await call(`${SB_URL}/auth/v1/token?grant_type=refresh_token`, {
          method: 'POST',
          headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: rt }),
        });
        if (r.ok) {
          await saveSession(sessionFrom(await r.json()));
        } else if (r.status >= 400 && r.status < 500) {
          await saveSession(null); // refresh token used up or account deleted: signed out
        }
      } catch {
        // offline: keep the old session and try again next time
      }
      return session;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

/** A current access token, refreshed when it is about to run out. */
async function token(): Promise<string | null> {
  await loadSession();
  if (!session) return null;
  if (session.expires_at - 60 < Date.now() / 1000) await refresh();
  return session?.access_token ?? null;
}

/* ------------------------------------------------------------------ Sign in */

/** Where the email's link sends people: back into the app's Saltcast Social tab. */
export const RedirectUrl = ExpoLinking.createURL('dock-talk');

/** Emails a sign-in link (and makes the account the first time). */
export async function sendSignInEmail(email: string): Promise<void> {
  const r = await call(`${SB_URL}/auth/v1/otp?redirect_to=${encodeURIComponent(RedirectUrl)}`, {
    method: 'POST',
    headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, create_user: true }),
  });
  if (!r.ok) throw await readError(r);
}

/** Signs in with the 6-digit code from the email, when the email shows one. */
export async function verifyCode(email: string, code: string): Promise<void> {
  const r = await call(`${SB_URL}/auth/v1/verify`, {
    method: 'POST',
    headers: { apikey: SB_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'email', email, token: code }),
  });
  if (!r.ok) throw await readError(r);
  await saveSession(sessionFrom(await r.json()));
}

/**
 * Reads a sign-in link that opened the app (saltcast://dock-talk#access_token=...).
 * Returns null when the URL is not a sign-in link, an error message when the link failed, or 'ok'.
 */
export async function handleAuthUrl(url: string | null | undefined): Promise<null | 'ok' | { error: string }> {
  if (!url || !/(access_token|error_description)=/.test(url)) return null;
  const part = url.includes('#') ? url.slice(url.indexOf('#') + 1) : url.slice(url.indexOf('?') + 1);
  const p: Record<string, string> = {};
  for (const kv of part.split('&')) {
    const [k, v = ''] = kv.split('=');
    if (k) p[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
  }
  if (p.error_description || p.error) {
    return {
      error: /expired|invalid/i.test(p.error_description ?? '')
        ? 'That sign-in link has expired or was already used. Send a new one.'
        : nice(p.error_description || p.error),
    };
  }
  if (!p.access_token || !p.refresh_token) return null;
  try {
    const r = await call(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${p.access_token}` } });
    if (!r.ok) throw await readError(r);
    const user = (await r.json()) as Session['user'];
    await saveSession(
      sessionFrom(
        {
          access_token: p.access_token,
          refresh_token: p.refresh_token,
          expires_in: p.expires_in ? +p.expires_in : undefined,
          expires_at: p.expires_at ? +p.expires_at : undefined,
        },
        user,
      ),
    );
    return 'ok';
  } catch (e) {
    return { error: nice((e as Error).message) };
  }
}

export async function signOut() {
  const t = session?.access_token;
  await saveSession(null);
  if (t) call(`${SB_URL}/auth/v1/logout`, { method: 'POST', headers: { apikey: SB_KEY, Authorization: `Bearer ${t}` } }).catch(() => {});
}

/* ------------------------------------------------------------------ Database */

async function db<T>(
  path: string,
  opts: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown; prefer?: string } = {},
): Promise<T> {
  const t = await token();
  const headers: Record<string, string> = { apikey: SB_KEY, Authorization: `Bearer ${t ?? SB_KEY}`, Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.prefer) headers.Prefer = opts.prefer;
  let r = await call(`${SB_URL}/rest/v1/${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  if (r.status === 401 && t) {
    // Token ran out between checks: refresh once and retry.
    const s = await refresh();
    headers.Authorization = `Bearer ${s?.access_token ?? SB_KEY}`;
    r = await call(`${SB_URL}/rest/v1/${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  }
  if (!r.ok) throw await readError(r);
  const text = await r.text();
  return (text ? JSON.parse(text) : null) as T;
}

const enc = encodeURIComponent;

export async function loadProfile(): Promise<Profile | null> {
  const id = currentUserId();
  if (!id) return null;
  const rows = await db<Profile[]>(`profiles?select=*&id=eq.${id}`);
  return rows[0] ?? null;
}

/**
 * True when someone else already uses this name (any capitals), checked as you type. The database also refuses a
 * taken name on save (unique index on lower(display_name)), so this is just the early heads-up.
 */
export async function nameTaken(name: string): Promise<boolean> {
  const n = name.trim().replace(/\s+/g, ' ');
  if (n.length < 2 || /[*%,()"]/.test(n)) return false; // characters the quick check can't match; save still checks
  const pat = n.replace(/\\/g, '\\\\').replace(/_/g, '\\_');
  const me = currentUserId();
  const rows = await db<{ id: string }[]>(
    `profiles?select=id&display_name=ilike.${encodeURIComponent(pat)}${me ? `&id=neq.${me}` : ''}&limit=1`,
  );
  return rows.length > 0;
}

export async function saveProfile(
  p: { display_name: string; home_spot: string | null; follows: BoardId[] },
  first: boolean,
): Promise<Profile> {
  const id = currentUserId();
  if (!id) throw new Error('Please sign in first.');
  const row = { id, ...p, ...(first ? { accepted_rules_at: new Date().toISOString() } : {}) };
  const rows = await db<Profile[]>('profiles?on_conflict=id', {
    method: 'POST',
    body: row,
    prefer: 'return=representation,resolution=merge-duplicates',
  });
  return rows[0];
}

export const FeedPage = 20;

export async function loadFeed(boards: BoardId[], place: string, offset: number): Promise<Post[]> {
  let q = `feed?select=*&hidden=eq.false&order=created_at.desc&limit=${FeedPage}&offset=${offset}`;
  if (boards.length && boards.length < AllBoards.length) q += `&activity=in.(${boards.join(',')})`;
  if (place) q += `&spot=eq.${enc(placeValue(place))}`;
  return db<Post[]>(q);
}

export async function loadPost(id: number): Promise<{ post: Post | null; replies: Reply[]; liked: boolean }> {
  const me = currentUserId();
  const [posts, replies, likes] = await Promise.all([
    db<Post[]>(`feed?select=*&id=eq.${id}`),
    db<Reply[]>(`replies?select=*,profiles(display_name,avatar_url)&post_id=eq.${id}&hidden=eq.false&order=created_at`),
    me ? db<{ post_id: number }[]>(`likes?select=post_id&post_id=eq.${id}&user_id=eq.${me}`) : Promise.resolve([]),
  ]);
  return { post: posts[0] ?? null, replies, liked: likes.length > 0 };
}

export async function createPost(p: {
  activity: BoardId;
  place: string;
  title: string;
  body: string;
  photos?: string[];
  video?: string | null;
}): Promise<number> {
  const me = currentUserId();
  if (!me) throw new Error('Please sign in first.');
  const rows = await db<{ id: number }[]>('posts?select=id', {
    method: 'POST',
    body: {
      author: me,
      activity: p.activity,
      spot: p.place ? placeValue(p.place) : null,
      title: p.title.trim(),
      body: p.body.trim(),
      ...(p.photos?.length ? { photos: p.photos } : {}),
      ...(p.video ? { video: p.video } : {}),
    },
    prefer: 'return=representation',
  });
  return rows[0].id;
}

/* ------------------------------------------------------------------ Photos */

/** Most photos on one post (the database allows 4). */
export const MaxPhotos = 4;
const Bucket = 'post-photos';

/** Public link for a stored photo. */
export const photoUrl = (path: string) => `${SB_URL}/storage/v1/object/public/${Bucket}/${path}`;

/** Shrinks a picked photo to at most 1280 px on the long side, JPEG ~70% (about 150-400 KB). */
export async function shrinkPhoto(uri: string): Promise<{ uri: string; width: number; height: number }> {
  const img = await ImageManipulator.manipulate(uri, { maxWidth: 1280, maxHeight: 1280 }).renderAsync();
  const out = await img.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  return { uri: out.uri, width: out.width, height: out.height };
}

function randomName(): string {
  const c = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 16; i++) s += c[Math.floor(Math.random() * c.length)];
  return `${Date.now().toString(36)}${s}`;
}

/** Photos wait here (private) until saltcastflorida.com/api/photo-check scans them and moves clean ones to post-photos. */
const Inbox = 'photo-inbox';

/**
 * Uploads one (already shrunk) photo to the signed-in person's private inbox folder, has the server check it
 * (Google Vision SafeSearch: nudity, sexual content, gore) and returns its public Storage path. Blocked photos throw
 * with the message to show. Posts can only use photos that passed the check.
 * Uses XMLHttpRequest for the upload, not fetch: Expo's fetch can't send React Native { uri, name, type } file parts.
 */
export async function uploadPhoto(localUri: string): Promise<string> {
  const me = currentUserId();
  const t = await token();
  if (!me || !t) throw new Error('Please sign in first.');
  const path = `${me}/${randomName()}.jpg`;
  const form = new FormData();
  form.append('cacheControl', '31536000');
  form.append('', { uri: localUri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob);
  const status = await new Promise<{ code: number; text: string }>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${SB_URL}/storage/v1/object/${Inbox}/${path}`);
    xhr.setRequestHeader('apikey', SB_KEY);
    xhr.setRequestHeader('Authorization', `Bearer ${t}`);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.timeout = 90000;
    xhr.onload = () => resolve({ code: xhr.status, text: xhr.responseText });
    xhr.onerror = () => resolve({ code: 0, text: '' });
    xhr.ontimeout = () => resolve({ code: 0, text: 'timed out' });
    xhr.send(form);
  });
  if (status.code >= 200 && status.code < 300) return checkPhoto(path, t);
  let m = status.code ? `Photo upload failed (${status.code}).` : "Couldn't upload the photo. Check your connection and try again.";
  try {
    const j = JSON.parse(status.text) as { message?: string; error?: string };
    if (j.message || j.error) m = nice(j.message || j.error || m);
  } catch {}
  throw new Error(m);
}

/** Asks the website to scan an uploaded inbox photo. Returns the public path, or throws with the message to show. */
async function checkPhoto(path: string, t: string): Promise<string> {
  let r: Response;
  try {
    r = await call(
      'https://saltcastflorida.com/api/photo-check',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
        body: JSON.stringify({ path }),
      },
      45000,
    );
  } catch {
    throw new Error("Couldn't check the photo. Check your connection and try again.");
  }
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; path?: string; error?: string };
  if (!r.ok || !j.ok) throw new Error(j.error || "Couldn't check the photo. Please try again.");
  return j.path || path;
}

/** Deletes stored photos (yours, or any for an admin). Never throws. */
export async function deletePhotos(paths: string[]) {
  if (!paths.length) return;
  try {
    const t = await token();
    await call(`${SB_URL}/storage/v1/object/${Bucket}`, {
      method: 'DELETE',
      headers: { apikey: SB_KEY, Authorization: `Bearer ${t ?? SB_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: paths }),
    });
  } catch {}
}

/** Every photo file in this person's folder (for account deletion). */
async function myPhotoPaths(): Promise<string[]> {
  const me = currentUserId();
  const t = await token();
  if (!me || !t) return [];
  try {
    const r = await call(`${SB_URL}/storage/v1/object/list/${Bucket}`, {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix: me, limit: 1000, offset: 0 }),
    });
    if (!r.ok) return [];
    const j = (await r.json()) as { name: string; id: string | null }[];
    return j.filter((f) => f.id).map((f) => `${me}/${f.name}`);
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ Videos (2026-12-09) */

/**
 * One short clip per post. The picker trims to 30 s and exports 720p H.264 on the phone; the server then pulls 4 still
 * frames, runs the same Google check as photos, cuts to 30 s, re-encodes to 720p, strips location data and saves
 * <name>.mp4 + a still <name>.jpg in the public post-videos bucket. Posts can only use videos that passed.
 */
export const MaxVideoSeconds = 30;
export const MaxVideoBytes = 50 * 1024 * 1024;
const VideoBucket = 'post-videos';
const VideoInbox = 'video-inbox';
const CheckUrl = 'https://saltcastflorida.com/api/video-check';

export const videoUrl = (path: string) => `${SB_URL}/storage/v1/object/public/${VideoBucket}/${path}`;
export const posterUrl = (path: string) => videoUrl(path.replace(/\.mp4$/, '.jpg'));

/**
 * Uploads a picked clip to the person's private video inbox, waits for the server check and returns the finished
 * path in post-videos. Throws with the message to show. onStep gets short progress lines ("Uploading video… 40%").
 * XMLHttpRequest, not fetch: Expo's fetch can't send React Native { uri, name, type } file parts.
 */
export async function uploadVideo(localUri: string, mime: string | null | undefined, onStep: (s: string) => void): Promise<string> {
  const me = currentUserId();
  const t = await token();
  if (!me || !t) throw new Error('Please sign in first.');
  const ext = /quicktime/i.test(mime ?? '') || /\.mov$/i.test(localUri) ? 'mov' : 'mp4';
  const type = ext === 'mov' ? 'video/quicktime' : 'video/mp4';
  const path = `${me}/${randomName()}.${ext}`;
  const form = new FormData();
  form.append('cacheControl', '3600');
  form.append('', { uri: localUri, name: `video.${ext}`, type } as unknown as Blob);
  onStep('Uploading video…');
  const status = await new Promise<{ code: number; text: string }>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${SB_URL}/storage/v1/object/${VideoInbox}/${path}`);
    xhr.setRequestHeader('apikey', SB_KEY);
    xhr.setRequestHeader('Authorization', `Bearer ${t}`);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.timeout = 300000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total) onStep(`Uploading video… ${Math.round((e.loaded / e.total) * 100)}%`);
    };
    xhr.onload = () => resolve({ code: xhr.status, text: xhr.responseText });
    xhr.onerror = () => resolve({ code: 0, text: '' });
    xhr.ontimeout = () => resolve({ code: 0, text: 'timed out' });
    xhr.send(form);
  });
  if (status.code < 200 || status.code >= 300) {
    let m = status.code ? `Video upload failed (${status.code}).` : "Couldn't upload the video. Check your connection and try again.";
    try {
      const j = JSON.parse(status.text) as { message?: string; error?: string };
      if (/maximum allowed size|too large/i.test(j.message || j.error || '')) m = 'That video is too big (50 MB at most).';
      else if (j.message || j.error) m = nice(j.message || j.error || m);
    } catch {}
    throw new Error(m);
  }

  onStep('Checking your video… (about a minute)');
  let out: string;
  try {
    const r = await call(
      CheckUrl,
      { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ path }) },
      30000,
    );
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; path?: string; error?: string };
    if (!r.ok || !j.ok || !j.path) throw new Error(j.error || "Couldn't check the video. Please try again.");
    out = j.path;
  } catch (e) {
    throw new Error(
      (e as Error).name === 'AbortError' ? "Couldn't check the video. Check your connection and try again." : (e as Error).message,
    );
  }

  const start = Date.now();
  while (Date.now() - start < 360000) {
    await new Promise((r) => setTimeout(r, 4000));
    try {
      const r = await call(`${CheckUrl}?path=${enc(out)}`, { headers: { Authorization: `Bearer ${(await token()) ?? t}` } }, 15000);
      const j = (await r.json().catch(() => ({}))) as { status?: string; error?: string };
      if (j.status === 'ok') return out;
      if (j.status && j.status !== 'pending') throw new Error(j.error || "Couldn't check the video. Please try again.");
    } catch (e) {
      if ((e as Error).name !== 'AbortError' && !/Network request failed/i.test((e as Error).message)) throw e;
    }
  }
  throw new Error('The video check is taking too long. Please try again.');
}

/** Deletes a stored clip and its still (yours, or any for an admin). Never throws. */
export async function deleteVideo(path: string | null | undefined) {
  if (!path) return;
  try {
    const t = await token();
    await call(`${SB_URL}/storage/v1/object/${VideoBucket}`, {
      method: 'DELETE',
      headers: { apikey: SB_KEY, Authorization: `Bearer ${t ?? SB_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: [path, path.replace(/\.mp4$/, '.jpg')] }),
    });
  } catch {}
}

/** Every clip and still in this person's video folder (for account deletion). */
async function myVideoPaths(): Promise<string[]> {
  const me = currentUserId();
  const t = await token();
  if (!me || !t) return [];
  try {
    const r = await call(`${SB_URL}/storage/v1/object/list/${VideoBucket}`, {
      method: 'POST',
      headers: { apikey: SB_KEY, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix: me, limit: 1000, offset: 0 }),
    });
    if (!r.ok) return [];
    const j = (await r.json()) as { name: string; id: string | null }[];
    return j.filter((f) => f.id).map((f) => `${me}/${f.name}`);
  } catch {
    return [];
  }
}

export async function addReply(postId: number, body: string) {
  await db('replies', { method: 'POST', body: { post_id: postId, author: currentUserId(), body: body.trim() } });
}

export async function setLike(postId: number, on: boolean) {
  const me = currentUserId();
  if (on) await db('likes', { method: 'POST', body: { post_id: postId, user_id: me } });
  else await db(`likes?post_id=eq.${postId}&user_id=eq.${me}`, { method: 'DELETE' });
}

export async function deleteItem(kind: 'post' | 'reply', id: number, photos?: string[] | null, video?: string | null) {
  await db(`${kind === 'post' ? 'posts' : 'replies'}?id=eq.${id}`, { method: 'DELETE' });
  if (photos?.length) await deletePhotos(photos);
  if (video) await deleteVideo(video);
}

export async function report(kind: 'post' | 'reply', id: number, reason: string) {
  try {
    await db('reports', { method: 'POST', body: { reporter: currentUserId(), [kind === 'post' ? 'post_id' : 'reply_id']: id, reason } });
  } catch (e) {
    if (!/duplicate/i.test((e as Error).message)) throw e; // already reported by this person: fine
  }
}

export async function block(userId: string) {
  try {
    await db('blocks', { method: 'POST', body: { blocker: currentUserId(), blocked: userId } });
  } catch (e) {
    if (!/duplicate/i.test((e as Error).message)) throw e;
  }
}

export async function unblock(userId: string) {
  await db(`blocks?blocker=eq.${currentUserId()}&blocked=eq.${userId}`, { method: 'DELETE' });
}

export async function loadBlocked(): Promise<{ id: string; name: string }[]> {
  const rows = await db<{ blocked: string; profiles: { display_name: string } | null }[]>(
    `blocks?select=blocked,profiles!blocks_blocked_fkey(display_name)&blocker=eq.${currentUserId()}`,
  );
  return rows.map((r) => ({ id: r.blocked, name: r.profiles?.display_name ?? 'Someone' }));
}

/** Posts this person made in the last 7 days (for the free plan's weekly limit). */
export async function postsThisWeek(): Promise<number> {
  const me = currentUserId();
  if (!me) return 0;
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const rows = await db<{ id: number }[]>(`posts?select=id&author=eq.${me}&created_at=gte.${enc(since)}`);
  return rows.length;
}

/** Deletes the login, profile, posts and replies (Apple requires this in the app). */
export async function deleteAccount() {
  await deletePhotos(await myPhotoPaths());
  const vids = await myVideoPaths();
  if (vids.length) {
    try {
      const t = await token();
      await call(`${SB_URL}/storage/v1/object/${VideoBucket}`, {
        method: 'DELETE',
        headers: { apikey: SB_KEY, Authorization: `Bearer ${t ?? SB_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefixes: vids }),
      });
    } catch {}
  }
  await db('rpc/delete_my_account', { method: 'POST', body: {} });
  await saveSession(null);
}

/* Admin (the owner): open reports, keep or remove, ban. Rules in the database allow these only for admins. */
export async function loadReports(): Promise<Report[]> {
  return db<Report[]>(
    'reports?select=*,posts(id,title,body,hidden,author,photos,video),replies(id,body,hidden,author)&handled=eq.false&order=created_at.desc',
  );
}
export async function closeReport(id: number) {
  await db(`reports?id=eq.${id}`, { method: 'PATCH', body: { handled: true } });
}
export async function unhide(kind: 'post' | 'reply', id: number) {
  await db(`${kind === 'post' ? 'posts' : 'replies'}?id=eq.${id}`, { method: 'PATCH', body: { hidden: false } });
}
export async function ban(userId: string) {
  await db(`profiles?id=eq.${userId}`, { method: 'PATCH', body: { banned: true } });
}

/* ------------------------------------------------------------------ Display */

export function ago(t: string): string {
  const s = (Date.now() - new Date(t).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const RulesText = [
  'Be friendly. No insults, hate, threats or bullying.',
  'No adult content, spam or selling.',
  "Don't share anyone's private info.",
  'Conditions posts are opinions, not safety advice. Always check the official forecast.',
];
