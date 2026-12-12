import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import Purchases, { type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';

/**
 * Saltcast Pro: the paid subscription, sold through Apple with RevenueCat.
 *
 * Turning sales on is two steps, once Apple's Paid Apps agreement is signed:
 *  1. Paste the RevenueCat iOS public key (it starts with "appl_") below.
 *  2. Set PreviewUntilLaunch to false if Pro features should lock for people who haven't subscribed
 *     the moment sales open (they do anyway once a key is set; see proActive()).
 *
 * Until a key is set nothing is sold, no store code runs, and PreviewUntilLaunch decides whether the
 * Pro features are on for everyone (a free preview) or locked with a "coming soon" note.
 */
export const RevenueCatIosKey = '';

/**
 * THE ONE SWITCH for a free-only App Store release (user, 2026-12-12).
 * false = Saltcast Local is hidden everywhere: no locks, teasers, "Score" pill, upgrade buttons, plan row or
 * paywall, no paid-plan wording, and the store code never starts. Everyone gets the free features only.
 * true = Saltcast Local shows again (set this back at the subscription launch, with the RevenueCat key below).
 */
export const ShowLocal = false;

/**
 * The Saltcast Social tab. Posting, replying and liking come with Saltcast Local, so it follows ShowLocal for now:
 * a free-only release has no Social tab (no one could make an account). Set true on its own to show it read-only.
 */
export const ShowSocial = ShowLocal;

/** The paid plan's name, shown everywhere in the app (code names like "pro" stay internal). */
export const PlanName = 'Saltcast Local';
/** The plan's tagline, under the name on the plan page. */
export const PlanTagline = 'Saltcast Florida. Plan like a local.';
/** Short tag on locked features. */
export const PlanBadge = 'LOCAL';

/** Planned prices (plan doc, 2026-12-04), shown until the App Store's own prices load. */
export const PlanPrices = { month: 4.99, year: 29.99 };

/** Before sales open: true = everyone gets the Pro features as a free preview; false = they're locked. */
export const PreviewUntilLaunch = true;

/** The RevenueCat entitlement that unlocks Pro (set up in the RevenueCat dashboard with this id). */
export const ProEntitlement = 'pro';

/** Subscriptions can be bought: a store key is set and this is an iPhone. */
export const SalesOpen = ShowLocal && Platform.OS === 'ios' && RevenueCatIosKey.length > 0;

/** Last known subscription state, so the background alert check knows it without the network. */
export const ProStorageKey = 'saltcast.pro.v1';

/** Free vs Saltcast Local limits (user-approved 2026-12-07). Safety alerts are never limited. */
export type PlanLimits = {
  /** Days in the daily forecast. Days 11 to 14 are an "outlook" with no rating. */
  forecastDays: number;
  /** Hours ahead that Best windows looks. */
  bestHours: number;
  /** Favorites that get rating alerts (Favorable, improving, worsening). Every favorite still gets warnings. */
  ratingAlertSpots: number;
  /** Hours on the Today hour strip and charts (free 48, Saltcast Local 7 days, user 2026-12-09). */
  hourlyHours: number;
  /** Days whose hour-by-hour details open (today counts as the first). */
  hourlyDays: number;
  /**
   * The full week of Bite times plus the "Fish on!" alert. Free still sees Bite times for the same 48 hours as
   * Best windows (user, 2026-12-09); days come from bestHours.
   */
  biteTimes: boolean;
  /** Improving and worsening condition alerts. Rain coming, lightning and warnings are always free. */
  changeAlerts: boolean;
  /** The 0-100 score on the rating card. The Favorable / Marginal / Unfavorable rating is always free. */
  score: boolean;
  /** Saltcast Social: create an account and post. Everyone can read. */
  socialAccount: boolean;
  /** New Saltcast Social posts a week (members). */
  socialPostsPerWeek: number;
};
/** Final split, user-approved 2026-12-08 (free vs Saltcast Local lists). */
export const FreeLimits: PlanLimits = {
  forecastDays: 5,
  bestHours: 48,
  ratingAlertSpots: 1,
  hourlyHours: 48,
  hourlyDays: 2,
  biteTimes: false,
  score: false,
  changeAlerts: false,
  socialAccount: false,
  socialPostsPerWeek: 0,
};
export const LocalLimits: PlanLimits = {
  forecastDays: 14,
  bestHours: 7 * 24,
  ratingAlertSpots: Infinity,
  hourlyHours: 7 * 24,
  hourlyDays: 14,
  biteTimes: true,
  score: true,
  changeAlerts: true,
  socialAccount: true,
  socialPostsPerWeek: Infinity,
};

export function limitsFor(isPro: boolean): PlanLimits {
  if (isPro) return LocalLimits;
  // Free-only release: every one of the 5 days opens (user, 2026-12-12: "only tomorrow expands"), since there is no
  // Saltcast Local to point to. Back to the 48-hour rule when ShowLocal is true.
  return ShowLocal ? FreeLimits : FreeOnlyLimits;
}

/** The free plan while Saltcast Local is hidden: same as FreeLimits, but all forecast days open hour by hour. */
export const FreeOnlyLimits: PlanLimits = { ...FreeLimits, hourlyDays: FreeLimits.forecastDays };

/**
 * Preview builds only (no store key yet): "Test as a free user" turns the preview off on this phone,
 * so the free limits can be tried on TestFlight. Ignored once sales open.
 */
export const TestFreeKey = 'saltcast.pro.testfree.v1';

/** What Pro adds. Shown on the paywall; the first ones are built, the rest are marked "coming". */
export const ProPerks: { title: string; text: string; icon: string; ready: boolean }[] = [
  {
    title: '0-100 scores, now and ahead',
    text: 'How good it really is, from 0 to 100, for right now, every forecast day and every hour, on top of the free Favorable, Marginal or Unfavorable rating. 100 means near perfect for your activity: glassy water for fishing, boating, diving and paddling, clean waves for surfing, a steady breeze for sailing.',
    icon: 'gauge.with.dots.needle.67percent',
    ready: true,
  },
  {
    title: '14-day forecast, 7 days hour by hour',
    text: 'Daily ratings for 14 days instead of 5 (days 11 to 14 are an outlook for wind and rain), and hour by hour with wind, seas and tide charts for the next 7 days instead of 48 hours.',
    icon: 'calendar',
    ready: true,
  },
  {
    title: 'Best windows for the whole week',
    text: 'The best windows for the next 7 days instead of 48 hours.',
    icon: 'clock.fill',
    ready: true,
  },
  {
    title: 'Bite times for the whole week',
    text: 'When fish feed on the moving tide for the whole week instead of today and tomorrow, with a "Fish on!" alert when the best bite starts.',
    icon: 'fish.fill',
    ready: true,
  },
  {
    title: 'Improving and worsening alerts',
    text: 'Know when conditions turn better or worse at every favorite, with spoken sounds like "Lines in!" and "Surf\'s up!". Rain, lightning and warnings stay free.',
    icon: 'bell.fill',
    ready: true,
  },
  {
    title: 'Favorable alerts for every spot',
    text: 'Free covers 1 favorite plus where you are. Saltcast Local covers all your favorites.',
    icon: 'star.fill',
    ready: true,
  },
  {
    title: 'Join Saltcast Social',
    text: 'Make an account to post, reply and like. Anyone can read for free.',
    icon: 'bubble.left.and.bubble.right.fill',
    ready: true,
  },
  {
    title: 'Best window planner',
    text: 'Every morning around 6 AM, the best window this week at your favorite spots, like "Best this week: Sat 7-11 AM, Favorable at Clearwater". Tap it to see the whole week.',
    icon: 'calendar.badge.clock',
    ready: true,
  },
  {
    title: 'Your own wind and wave alerts',
    text: 'Set your own wind, seas, tide and time of day for each favorite spot, and get an alert when they line up, day or night.',
    icon: 'bell.badge.fill',
    ready: true,
  },
  {
    title: 'Local Verified readings',
    text: 'Every hour we compare the forecast with real wind stations and wave buoys near your spot, and correct it where it has been running high or low. You see live measured wind and seas next to the forecast, and a green Local Verified check on the rating when your spot has been checked. Not every spot has a nearby station or buoy yet.',
    icon: 'checkmark.seal.fill',
    ready: false,
  },
  {
    title: 'No ads',
    text: 'When ads arrive in the free app, Saltcast Local stays ad-free.',
    icon: 'nosign',
    ready: true,
  },
];

/** True when this person has Pro right now (subscribed, in a free trial, or the pre-launch preview). */
export function proActive(entitled: boolean, testFree = false): boolean {
  if (!ShowLocal) return false;
  return SalesOpen ? entitled : PreviewUntilLaunch && !testFree;
}

export async function loadTestFree(): Promise<boolean> {
  if (SalesOpen || !ShowLocal) return false;
  return (await AsyncStorage.getItem(TestFreeKey).catch(() => null)) === '1';
}

export async function saveTestFree(on: boolean) {
  await AsyncStorage.setItem(TestFreeKey, on ? '1' : '0').catch(() => {});
}

let configured = false;

/** Starts the store connection once. Does nothing until a key is set. */
export function startPurchases() {
  if (!SalesOpen || configured) return;
  Purchases.configure({ apiKey: RevenueCatIosKey });
  configured = true;
}

export function hasPro(info: CustomerInfo | null | undefined): boolean {
  return !!info?.entitlements.active[ProEntitlement];
}

export async function saveEntitled(entitled: boolean) {
  await AsyncStorage.setItem(ProStorageKey, JSON.stringify({ entitled, at: Date.now() })).catch(() => {});
}

/** The saved state, for the background alert check. */
export async function loadProActive(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(ProStorageKey);
    const entitled = raw ? (JSON.parse(raw) as { entitled?: boolean }).entitled === true : false;
    return proActive(entitled, await loadTestFree());
  } catch {
    return proActive(false);
  }
}

