import { useEvent } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { loadTowns, matchTowns, posterUrl, videoUrl } from '@/lib/social';

const C = Colors.dark;

/**
 * A post photo shown whole (user, 2026-12-08: cropping cut people's heads off). The box takes the photo's own
 * shape once it loads; very tall photos stop at 4:5 and get side bars instead of a crop.
 */
export function FitPhoto({ uri, radius = 10 }: { uri: string; radius?: number }) {
  const [ratio, setRatio] = useState(4 / 3);
  return (
    <Image
      source={{ uri }}
      style={{
        width: '100%',
        aspectRatio: Math.max(0.8, Math.min(2, ratio)),
        borderRadius: radius,
        backgroundColor: C.background,
      }}
      contentFit="contain"
      transition={150}
      onLoad={(e) => {
        if (e.source.width && e.source.height) setRatio(e.source.width / e.source.height);
      }}
    />
  );
}

/** A post video's still with a play badge (feed cards; tapping the card opens the post, where it plays). */
export function VideoPoster({ path, radius = 10 }: { path: string; radius?: number }) {
  return (
    <View>
      <FitPhoto uri={posterUrl(path)} radius={radius} />
      <View style={vs.badge} pointerEvents="none">
        <Icon name="play.fill" size={22} color="#fff" />
      </View>
    </View>
  );
}

/** A post video that plays in place (sound on, native controls, full screen allowed). Shown whole, like photos. */
export function PostVideo({ path, radius = 12 }: { path: string; radius?: number }) {
  const [ratio, setRatio] = useState(9 / 16);
  const player = useVideoPlayer(videoUrl(path), (p) => {
    p.loop = false;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const r = Math.max(0.56, Math.min(2, ratio));
  return (
    <View
      style={{ width: '100%', aspectRatio: r, borderRadius: radius, overflow: 'hidden', backgroundColor: '#000' }}
      accessibilityLabel="Video">
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls fullscreenOptions={{ enable: true }} />
      {/* The still stays mounted (it also gives the box its shape) and fades out once the clip can play. */}
      <Image
        source={{ uri: posterUrl(path) }}
        style={[StyleSheet.absoluteFill, { opacity: status === 'readyToPlay' ? 0 : 1 }]}
        contentFit="contain"
        pointerEvents="none"
        onLoad={(e) => {
          if (e.source.width && e.source.height) setRatio(e.source.width / e.source.height);
        }}
      />
      {status === 'loading' ? <ActivityIndicator color="#fff" style={StyleSheet.absoluteFill} pointerEvents="none" /> : null}
    </View>
  );
}

const vs = StyleSheet.create({
  badge: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 56,
    height: 56,
    marginLeft: -28,
    marginTop: -28,
    borderRadius: 28,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
  },
});

/** Round initial (or photo later) for a person. */
export function Avatar({ name, size = 32 }: { name?: string | null; size?: number }) {
  return (
    <View style={[s.av, { width: size, height: size, borderRadius: size / 2 }]}>
      <ThemedText
        style={{
          color: C.accent,
          fontWeight: 700,
          fontSize: size * 0.45,
          lineHeight: size * 0.6,
        }}>
        {String(name || '?')
          .trim()
          .slice(0, 1)
          .toUpperCase()}
      </ThemedText>
    </View>
  );
}

export function Btn({
  title,
  onPress,
  kind = 'solid',
  busy,
  disabled,
  icon,
  small,
}: {
  title: string;
  onPress: () => void;
  kind?: 'solid' | 'ghost' | 'danger' | 'link' | 'linkDanger';
  busy?: boolean;
  disabled?: boolean;
  icon?: React.ComponentProps<typeof Icon>['name'];
  small?: boolean;
}) {
  const link = kind === 'link' || kind === 'linkDanger';
  const fg = kind === 'solid' ? C.background : kind === 'danger' || kind === 'linkDanger' ? C.noGo : C.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={title}
      hitSlop={link ? 6 : 0}
      style={({ pressed }) => [
        link ? s.link : [s.btn, small && s.btnSmall],
        kind === 'solid' && {
          backgroundColor: C.accent,
          borderColor: C.accent,
        },
        kind === 'ghost' && { borderColor: C.accent },
        kind === 'danger' && { borderColor: C.noGo },
        (disabled || busy) && { opacity: 0.55 },
        pressed && { opacity: 0.75 },
      ]}>
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <ThemedText
        style={{
          color: fg,
          fontWeight: 700,
          fontSize: small || link ? 14 : 16,
        }}>
        {title}
      </ThemedText>
    </Pressable>
  );
}

export function Field(props: TextInputProps) {
  return <TextInput placeholderTextColor={C.textSecondary} maxFontSizeMultiplier={1.5} {...props} style={[s.input, props.multiline && s.multi, props.style]} />;
}

