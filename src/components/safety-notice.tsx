import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Colors, Spacing } from '@/constants/theme';

const C = Colors.dark;

const Points = [
  'Check the National Weather Service marine forecast and local conditions before you go.',
  'Follow all official warnings and alerts, including small craft advisories, rip current statements, and storm and lightning warnings.',
  "Watch the sky and use your own judgment. When in doubt, don't go out.",
];

const Intro =
  'Saltcast ratings are general guidance based on forecast models and current conditions. They are not an official forecast, and conditions on the water can change quickly.';

const SeenKey = 'safety-notice:seen';
const Every = 30 * 24 * 3600 * 1000;

/** A short fingerprint of the wording, so a change to the notice shows it again. */
function wordingKey() {
  const t = [Intro, ...Points].join('|');
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  return String(h);
}

/**
 * Safety reminder, like the website: on first open, again every 30 days, and whenever its wording changes.
 * With very large iPhone text sizes the words scroll inside the card, which stays inside the safe area,
 * and the "I understand" button stays pinned at the bottom of the card so it can always be reached.
 */
export function SafetyNotice() {
  const [open, setOpen] = useState(false);
  // Measured here, outside the Modal: inside it the safe area reads as zero on iPhone (same as Day detail).
  const insets = useSafeAreaInsets();
  useEffect(() => {
    AsyncStorage.getItem(SeenKey)
      .then((raw) => {
        const seen = raw ? (JSON.parse(raw) as { v?: string; t?: number }) : undefined;
        if (!seen || seen.v !== wordingKey() || !seen.t || Date.now() - seen.t > Every) setOpen(true);
      })
      .catch(() => setOpen(true));
  }, []);
  const close = () => {
    setOpen(false);
    AsyncStorage.setItem(SeenKey, JSON.stringify({ v: wordingKey(), t: Date.now() })).catch(() => {});
  };

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close} supportedOrientations={['portrait', 'landscape']}>
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, Spacing.three) + Spacing.two,
            paddingBottom: Math.max(insets.bottom, Spacing.three) + Spacing.two,
            paddingLeft: insets.left + Spacing.three,
            paddingRight: insets.right + Spacing.three,
          },
        ]}>
        <View style={styles.card} accessibilityViewIsModal>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator>
            <ThemedText type="small" style={styles.tag} maxFontSizeMultiplier={1.3}>
              SAFETY FIRST
            </ThemedText>
            <ThemedText style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
              Florida weather changes fast
            </ThemedText>
            <ThemedText>{Intro}</ThemedText>
            {Points.map((p) => (
              <View key={p} style={styles.point}>
                <ThemedText themeColor="accent">•</ThemedText>
                <ThemedText style={styles.pointText}>{p}</ThemedText>
              </View>
            ))}
            <Pressable
              onPress={() => WebBrowser.openBrowserAsync('https://www.weather.gov/marine/')}
              accessibilityRole="link"
              hitSlop={8}>
              <ThemedText type="smallBold" themeColor="accent">
                Open the NWS marine forecast
              </ThemedText>
            </Pressable>
          </ScrollView>
          <View style={styles.footer}>
            <Pressable onPress={close} style={styles.button} accessibilityRole="button">
              <ThemedText type="smallBold" style={{ color: C.background }} maxFontSizeMultiplier={1.4}>
                I understand
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: C.backgroundElement,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    maxWidth: 480,
    width: '100%',
    maxHeight: '100%',
    flexShrink: 1,
    alignSelf: 'center',
    overflow: 'hidden',
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { padding: Spacing.four, paddingBottom: Spacing.three, gap: Spacing.two },
  tag: { color: C.maybe, fontWeight: 700, letterSpacing: 1.2 },
  title: { fontSize: 24, lineHeight: 28, fontWeight: 800 },
  point: { flexDirection: 'row', gap: Spacing.two },
  pointText: { flex: 1, minWidth: 0 },
  footer: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
  },
  button: {
    backgroundColor: C.accent,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
});
