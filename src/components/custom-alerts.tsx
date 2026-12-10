import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, View } from 'react-native';

import { ProBadge, UnlockRow } from '@/components/paywall';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { getSpot } from '@/data/spots';
import { requestAlertPermission } from '@/lib/alerts';
import {
  defaultLimit,
  limitSummary,
  setCustomLimit,
  TideChoices,
  TimeChoices,
  useCustomLimits,
  type CustomLimit,
} from '@/lib/custom-alerts';
import { PlanName } from '@/lib/pro';
import { usePro } from '@/state/pro';
import { useSettings } from '@/state/settings';

const C = Colors.dark;

/**
 * Your own wind and wave alerts (Saltcast Local): per favorite spot, the wind, seas, tide and time of day you go out in.
 * The server checks every 15 minutes, day and night, and lets you know when 2 hours in a row meet them all.
 */
export function CustomAlerts() {
  const { favorites, activityId } = useSettings();
  const { isPro } = usePro();
  const { limits } = useCustomLimits();
  const [open, setOpen] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const spots = favorites.map(getSpot).filter((s, i) => s.id === favorites[i]);

  async function toggle(id: string, on: boolean) {
    if (on) {
      const ok = await requestAlertPermission();
      setDenied(!ok);
      if (!ok) return;
    }
    const l = limits[id] ?? defaultLimit(activityId);
    setCustomLimit(id, { ...l, on });
    if (on) setOpen(id);
  }

  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={{ gap: 2, paddingTop: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          <ThemedText type="smallBold">Your own wind and wave alerts</ThemedText>
          <ProBadge />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          Set the wind, seas, tide and time of day you go out in, for each favorite spot. We&apos;ll let you know when
          they line up for 2 hours or more in the next 12 hours.
        </ThemedText>
      </View>
      {!isPro ? (
        <UnlockRow text={`Set your own limits with ${PlanName}`} />
      ) : !spots.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          On the Spots tab, tap the star on a spot to add it to your favorites. Your own limits are set per favorite.
        </ThemedText>
      ) : (
        spots.map((s) => {
          const l = limits[s.id];
          const on = !!l?.on;
          const expanded = on && open === s.id;
          return (
            <View key={s.id} style={styles.spot}>
              <View style={styles.row}>
                <Pressable
                  style={{ flex: 1, gap: 2 }}
                  onPress={() => on && setOpen(expanded ? null : s.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.name} limits`}>
                  <ThemedText type="smallBold">{s.name}</ThemedText>
                  <ThemedText type="small" themeColor={on ? 'accent' : 'textSecondary'}>
                    {on ? `${limitSummary(l)}${expanded ? '' : '  · Edit'}` : 'Off'}
                  </ThemedText>
                </Pressable>
                <Switch
                  value={on}
                  onValueChange={(v) => toggle(s.id, v)}
                  trackColor={{ true: C.accent, false: C.backgroundElement }}
                  accessibilityLabel={`Own alerts for ${s.name}`}
                />
              </View>
              {expanded ? <LimitEditor value={l} onChange={(v) => setCustomLimit(s.id, v)} /> : null}
            </View>
          );
        })
      )}
      {denied ? (
        <Pressable onPress={() => Linking.openSettings()}>
          <ThemedText type="small" themeColor="accent">
            Notifications are off for Saltcast. Tap to turn them on in Settings.
          </ThemedText>
        </Pressable>
      ) : null}
      {isPro && spots.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          Checked every 15 minutes, day and night, against the forecast and what nearby stations measure right now. Never
          during thunderstorms. Rain, lightning and warnings still come as usual.
        </ThemedText>
      ) : null}
    </Card>
  );
}

function LimitEditor({ value, onChange }: { value: CustomLimit; onChange: (v: CustomLimit) => void }) {
  const set = (p: Partial<CustomLimit>) => onChange({ ...value, ...p });
  return (
    <View style={{ gap: Spacing.two, paddingBottom: Spacing.two }}>
      <Stepper
        label="Wind up to"
        value={value.wmax}
        text={`${value.wmax} kt`}
        min={Math.max(3, value.wmin + 1)}
        max={35}
        step={1}
        onChange={(v) => set({ wmax: v })}
      />
      <Stepper
        label="Wind at least"
        value={value.wmin}
        text={value.wmin ? `${value.wmin} kt` : 'Any'}
        min={0}
        max={value.wmax - 1}
        step={1}
        onChange={(v) => set({ wmin: v })}
      />
      <Stepper
        label="Seas up to"
        value={value.smax}
        text={value.smax ? `${value.smax} ft` : 'Any'}
        min={0}
        max={10}
        step={0.5}
        onChange={(v) => set({ smax: v, smin: v && value.smin >= v ? 0 : value.smin })}
      />
      <Stepper
        label="Seas at least"
        value={value.smin}
        text={value.smin ? `${value.smin} ft` : 'Any'}
        min={0}
        max={value.smax ? value.smax - 0.5 : 10}
        step={0.5}
        onChange={(v) => set({ smin: v })}
      />
      <Segment choices={TideChoices} value={value.tide} onChange={(v) => set({ tide: v })} />
      <Segment choices={TimeChoices} value={value.win} onChange={(v) => set({ win: v })} />
      <View style={styles.row}>
        <ThemedText type="small" style={{ flex: 1 }}>
          Tell me if it&apos;s called off
        </ThemedText>
        <Switch
          value={value.end}
          onValueChange={(v) => set({ end: v })}
          trackColor={{ true: C.accent, false: C.backgroundElement }}
          accessibilityLabel="Tell me if it's called off"
        />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        Morning and Afternoon mean daylight hours before and after noon.
      </ThemedText>
    </View>
  );
}

function Stepper(p: { label: string; value: number; text: string; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const go = (d: number) => {
    const v = Math.round((p.value + d) * 10) / 10;
    if (v >= p.min && v <= p.max) p.onChange(v);
  };
  return (
    <View style={styles.stepRow}>
      <ThemedText type="small" style={{ flex: 1 }}>
        {p.label}
      </ThemedText>
      <Pressable onPress={() => go(-p.step)} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel={`${p.label} lower`} hitSlop={4}>
        <ThemedText type="smallBold">−</ThemedText>
      </Pressable>
      <ThemedText type="smallBold" style={styles.stepVal}>
        {p.text}
      </ThemedText>
      <Pressable onPress={() => go(p.step)} style={styles.stepBtn} accessibilityRole="button" accessibilityLabel={`${p.label} higher`} hitSlop={4}>
        <ThemedText type="smallBold">+</ThemedText>
      </Pressable>
    </View>
  );
}

function Segment<T extends string>({ choices, value, onChange }: { choices: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segment}>
      {choices.map((c) => {
        const selected = c.value === value;
        return (
          <Pressable
            key={c.value}
            onPress={() => onChange(c.value)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={[styles.segmentItem, selected && styles.segmentSelected]}>
            <ThemedText type="small" style={{ color: selected ? C.background : C.text, fontWeight: 600, textAlign: 'center' }}>
              {c.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  spot: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: 10 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stepBtn: {
    width: 40,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: { minWidth: 56, textAlign: 'center' },
  segment: { flexDirection: 'row', backgroundColor: C.backgroundElement, borderRadius: 12, padding: 4, gap: 4 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 9 },
  segmentSelected: { backgroundColor: C.accent },
});