export async function fetchEntitled(): Promise<boolean | null> {
  if (!SalesOpen) return null;
  startPurchases();
  try {
    const on = hasPro(await Purchases.getCustomerInfo());
    await saveEntitled(on);
    return on;
  } catch {
    return null;
  }
}

/** The monthly and yearly plans from the current RevenueCat offering, yearly first. */
export async function fetchPlans(): Promise<PurchasesPackage[]> {
  if (!SalesOpen) return [];
  startPurchases();
  const offerings = await Purchases.getOfferings();
  const pkgs = offerings.current?.availablePackages ?? [];
  const order = (p: PurchasesPackage) => (p.packageType === 'ANNUAL' ? 0 : p.packageType === 'MONTHLY' ? 1 : 2);
  return [...pkgs].sort((a, b) => order(a) - order(b));
}

export type BuyResult = { ok: true; entitled: boolean } | { ok: false; cancelled: boolean; message?: string };

export async function buy(pkg: PurchasesPackage): Promise<BuyResult> {
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    const entitled = hasPro(customerInfo);
    await saveEntitled(entitled);
    return { ok: true, entitled };
  } catch (e) {
    const err = e as { userCancelled?: boolean; message?: string };
    return { ok: false, cancelled: !!err.userCancelled, message: err.message };
  }
}

