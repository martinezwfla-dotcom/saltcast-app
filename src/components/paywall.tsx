import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Card, Icon } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { buy, fetchPlans, planLabel, PlanBadge, PlanName, PlanTagline, PreviewUntilLaunch, ProPerks, restore, trialLabel } from '@/lib/pro';
import { usePro } from '@/state/pro';

const C = Colors.dark;
const TermsUrl = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const PrivacyUrl = 'https://saltcastflorida.com/privacy';

/** Full-screen paid plan page: what Pro adds, the plans, Restore Purchases, and the terms Apple requires. */
export function Paywall() {
  const { paywallOpen, closePaywall, salesOpen, isPro, setEntitled, testFree, setTestFree } = usePro();
  // Measured outside the Modal: inside it the safe area reads as zero on iPhone (same as Day detail).
  const insets = useSafeAreaInsets();
  const [plans, setPlans] = useState<PurchasesPackage[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!paywallOpen || !salesOpen) return;
    fetchPlans()
      .then(setPlans)
      .catch(() => {
        setPlans([]);
        setNote("Couldn't reach the App Store. Check your connection and try again.");
      });
  }, [paywallOpen, salesOpen]);

  async function run(action: () => ReturnType<typeof restore>, restoring = false) {
    setBusy(true);
    setNote(null);
    const r = await action();
    setBusy(false);
    if (r.ok) {
      setEntitled(r.entitled);
      if (r.entitled) closePaywall();
      else setNote(restoring ? `No ${PlanName} subscription was found for this Apple ID.` : `The purchase went through but ${PlanName} isn't active yet. Try Restore Purchases.`);
    } else if (!r.cancelled) {
      setNote(r.message ? `That didn't work: ${r.message}` : "That didn't work. Please try again.");
    }
  }

  return (
    <Modal visible={paywallOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={closePaywall}>
      <View style={[styles.screen, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
        <View style={styles.top}>
          <Pressable onPress={closePaywall} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
            <Icon name="xmark" size={18} color={C.text} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + Spacing.five }]}>
          <View style={styles.hero}>
            <Icon name="star.circle.fill" size={44} color={C.maybe} />
            <ThemedText type="subtitle">{PlanName}</ThemedText>
            <ThemedText type="smallBold" style={{ color: C.maybe }}>
              {PlanTagline}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.center}>
              More time on the water. Always free: Favorable, Marginal and Unfavorable ratings, 5-day forecast, and the next 48 hours of hour-by-hour detail, best windows and bite times, plus radar and future radar, wind map, tropics, tides, reading Saltcast Social, and every weather and safety alert.
            </ThemedText>
          </View>

          <Card style={{ gap: Spacing.three }}>
            {ProPerks.map((p) => (
              <View key={p.title} style={styles.perk}>
                <Icon name={p.icon as never} size={22} />
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText type="smallBold">
                    {p.title}
                    {p.ready ? '' : '  · coming soon'}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {p.text}
                  </ThemedText>
                </View>
              </View>
            ))}
          </Card>

          {isPro && !salesOpen && PreviewUntilLaunch ? (
            <Card>
              <ThemedText type="smallBold">Free preview</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                These features are free for everyone until {PlanName} launches. Enjoy!
              </ThemedText>
            </Card>
          ) : null}

          {!salesOpen && PreviewUntilLaunch ? (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.three }}>
              <View style={{ flex: 1, gap: 2 }}>
                <ThemedText type="smallBold">Test as a free user</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Testing only, until sales open. Turn on to see the app the way free users will: 5-day forecast, hour by hour
                  to 48 hours, no 0-100 score, 48 hours of best windows and bite times, Favorable alerts for 1 favorite, read-only Saltcast Social.
                </ThemedText>
              </View>
              <Switch
                value={testFree}
                onValueChange={setTestFree}
                trackColor={{ true: C.accent, false: C.backgroundElement }}
                accessibilityLabel="Test as a free user"
              />
            </Card>
          ) : null}

          {!salesOpen && !isPro ? (
            <Card>
              <ThemedText type="smallBold">Coming soon</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {PlanName} will be available here shortly.
              </ThemedText>
            </Card>
          ) : null}

          {salesOpen && isPro ? (
            <Card>
              <ThemedText type="smallBold">You have {PlanName}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Thanks for supporting Saltcast! Manage or cancel it in iPhone Settings, Apple ID, Subscriptions.
              </ThemedText>
            </Card>
          ) : null}

          {salesOpen && !isPro ? (
            plans === null ? (
              <ActivityIndicator color={C.accent} />
            ) : (
              <View style={{ gap: Spacing.two }}>
                {plans.map((p, i) => {
                  const trial = trialLabel(p);
                  return (
                    <Pressable
                      key={p.identifier}
                      disabled={busy}
                      onPress={() => run(() => buy(p))}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.plan, i === 0 && styles.planBest, (pressed || busy) && { opacity: 0.7 }]}>
                      <ThemedText type="smallBold" style={{ color: i === 0 ? C.background : C.text }}>
                        {trial ? `Start ${trial}` : 'Subscribe'}
                      </ThemedText>
                      <ThemedText type="small" style={{ color: i === 0 ? C.background : C.textSecondary }}>
                        {trial ? `then ${planLabel(p)}` : planLabel(p)}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            )
          ) : null}

          {note ? (
            <ThemedText type="small" style={{ color: C.noGo }}>
              {note}
            </ThemedText>
          ) : null}

          {salesOpen ? (
            <>
              <Pressable disabled={busy} onPress={() => run(restore, true)} accessibilityRole="button" style={styles.link}>
                <ThemedText type="smallBold" themeColor="accent">
                  Restore Purchases
                </ThemedText>
              </Pressable>
              <ThemedText type="small" themeColor="textSecondary">
                Payment is charged to your Apple ID. The subscription renews automatically unless it is cancelled at least 24
                hours before the end of the current period. Manage or cancel it any time in your App Store account settings.
              </ThemedText>
            </>
          ) : null}

          <View style={styles.legal}>
            <Pressable onPress={() => WebBrowser.openBrowserAsync(TermsUrl)} accessibilityRole="link">
              <ThemedText type="small" themeColor="accent">
                Terms of Use
              </ThemedText>
            </Pressable>
            <Pressable onPress={() => WebBrowser.openBrowserAsync(PrivacyUrl)} accessibilityRole="link">
              <ThemedText type="small" themeColor="accent">
                Privacy policy
              </ThemedText>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

/** A tappable "more with Saltcast Local" line under a free-limited list; opens the plan page. */
export function UnlockRow({ text, onPress }: { text: string; onPress?: () => void }) {
  const { openPaywall, showLocal } = usePro();
  if (!showLocal) return null;
  return (
    <Pressable
      onPress={onPress ?? openPaywall}
      accessibilityRole="button"
      style={({ pressed }) => [styles.unlock, pressed && { opacity: 0.7 }]}>
      <Icon name="lock.fill" size={14} color={C.maybe} />
      <ThemedText type="smallBold" style={{ flex: 1 }}>
        {text}
      </ThemedText>
      <ProBadge />
    </Pressable>
  );
}

/** A small "Pro" tag for locked features. Tapping it opens the paywall. */
export function ProBadge() {
  const { openPaywall, showLocal } = usePro();
  if (!showLocal) return null;
  return (
    <Pressable onPress={openPaywall} accessibilityRole="button" accessibilityLabel={PlanName} style={styles.badge} hitSlop={6}>
      <Icon name="star.fill" size={10} color={C.background} />
      <ThemedText type="smallBold" style={{ color: C.background, fontSize: 11 }}>
        {PlanBadge}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.background },
  top: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: Spacing.three, paddingTop: Spacing.two },
  close: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.backgroundElement, alignItems: 'center', justifyContent: 'center' },
  body: { padding: Spacing.three, gap: Spacing.three, maxWidth: 640, width: '100%', alignSelf: 'center' },
  hero: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two },
  center: { textAlign: 'center' },
  perk: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  plan: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.backgroundElement,
    paddingVertical: 14,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    gap: 2,
  },
  planBest: { backgroundColor: C.accent, borderColor: C.accent },
  link: { alignSelf: 'center', paddingVertical: Spacing.two },
  legal: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.four },
  unlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.maybe,
    backgroundColor: C.backgroundElement,
    paddingVertical: 12,
    paddingHorizontal: Spacing.three,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: C.maybe,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
});
