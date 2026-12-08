import { useState } from 'react';
import { RefreshControl } from 'react-native';

import { MerchBanner } from '@/components/merch-banner';
import { SaltSocial } from '@/components/social/salt-social';
import { Disclaimer, Screen, WebsiteButton } from '@/components/ui';
import { Colors } from '@/constants/theme';

const C = Colors.dark;

/**
 * Salt Social tab (was Dock Talk; the route keeps its name so sign-in links saltcast://dock-talk land here).
 * Just the community feed (user, 2026-12-08): people add photos to their posts, so Share Your Saltcast Pics is
 * website-only now; Saltcast Tips moved to Best Times and Around <spot> to Spots.
 */
export default function DockTalkScreen() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={C.accent}
          onRefresh={() => {
            setRefreshing(true);
            setRefreshKey((k) => k + 1);
            setTimeout(() => setRefreshing(false), 800);
          }}
        />
      }>
      <SaltSocial refreshKey={refreshKey} />
      <WebsiteButton />
      <MerchBanner />
      <Disclaimer />
    </Screen>
  );
}
