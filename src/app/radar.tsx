import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { AlertSettings } from '@/components/alert-settings';
import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, Colors, Spacing } from '@/constants/theme';
import { getSpot, Spots } from '@/data/spots';
import { fullScript, newsHtml, radarHtml, SiteBase, windHtml, type WindSpot } from '@/lib/radar-html';
import { useSettings } from '@/state/settings';

export default function RadarScreen() {
  const { spotId, favorites, customSpots, hidden, setSpot } = useSettings();
  const spot = getSpot(spotId);
  const [mode, setMode] = useState<Mode>('radar');
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // The map's expand button opens it full screen, over the header and the tab bar.
  const [full, setFull] = useState(false);
  // Measured here, outside the Modal: inside it the safe area reads as zero on iPhone, which put the map's header
  // (and its shrink button) under the clock and the notch.
  const insets = useSafeAreaInsets();
  // The Today screen's safety card opens this tab straight to the hurricane tracker.
  const { show, at } = useLocalSearchParams<{ show?: string; at?: string }>();
  const [opened, setOpened] = useState<string>();
  // The lightning banner opens it straight to the radar.
  if ((show === 'tropics' || show === 'radar' || show === 'news' || show === 'wind' || show === 'alerts') && at !== opened) {
    setOpened(at);
    if (mode !== show) {
      setMode(show);
      setLoading(show !== 'alerts');
      setFailed(false);
    }
  }
  const pick = (m: Mode) => {
    if (m === mode) return;
    setFull(false);
    setMode(m);
    setLoading(m !== 'alerts');
    setFailed(false);
  };

  // Wind map dots: our spots (minus ones removed from the list) plus searched/saved places.
  const windSpots: WindSpot[] = [...Spots.filter((s) => !hidden.includes(s.id)), ...customSpots.filter((c) => !Spots.some((s) => s.id === c.id))].map(
    (s) => ({ id: s.id, name: s.name, lat: s.lat, lon: s.lon, fav: favorites.includes(s.id), sel: s.id === spot.id }),
  );

  const web = (inFull: boolean) => (
    <WebView
      key={`${mode === 'tropics' || mode === 'news' ? mode : `${mode}:${spot.id}`}${inFull ? ':full' : ''}`}
      source={
        mode === 'radar'
          ? { html: radarHtml(spot, inFull), baseUrl: SiteBase }
          : mode === 'wind'
            ? { html: windHtml(spot, windSpots, inFull), baseUrl: SiteBase }
            : mode === 'news'
              ? { html: newsHtml(), baseUrl: SiteBase }
              : { uri: TropicsUrl }
      }
      injectedJavaScriptBeforeContentLoaded={mode === 'tropics' ? `${fullScript('map-card', inFull)}true;` : undefined}
      injectedJavaScript={mode === 'tropics' ? HideSiteChrome : undefined}
      onShouldStartLoadWithRequest={(req) => {
        if (!req.isTopFrame || req.url === 'about:blank') return true;
        // The page itself (and in-page # links) stays; links out (news stories, NWS, NHC, NOAA) open in the browser.
        if (mode === 'tropics' ? req.url.startsWith(TropicsUrl) : req.url === SiteBase || req.url.startsWith(SiteBase + '#')) return true;
        WebBrowser.openBrowserAsync(req.url);
        return false;
      }}
      onMessage={(e) => {
        // The map's expand/shrink button opens or closes the full screen view. A spot tapped on the wind map becomes the current spot, shown on Today.
        try {
          const m = JSON.parse(e.nativeEvent.data) as { goto?: string; full?: boolean };
          if (typeof m.full === 'boolean') setFull(m.full);
          if (m.goto) {
            setFull(false);
            setSpot(m.goto);
            router.navigate('/');
          }
        } catch {}
      }}
      onOpenWindow={(e) => {
        WebBrowser.openBrowserAsync(e.nativeEvent.targetUrl);
      }}
      style={styles.web}
      onLoadEnd={() => !inFull && setLoading(false)}
      onError={() => (inFull ? setFull(false) : setFailed(true))}
      allowsInlineMediaPlayback
      setSupportMultipleWindows={false}
    />
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
      <View style={styles.header}>
        <ThemedText style={styles.title}>{Modes[mode].title}</ThemedText>
        <ThemedText themeColor="textSecondary">{Modes[mode].sub(spot.name)}</ThemedText>
        <View style={styles.segment}>
          {(['radar', 'wind', 'news', 'tropics', 'alerts'] as const).map((m) => (
            <Pressable
              key={m}
              onPress={() => pick(m)}
              accessibilityRole="button"
              accessibilityState={{ selected: mode === m }}
              style={[styles.segItem, mode === m && styles.segOn]}>
              <ThemedText type="smallBold" style={{ color: mode === m ? Colors.dark.background : Colors.dark.text }}>
                {Modes[m].label}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      </View>
      {mode === 'alerts' ? (
        <ScrollView style={styles.map} contentContainerStyle={styles.alerts}>
          <AlertSettings />
        </ScrollView>
      ) : (
      <View style={styles.map}>
        {failed ? (
          <ThemedText themeColor="textSecondary" style={styles.message}>
            The map couldn&apos;t load. Check your connection and try again.
          </ThemedText>
        ) : (
          web(false)
        )}
        {loading && !failed ? <ActivityIndicator style={StyleSheet.absoluteFill} color={Colors.dark.accent} /> : null}
      </View>
      )}
      {/* Full screen map: the same page with the map already expanded. Its shrink button closes this. */}
      <Modal visible={full && mode !== 'news' && mode !== 'alerts'} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => setFull(false)}>
        <View style={[styles.full, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
          {full ? web(true) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

type Mode = 'radar' | 'wind' | 'news' | 'tropics' | 'alerts';

const Modes: Record<Mode, { label: string; title: string; sub: (name: string) => string }> = {
  radar: { label: 'Radar', title: 'Radar', sub: (n) => `Rain, lightning and storm warnings near ${n}` },
  wind: { label: 'Wind', title: 'Live Wind', sub: () => 'Measured wind across Florida. Tap a spot to open it' },
  news: { label: 'News', title: 'Florida Weather News', sub: () => 'Alerts and weather headlines from all over Florida' },
  tropics: { label: 'Tropics', title: 'Tropics', sub: () => 'Tropical storms, hurricanes, the forecast cone and when they reach Florida' },
  alerts: { label: 'Alerts', title: 'Alerts', sub: () => 'Rain, lightning, warnings and Favorable alerts for your spots' },
};

/** The website's hurricane tracker: NHC storms and cone, Florida timing, NWS alerts, outlooks and satellite. */
const TropicsUrl = 'https://saltcastflorida.com/tropics/';

/** Hides the website's own "exit" button and hurricane link, which make no sense inside the app. */
const HideSiteChrome = `(function(){var s=document.createElement('style');s.textContent='.btn.exit,#hurr-link{display:none!important}';document.head.appendChild(s);})();true;`;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.dark.background },
  header: { paddingHorizontal: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.two },
  title: { fontSize: 30, lineHeight: 36, fontWeight: 700 },
  map: { flex: 1, marginBottom: BottomTabInset },
  web: { flex: 1, backgroundColor: Colors.dark.background },
  full: { flex: 1, backgroundColor: Colors.dark.background },
  message: { padding: Spacing.four, textAlign: 'center' },
  alerts: { padding: Spacing.three, paddingBottom: Spacing.four },
  segment: { flexDirection: 'row', gap: 6, paddingTop: Spacing.two },
  segItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Colors.dark.backgroundElement,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.dark.border,
  },
  segOn: { backgroundColor: Colors.dark.accent, borderColor: Colors.dark.accent },
});
