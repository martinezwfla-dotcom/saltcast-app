import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { fetchEntitled, limitsFor, loadProActive, loadTestFree, onEntitlementChange, proActive, SalesOpen, saveTestFree, ShowLocal, type PlanLimits } from '@/lib/pro';

type ProContextValue = {
  /** Pro features are on for this person (subscribed, trial, or the pre-launch preview). */
  isPro: boolean;
  /** Saltcast Local shows in this build (false = free-only release: hide every lock, teaser and upgrade). */
  showLocal: boolean;
  /** Subscriptions can be bought in this build. */
  salesOpen: boolean;
  /** The paywall is showing. */
  paywallOpen: boolean;
  openPaywall: () => void;
  closePaywall: () => void;
  /** After a purchase or restore. */
  setEntitled: (on: boolean) => void;
  /** Forecast days, best-times hours and rating-alert spots for this person's plan. */
  limits: PlanLimits;
  /** Preview builds: this phone is testing the free version. */
  testFree: boolean;
  setTestFree: (on: boolean) => void;
};

const ProContext = createContext<ProContextValue | null>(null);

export function ProProvider({ children }: { children: ReactNode }) {
  const [entitled, setEntitled] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [testFree, setTestFreeState] = useState(false);

  useEffect(() => {
    loadTestFree().then(setTestFreeState);
    // Saved state first so Pro features don't flicker off while the store answers.
    loadProActive().then((on) => setEntitled((e) => e || (SalesOpen && on)));
    fetchEntitled().then((on) => {
      if (on !== null) setEntitled(on);
    });
    return onEntitlementChange(setEntitled);
  }, []);

  const value = useMemo<ProContextValue>(
    () => ({
      isPro: proActive(entitled, testFree),
      limits: limitsFor(proActive(entitled, testFree)),
      testFree,
      setTestFree: (on: boolean) => {
        setTestFreeState(on);
        saveTestFree(on);
      },
      showLocal: ShowLocal,
      salesOpen: SalesOpen,
      paywallOpen: ShowLocal && paywallOpen,
      openPaywall: () => {
        if (ShowLocal) setPaywallOpen(true);
      },
      closePaywall: () => setPaywallOpen(false),
      setEntitled,
    }),
    [entitled, paywallOpen, testFree],
  );

  return <ProContext.Provider value={value}>{children}</ProContext.Provider>;
}

export function usePro() {
  const ctx = useContext(ProContext);
  if (!ctx) throw new Error('usePro must be used inside ProProvider');
  return ctx;
}
