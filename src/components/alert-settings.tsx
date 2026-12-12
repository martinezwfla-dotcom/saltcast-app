import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Switch, View } from 'react-native';

import { CustomAlerts } from '@/components/custom-alerts';
import { ProBadge, UnlockRow } from '@/components/paywall';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { Activities } from '@/data/activities';
import { getSpot } from '@/data/spots';
import { requestAlertPermission } from '@/lib/alerts';
import { PlanName, ShowLocal } from '@/lib/pro';
import { ChangeAlertModes, syncChangeAlerts } from '@/lib/push';
import { usePro } from '@/state/pro';
import { useSettings } from '@/state/settings';

const C = Colors.dark;

/** Every alert setting, shown on the Weather tab (moved off Spots, which was too crowded). */
export function AlertSettings() {
  return (
    <View style={{ gap: Spacing.three }}>
      <LocalAlerts />
      <GoAlerts />
      {/* Saltcast Local alerts are hidden in a free-only release (ShowLocal in lib/pro.ts). */}
      {ShowLocal ? <PlannerAlerts /> : null}
      <ChangeAlerts />
      {ShowLocal ? <CustomAlerts /> : null}
      {ShowLocal ? <VoiceAlerts /> : null}
    </View>
  );
}

function GoAlerts() {
  const { alerts, setAlerts, favorites } = useSettings();
  const { isPro } = usePro();
  const [denied, setDenied] = useState(false);

  async function toggle(on: boolean) {
    if (on) {
      const ok = await requestAlertPermission();
      setDenied(!ok);
      if (!ok) return;
    }
    setAlerts({ ...alerts, enabled: on });
  }

  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold">Favorable alerts</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            A heads-up the moment a favorite spot turns Favorable for your activities, any time of day.
          </ThemedText>
        </View>
        <Switch
          value={alerts.enabled}
          onValueChange={toggle}
          trackColor={{ true: C.accent, false: C.backgroundElement }}
          accessibilityLabel="Favorable alerts"
        />
      </View>
      {denied ? (
        <Pressable onPress={() => Linking.openSettings()}>
          <ThemedText type="small" themeColor="accent">
            Notifications are off for Saltcast. Tap to turn them on in Settings.
          </ThemedText>
        </Pressable>
      ) : null}
      {alerts.enabled ? (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            Alert me for:
          </ThemedText>
          <View style={styles.chips}>
            {Activities.map((a) => {
              const on = alerts.activities.includes(a.id);
              return (
                <Pressable
                  key={a.id}
                  onPress={() =>
                    setAlerts({
                      ...alerts,
                      activities: on ? alerts.activities.filter((x) => x !== a.id) : [...alerts.activities, a.id],
                    })
                  }
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  style={[styles.chip, on && styles.chipOn]}>
                  <ThemedText type="small" style={{ color: on ? C.background : C.text, fontWeight: 600 }}>
                    {a.name}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {!favorites.length
              ? 'On the Spots tab, tap the star on a spot to add it to your favorites. Alerts are for favorites only.'
              : !alerts.activities.length
                ? 'Pick at least one activity.'
                : 'Saltcast checks the forecast every 15 minutes, day and night, and lets you know when it turns Favorable. No need to open the app. Use Focus or Do Not Disturb on your iPhone for quiet time.'}
          </ThemedText>
          {!isPro && favorites.length > 1 ? (
            ShowLocal ? (
              <UnlockRow text={`Free alerts cover ${getSpot(favorites[0]).name}. Get them for all ${favorites.length} favorites with ${PlanName}.`} />
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                {`Favorable alerts cover your first favorite, ${getSpot(favorites[0]).name}, and where you are. Rain, lightning and warnings cover every favorite.`}
              </ThemedText>
            )
          ) : null}
        </>
      ) : null}
    </Card>
  );
}

/**
 * Best window planner (Saltcast Local): a push each morning around 6 AM with the best window this week at the
 * favorites, for the chosen activity. Sent by the server; on by default for members. Tapping it opens Best windows.
 */
function PlannerAlerts() {
  const { plannerAlerts, setPlannerAlerts, favorites, activityId } = useSettings();
  const { isPro, openPaywall } = usePro();
  const [denied, setDenied] = useState(false);
  const on = plannerAlerts && isPro;
  const act = Activities.find((a) => a.id === activityId)?.name ?? 'your activity';

  async function toggle(v: boolean) {
    if (!isPro) return openPaywall();
    if (v) {
      const ok = await requestAlertPermission();
      setDenied(!ok);
      if (!ok) return;
    }
    setPlannerAlerts(v);
  }

  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={styles.row}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
            <ThemedText type="smallBold">Best window planner</ThemedText>
            <ProBadge />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {!isPro
              ? `With ${PlanName}, every morning around 6 AM: the best window this week at your favorite spots.`
              : on
                ? `Every morning around 6 AM: the best window this week at your favorite spots for ${act}, like "Best this week: Sat 7-11 AM, Favorable at Clearwater". Tap it to see the whole week.`
                : 'Off. No morning summary.'}
          </ThemedText>
        </View>
        <Switch
          value={on}
          onValueChange={toggle}
          trackColor={{ true: C.accent, false: C.backgroundElement }}
          accessibilityLabel="Best window planner"
        />
      </View>
      {denied ? (
        <Pressable onPress={() => Linking.openSettings()}>
          <ThemedText type="small" themeColor="accent">
            Notifications are off for Saltcast. Tap to turn them on in Settings.
          </ThemedText>
        </Pressable>
      ) : null}
      {on && !favorites.length ? (
        <ThemedText type="small" themeColor="textSecondary">
          On the Spots tab, tap the star on a spot to add it to your favorites. The planner looks at your favorites.
        </ThemedText>
      ) : null}
    </Card>
  );
}

function ChangeAlerts() {
  const { changeAlerts, setChangeAlerts, changeAlertMode, setChangeAlertMode, favorites, setAlertsOptOut } = useSettings();
  const { isPro } = usePro();
  const [denied, setDenied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle(on: boolean) {
    setFailed(false);
    if (on) {
      const ok = await requestAlertPermission();
      setDenied(!ok);
      if (!ok) return;
      // Check the server can be reached before showing the switch as on.
      const sent = await syncChangeAlerts(true, []).catch(() => false);
      if (!sent) {
        setFailed(true);
        return;
      }
    }
    setChangeAlerts(on);
    setAlertsOptOut(!on);
  }

  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold">Weather change alerts</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {isPro
              ? 'Rain coming, improving, worsening or severe weather at your favorite spots, checked every 15 minutes.'
              : 'Rain coming and severe weather warnings at your favorite spots, checked every 15 minutes.'}
          </ThemedText>
        </View>
        <Switch
          value={changeAlerts}
          onValueChange={toggle}
          trackColor={{ true: C.accent, false: C.backgroundElement }}
          accessibilityLabel="Weather change alerts"
        />
      </View>
      {denied ? (
        <Pressable onPress={() => Linking.openSettings()}>
          <ThemedText type="small" themeColor="accent">
            Notifications are off for Saltcast. Tap to turn them on in Settings.
          </ThemedText>
        </Pressable>
      ) : null}
      {failed ? (
        <ThemedText type="small" themeColor="textSecondary">
          Couldn&apos;t reach Saltcast to turn on alerts. Check your connection and try again.
        </ThemedText>
      ) : null}
      {changeAlerts ? (
        <>
          <View style={styles.segment}>
            {ChangeAlertModes.map((m) => {
              const selected = m.value === changeAlertMode;
              return (
                <Pressable
                  key={m.value}
                  onPress={() => setChangeAlertMode(m.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.segmentItem, selected && styles.segmentSelected]}>
                  <ThemedText type="smallBold" style={{ color: selected ? C.background : C.text, textAlign: 'center' }}>
                    {m.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {!isPro && changeAlertMode === 'all'
              ? 'Rain coming and warnings at every favorite, plus when your first favorite turns Favorable.'
              : ChangeAlertModes.find((m) => m.value === changeAlertMode)?.desc}
          </ThemedText>
        </>
      ) : null}
      {changeAlerts ? (
        <ThemedText type="small" themeColor="textSecondary">
          {favorites.length
            ? 'Checked every 15 minutes, day and night. Always check forecasts before heading out.'
            : 'On the Spots tab, tap the star on a spot to add it to your favorites. Alerts are for favorites only.'}
        </ThemedText>
      ) : null}
      {changeAlerts && !isPro && ShowLocal ? (
        <ThemedText type="small" themeColor="textSecondary">
          Rain, lightning and warnings are always free for every favorite.
        </ThemedText>
      ) : null}
      {changeAlerts && !isPro ? <UnlockRow text={`Improving and worsening alerts, with spoken sounds, come with ${PlanName}`} /> : null}
    </Card>
  );
}

/**
 * Alerts where you are: rain coming, lightning and warnings at the phone's location, sent by the server.
 * On by default; they start once notifications and location are allowed. The switch turns them off.
 */
function LocalAlerts() {
  const { localAlerts, setLocalAlerts } = useSettings();
  const [notif, setNotif] = useState<boolean | null>(null);
  const [loc, setLoc] = useState<boolean | null>(null);

  useEffect(() => {
    const check = () => {
      Notifications.getPermissionsAsync().then((p) => setNotif(p.granted)).catch(() => setNotif(false));
      Location.getForegroundPermissionsAsync().then((p) => setLoc(p.granted)).catch(() => setLoc(false));
    };
    check();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && check());
    return () => sub.remove();
  }, []);

  async function allowNotifications() {
    setNotif(await requestAlertPermission());
  }
  async function allowLocation() {
    const p = await Location.requestForegroundPermissionsAsync();
    if (!p.granted && !p.canAskAgain) Linking.openSettings();
    setLoc(p.granted);
  }

  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold">Alerts where you are</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Rain coming, lightning within 10 miles and severe weather warnings wherever you are in Florida. Updates each
            time you open the app.
          </ThemedText>
        </View>
        <Switch
          value={localAlerts}
          onValueChange={setLocalAlerts}
          trackColor={{ true: C.accent, false: C.backgroundElement }}
          accessibilityLabel="Alerts where you are"
        />
      </View>
      {localAlerts && notif === false ? (
        <Pressable onPress={allowNotifications} accessibilityRole="button">
          <ThemedText type="small" themeColor="accent">
            Notifications are off for Saltcast. Tap to allow them.
          </ThemedText>
        </Pressable>
      ) : null}
      {localAlerts && notif && loc === false ? (
        <Pressable onPress={allowLocation} accessibilityRole="button">
          <ThemedText type="small" themeColor="accent">
            Location is off for Saltcast. Tap to allow it while using the app.
          </ThemedText>
        </Pressable>
      ) : null}
      {localAlerts && notif && loc ? (
        <ThemedText type="small" themeColor="textSecondary">
          On, day and night. Always check forecasts before heading out.
        </ThemedText>
      ) : null}
    </Card>
  );
}

/** Spoken alert sounds: "Lines in!", "Surf's up!" and the rest when a spot turns Favorable, a horn for warnings. A Pro perk. */
function VoiceAlerts() {
  const { voiceAlerts, setVoiceAlerts } = useSettings();
  const { isPro, openPaywall } = usePro();
  const on = voiceAlerts && isPro;
  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={styles.row}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.two }}>
            <ThemedText type="smallBold">Spoken alert sounds</ThemedText>
            <ProBadge />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {!isPro
              ? `With ${PlanName}, alerts say what's up, like "Lines in!" or "Surf's up!". Your alerts still come with the normal iPhone sound.`
              : on
                ? 'Alerts say what\'s up, like "Lines in!" or "Surf\'s up!" when a spot turns Favorable, and sound a horn for lightning and warnings.'
                : 'Off. Alerts play the normal iPhone sound.'}
          </ThemedText>
        </View>
        <Switch
          value={on}
          onValueChange={(v) => (isPro ? setVoiceAlerts(v) : openPaywall())}
          trackColor={{ true: C.accent, false: C.backgroundElement }}
          accessibilityLabel="Spoken alert sounds"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: 10,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent },
  segment: {
    flexDirection: 'row',
    backgroundColor: C.backgroundElement,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 9,
  },
  segmentSelected: { backgroundColor: C.accent },
});
