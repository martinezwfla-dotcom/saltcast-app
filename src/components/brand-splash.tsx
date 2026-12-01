import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, useWindowDimensions } from 'react-native';

/** How long the launch artwork stays up after the app is ready, before it fades into Today. */
const HOLD_MS = 1200;
const FADE_MS = 450;

/**
 * Full-screen Saltcast launch artwork. The phone's own launch screen (logo on dark teal, from
 * app.json) shows first; this takes over once the app is ready, then fades away.
 * `onShown` fires when the artwork has drawn, so the native launch screen can be hidden without a flash.
 */
export function BrandSplash({ ready, onShown }: { ready: boolean; onShown: () => void }) {
  const { height } = useWindowDimensions();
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
        source={require('@/assets/images/splash-art.jpg')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="center"
        onDisplay={() => setDrawn(true)}
        onError={() => setDrawn(true)}
      />
      <Image
        source={require('@/assets/images/logo-header.png')}
        style={[styles.logo, { top: height * 0.16 }]}
        contentFit="contain"
      />
      <Text style={[styles.tag, { top: height * 0.16 + 128 }]}>Know before you go.</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#0E2A33', zIndex: 1000, elevation: 1000 },
  logo: { position: 'absolute', alignSelf: 'center', width: 330, height: 110 },
  tag: {
    position: 'absolute',
    alignSelf: 'center',
    color: '#EAF4F6',
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 0.5,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 6,
  },
});
