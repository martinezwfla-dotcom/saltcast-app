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

/** The paid plan's name, shown everywhere in the app (code names like "pro" stay internal). */
export const PlanName = 'Saltcast Local';
/** The plan's tagline, under the name on the plan page. */
export const PlanTagline = 'Saltcast Florida. Plan like a local.';
/** Short tag on locked features. */
export const PlanBadge = 'LOCAL';

/** Before sales open: true = everyone gets the Pro features as a free preview; false = they're locked. */
export const PreviewUntilLaunch = true;

/** The RevenueCat entitlement that unlocks Pro (set up in the RevenueCat dashboard with this id). */
export const ProEntitlement = 'pro';

/** Subscriptions can be bought: a store key is set and this is an iPhone. */
export const SalesOpen = Platform.OS === 'ios' && RevenueCatIosKey.length > 0;

/** Last known subscription state, so the background alert check knows it without the network. */
export const ProStorageKey = 'saltcast.pro.v1';

/** What Pro adds. Shown on the paywall; the first ones are built, the rest are marked "coming". */
export const ProPerks: { title: string; text: string; icon: string; ready: boolean }[] = [
  {
    title: 'Spoken alert sounds',
    text: 'Alerts say "Lines in!", "Surf\'s up!" or "Fish on!" so you know what\'s up without looking.',
    icon: 'speaker.wave.3.fill',
    ready: true,
  },
  {
    title: 'Live measured wind',
    text: 'Real readings from NOAA stations next to the forecast, and alerts when the wind picks up for real.',
    icon: 'wind',
    ready: false,
  },
  {
    title: 'Your own alerts',
    text: 'Set your own wind, seas and tide limits for each spot.',
    icon: 'bell.badge.fill',
    ready: false,
  },
  {
    title: 'Best window planner',
    text: 'The best hours this week at your spots, sent as a morning summary.',
    icon: 'calendar.badge.clock',
    ready: false,
  },
];

/** True when this person has Pro right now (subscribed, in a free trial, or the pre-launch preview). */
export function proActive(entitled: boolean): boolean {
  return SalesOpen ? entitled : PreviewUntilLaunch;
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
    return proActive(entitled);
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
