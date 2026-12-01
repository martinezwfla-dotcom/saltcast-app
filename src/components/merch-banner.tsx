import { Image } from 'expo-image';
import { Linking, Pressable, StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';

/** The official Saltcast merch shop. Physical goods, so a plain link out is fine under App Store guideline 3.1.3(e). */
export const MerchShopUrl = 'https://www.etsy.com/shop/SaltcastFlorida';

export function openMerchShop() {
  // Opens in Safari (or the Etsy app if it's installed), not inside the app.
  Linking.openURL(MerchShopUrl).catch(() => {});
}

/** Same "Saltcast Florida Official Gear" banner as the bottom of saltcastflorida.com. */
export function MerchBanner() {
  return (
    <Pressable
      onPress={openMerchShop}
      accessibilityRole="link"
      accessibilityLabel="Shop Saltcast Florida official gear on Etsy"
      style={({ pressed }) => [styles.banner, pressed && { opacity: 0.85 }]}>
      <Image source={require('@/assets/images/merch-banner.png')} style={styles.image} contentFit="cover" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.dark.border,
  },
  image: { width: '100%', aspectRatio: 4 },
});