export async function restore(): Promise<BuyResult> {
  if (!SalesOpen) return { ok: false, cancelled: false, message: `${PlanName} isn't on sale yet.` };
  startPurchases();
  try {
    const entitled = hasPro(await Purchases.restorePurchases());
    await saveEntitled(entitled);
    return { ok: true, entitled };
  } catch (e) {
    return { ok: false, cancelled: false, message: (e as { message?: string }).message };
  }
}

export function onEntitlementChange(cb: (entitled: boolean) => void): () => void {
  if (!SalesOpen) return () => {};
  startPurchases();
  const listener = (info: CustomerInfo) => {
    const on = hasPro(info);
    saveEntitled(on);
    cb(on);
  };
  Purchases.addCustomerInfoUpdateListener(listener);
  return () => {
    Purchases.removeCustomerInfoUpdateListener(listener);
  };
}

/** A short price line for a plan, like "$29.99 a year". */
export function planLabel(p: PurchasesPackage): string {
  const per = p.packageType === 'ANNUAL' ? 'a year' : p.packageType === 'MONTHLY' ? 'a month' : '';
  return `${p.product.priceString}${per ? ' ' + per : ''}`;
}

/** "7-day free trial" when the plan has one. */
export function trialLabel(p: PurchasesPackage): string | null {
  const intro = p.product.introPrice;
  if (!intro || intro.price > 0) return null;
  const unit = intro.periodUnit.toLowerCase();
  return `${intro.periodNumberOfUnits}-${unit} free trial`;
}
