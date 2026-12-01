import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';

/** One of these real-life activity photos (with the Saltcast Florida logo) is picked at random on each launch. */
const ART = [
  require('@/assets/images/splash-fishing.jpg'),
  require('@/assets/images/splash-boating.jpg'),
  require('@/assets/images/splash-diving.jpg'),
  require('@/assets/images/splash-paddling.jpg'),
  require('@/assets/images/splash-surfing.jpg'),
  require('@/assets/images/splash-sailing.jpg'),
];

/** How long the launch artwork stays up after the app is ready, before it fades into Today. */
const HOLD_MS = 1200;
const FADE_MS = 450;

/**
 * Full-screen Saltcast launch artwork: a random activity photo with the logo. The phone's own launch screen (logo on dark teal, from
 * app.json) shows first; this takes over once the app is ready, then fades away.
 * `onShown` fires when the artwork has drawn, so the native launch screen can be hidden without a flash.
 */
export function BrandSplash({ ready, onShown }: { ready: boolean; onShown: () => void }) {
  const [art] = useState(() => ART[Math.floor(Math.random() * ART.length)]);
  const [opacity] = useState(() => new Animated.Value(1));
  const [drawn, setDrawn] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (drawn) onShown();
  }, [drawn, onShown]);

  useEffect(() => {
    if (!ready || !drawn) return;
    const t = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true }).start(() => setDone(true));
    }, HOLD_MS);
    return () => clearTimeout(t);
  }, [ready, drawn, opacity]);

  // Never leave the artwork stuck on screen if the image fails to load.
  useEffect(() => {
    const t = setTimeout(() => setDrawn(true), 2500);
    return () => clearTimeout(t);
  }, []);

  if (done) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.wrap, { opacity }]} pointerEvents="none">
      <Image
        source={art}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        onDisplay={() => setDrawn(true)}
        onError={() => setDrawn(true)}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#0E2A33', zIndex: 1000, elevation: 1000 },
});
