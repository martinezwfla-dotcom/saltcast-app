import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Linking } from 'react-native';

import { currentEmail, handleAuthUrl, loadProfile, loadSession, onSession, signOut, type Profile } from '@/lib/social';

type SocialContextValue = {
  /** Session checked (signed in or not). */
  ready: boolean;
  userId: string | null;
  email: string | null;
  /** The signed-in person's Saltcast Social profile; null until they make one. */
  profile: Profile | null;
  setProfile: (p: Profile | null) => void;
  reloadProfile: () => Promise<Profile | null>;
  /** Result of the last sign-in link that opened the app. */
  linkResult: null | 'ok' | { error: string };
  clearLinkResult: () => void;
  signOut: () => Promise<void>;
};

const SocialContext = createContext<SocialContextValue | null>(null);

/** Saltcast Social account state for the whole app, and the sign-in link handler (saltcast://dock-talk#access_token=...). */
export function SocialProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [linkResult, setLinkResult] = useState<SocialContextValue['linkResult']>(null);

  const reloadProfile = useCallback(async () => {
    try {
      const p = await loadProfile();
      setProfile(p);
      return p;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const off = onSession((s) => {
      setUserId(s?.user.id ?? null);
      if (!s) setProfile(null);
    });
    const onUrl = async (url: string | null | undefined) => {
      const r = await handleAuthUrl(url);
      if (r && alive) {
        setLinkResult(r);
        if (r === 'ok') reloadProfile();
      }
    };
    (async () => {
      const s = await loadSession();
      if (!alive) return;
      setUserId(s?.user.id ?? null);
      setReady(true);
      if (s) reloadProfile();
      onUrl(await Linking.getInitialURL().catch(() => null));
    })();
    const sub = Linking.addEventListener('url', (e) => onUrl(e.url));
    return () => {
      alive = false;
      off();
      sub.remove();
    };
  }, [reloadProfile]);

  const value = useMemo<SocialContextValue>(
    () => ({
      ready,
      userId,
      email: userId ? currentEmail() : null,
      profile,
      setProfile,
      reloadProfile,
      linkResult,
      clearLinkResult: () => setLinkResult(null),
      signOut: async () => {
        await signOut();
        setProfile(null);
      },
    }),
    [ready, userId, profile, reloadProfile, linkResult],
  );

  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
}

export function useSocial(): SocialContextValue {
  const v = useContext(SocialContext);
  if (!v) throw new Error('useSocial must be used inside SocialProvider');
  return v;
}
