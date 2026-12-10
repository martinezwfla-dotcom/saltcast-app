import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, View } from 'react-native';

import { ProBadge, UnlockRow } from '@/components/paywall';
import { ThemedText } from '@/components/themed-text';
import { Card, Icon } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { Activities, type ActivityId } from '@/data/activities';
import { getSpot } from '@/data/spots';
import { requestAlertPermission } from '@/lib/alerts';
import {
  defaultLimit,
  limitSummary,
  removeCustomLimit,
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
 * Your own wind and wave alerts (Saltcast Local): per favorite spot, one alert per activity (user, 2026-12-10), each
 * with the wind, seas, tide and time of day you go out in for it. The server checks every 15 minutes, day and night,
 * and lets you know when 2 hours in a row meet them all ("Surf's up! New Smyrna Beach is within your surfing limits").
 */
export function CustomAlerts() {
  const { favorites, activityId } = useSettings();
  const { isPro } = usePro();
  const { limits } = useCustomLimits();
  const [open, setOpen] = useState<string | null>(null); // "<spot>|<activity>" being edited
  const [adding, setAdding] = useState<string | null>(null); // spot whose activity chips are showing
  const [denied, setDenied] = useState(false);
  const spots = favorites.map(getSpot).filter((s, i) => s.id === favorites[i]);

  async function allowed() {
    const ok = await requestAlertPermission();
    setDenied(!ok);
    return ok;
  }
  async function add(spotId: string, act: ActivityId) {
    if (!(await allowed())) return;
    setCustomLimit(spotId, defaultLimit(act, getSpot(spotId).facing));
    setAdding(null);
    setOpen(`${spotId}|${act}`);
  }
  async function toggle(spotId: string, l: CustomLimit, on: boolean) {
    if (on && !(await allowed())) return;
    setCustomLimit(spotId, { ...l, on });
  }

  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={{ gap: 2, paddingTop: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
          <ThemedText type="smallBold">Your own wind and wave alerts</ThemedText>
          <ProBadge />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          Pick an activity at a favorite spot and set the wind, seas, tide and time of day you go out in. We&apos;ll let
          you know when they line up for 2 hours or more in the next 12 hours. Add one for each activity, like surfing
          and fishing at the same beach.
        </ThemedText>
      </View>
      {!isPro ? (
        <UnlockRow text={`Set your own limits with ${PlanName}`} />
      ) : !spots.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          On the Spots tab, tap the star on a spot to add it to your favorites. Your own alerts are set per favorite.
        </ThemedText>
      ) : (
        spots.map((s) => {
          const list = limits[s.id] ?? [];
          const free = Activities.filter((a) => !list.some((l) => l.act === a.id));
          // The activity you have picked on Today comes first.
          free.sort((a, b) => Number(b.id === activityId) - Number(a.id === activityId));
          return (
            <View key={s.id} style={styles.spot}>
              <ThemedText type="smallBold" style={{ paddingTop: 10 }}>
                {s.name}
              </ThemedText>
              {list.map((l) => {
                const k = `${s.id}|${l.act}`;
                const expanded = open === k;
                return (
                  <View key={k} style={styles.alert}>
                    <View style={styles.row}>
                      <Pressable
                        style={{ flex: 1, gap: 2 }}
                        onPress={() => setOpen(expanded ? null : k)}
                        accessibilityRole="button"
                        accessibilityLabel={`${actName(l.act)} limits at ${s.name}`}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Icon name={actIcon(l.act)} size={16} color={l.on ? C.accent : C.textSecondary} />
                          <ThemedText type="smallBold">{actName(l.act)}</ThemedText>
                        </View>
                        <ThemedText type="small" themeColor={l.on ? 'accent' : 'textSecondary'}>
                          {l.on ? limitSummary(l) : 'Off'}
                          {expanded ? '' : '  · Edit'}
                        </ThemedText>
                      </Pressable>
                      <Switch
                        value={l.on}
                        onValueChange={(v) => toggle(s.id, l, v)}
                        trackColor={{ true: C.accent, false: C.backgroundElement }}
                        accessibilityLabel={`${actName(l.act)} alert at ${s.name}`}
                      />
                    </View>
                    {expanded ? (
                      <LimitEditor
                        value={l}
                        onChange={(v) => setCustomLimit(s.id, v)}
                        onRemove={() => {
                          removeCustomLimit(s.id, l.act);
                          setOpen(null);
                        }}
                      />
                    ) : null}
                  </View>
                );
              })}
              {free.length ? (
                adding === s.id ? (
                  <View style={{ gap: Spacing.two, paddingVertical: Spacing.two }}>
                    <ThemedText type="small" themeColor="textSecondary">
                      What&apos;s it for? Starting limits fit the activity, and you can change them.
                    </ThemedText>
                    <View style={styles.chips}>
                      {free.map((a) => (
                        <Pressable key={a.id} onPress={() => add(s.id, a.id)} accessibilityRole="button" style={styles.chip}>
                          <Icon name={a.icon} size={14} color={C.text} />
                          <ThemedText type="small" style={{ fontWeight: 600 }}>
                            {a.name}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : (
                  <Pressable onPress={() => setAdding(s.id)} accessibilityRole="button" style={{ paddingVertical: 10 }}>
                    <ThemedText type="smallBold" themeColor="accent">
                      {list.length ? '+ Add an alert for another activity' : '+ Add an alert'}
                    </ThemedText>
                  </Pressable>
                )
              ) : null}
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

const actName = (id: ActivityId) => Activities.find((a) => a.id === id)?.name ?? id;
const actIcon = (id: ActivityId) => Activities.find((a) => a.id === id)?.icon ?? 'bell.fill';

function LimitEditor({ value, onChange, onRemove }: { value: CustomLimit; onChange: (v: CustomLimit) => void; onRemove: () => void }) {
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
      <Stepper
        label="Period at least"
        value={value.pmin ?? 0}
        text={value.pmin ? `${value.pmin} s` : 'Any'}
        min={0}
        max={16}
        step={1}
        onChange={(v) => set({ pmin: v })}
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
        Period is the seconds between waves: longer means cleaner, stronger waves (7 s and up is good surf on the
        Atlantic, 5 s on the Gulf). Morning and Afternoon mean daylight hours before and after noon.
      </ThemedText>
      <Pressable onPress={onRemove} accessibilityRole="button" style={{ paddingVertical: 6 }}>
        <ThemedText type="smallBold" style={{ color: C.noGo }}>
          Remove this alert
        </ThemedText>
      </Pressable>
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
  alert: { paddingLeft: Spacing.two, borderLeftWidth: 2, borderLeftColor: C.border, marginTop: Spacing.one },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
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