export function Label({ children }: { children: ReactNode }) {
  return <ThemedText style={s.label}>{children}</ThemedText>;
}

export function ErrorText({ text }: { text?: string | null }) {
  return text ? <ThemedText style={{ color: C.noGo, fontWeight: 600, marginTop: Spacing.two }}>{text}</ThemedText> : null;
}

/** A pill you can tap; pressed shows filled. */
export function Chip({
  label,
  on,
  onPress,
  icon,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Icon>['name'];
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[s.chip, on && s.chipOn]}>
      {icon ? <Icon name={icon} size={14} color={on ? C.background : C.accent} /> : null}
      <ThemedText type="smallBold" style={{ color: on ? C.background : C.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** Text box with a type-ahead list of every Florida town (same list as the website). */
export function TownInput({
  value,
  onChange,
  placeholder,
  onPick,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  onPick?: (v: string) => void;
}) {
  const [all, setAll] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    loadTowns().then(setAll);
  }, []);
  const m = focused ? matchTowns(all, value) : [];
  const exact = m.length === 1 && m[0].toLowerCase() === value.trim().toLowerCase();
  return (
    <View>
      <Field
        value={value}
        onChangeText={onChange}
        placeholder={placeholder ?? 'Type a Florida town'}
        autoCorrect={false}
        autoCapitalize="words"
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        returnKeyType="done"
      />
      {focused && value.trim() && !exact ? (
        <View style={s.sugg}>
          {m.length ? (
            m.map((t) => (
              <Pressable
                key={t}
                onPress={() => {
                  onChange(t);
                  onPick?.(t);
                  setFocused(false);
                }}
                style={({ pressed }) => [s.suggRow, pressed && { backgroundColor: C.backgroundSelected }]}>
                <ThemedText style={{ fontWeight: 600 }}>{t}</ThemedText>
              </Pressable>
            ))
          ) : (
            <ThemedText themeColor="textSecondary" style={{ padding: 12 }}>
              {all.length ? 'No Florida town matches' : 'Loading towns…'}
            </ThemedText>
          )}
        </View>
      ) : null}
    </View>
  );
}

/** True when the name is on the town list (or the list couldn't load, so anything goes). */
export async function isTown(v: string): Promise<string | null> {
  const all = await loadTowns();
  if (!all.length) return v.trim().slice(0, 40);
  const k = v.trim().toLowerCase();
  return all.find((t) => t.toLowerCase() === k) ?? null;
}

/**
 * Full-screen sheet. `top`/`bottom` are measured outside the Modal: inside it the safe area reads as zero
 * on iPhone (same as Day detail and the plan page).
 */
export function Sheet({
  visible,
  title,
  onClose,
  top,
  bottom,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  top: number;
  bottom: number;
  children: ReactNode;
}) {
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[s.sheet, { paddingTop: top }]}>
        <View style={s.head}>
          <ThemedText style={s.title} numberOfLines={1}>
            {title}
          </ThemedText>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" style={s.x}>
            <Icon name="xmark" size={18} color={C.text} />
          </Pressable>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{
            padding: Spacing.three,
            paddingBottom: bottom + Spacing.six,
          }}>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

export const Rules = ({ items }: { items: string[] }) => (
  <View style={s.rules}>
    <ThemedText style={{ fontWeight: 700 }}>Community rules</ThemedText>
    {items.map((r) => (
      <View key={r} style={{ flexDirection: 'row', gap: Spacing.two }}>
        <ThemedText themeColor="accent">•</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={{ flex: 1 }}>
          {r}
        </ThemedText>
      </View>
    ))}
    <ThemedText type="small" themeColor="textSecondary">
      Posts that break the rules are removed, and repeat offenders are banned. Tap Report on anything that breaks them.
    </ThemedText>
  </View>
);

export const s = StyleSheet.create({
  av: {
    backgroundColor: C.backgroundSelected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    borderRadius: 12,
    borderWidth: 1,
  },
  btnSmall: { minHeight: 38, paddingHorizontal: 14 },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
    minHeight: 36,
  },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.backgroundElement,
    color: C.text,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 16,
  },
  multi: { minHeight: 130, textAlignVertical: 'top', paddingTop: 11 },
  label: { fontWeight: 700, marginTop: Spacing.three, marginBottom: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.backgroundElement,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent },
  sugg: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    backgroundColor: C.backgroundElement,
    overflow: 'hidden',
  },
  suggRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  sheet: { flex: 1, backgroundColor: C.background },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  title: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: 800 },
  x: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rules: {
    backgroundColor: C.backgroundElement,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 12,
    gap: 4,
    marginTop: Spacing.three,
  },
});
