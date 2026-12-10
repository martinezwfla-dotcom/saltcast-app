import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MerchBanner } from '@/components/merch-banner';
import { SaltSocial } from '@/components/social/salt-social';
import { Disclaimer } from '@/components/ui';
import { Colors } from '@/constants/theme';

const C = Colors.dark;

/**
 * Saltcast Social tab (was Dock Talk; the route keeps its name so sign-in links saltcast://dock-talk land here).
 * Just the community feed (user, 2026-12-08): people add photos to their posts, so Share Your Saltcast Pics is
 * website-only now; Saltcast Tips moved to Best windows and Around <spot> to Spots.
 * The top (header through Where) and the merch banner stay put; only the posts scroll (user, 2026-12-08).
 */
export default function DockTalkScreen() {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <SaltSocial footer={<MerchBanner />} listEnd={<Disclaimer />} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
});
