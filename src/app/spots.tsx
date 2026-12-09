import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { LocalCard } from '@/components/extras';
import { NearMeButton } from '@/components/near-me-button';
import { PinRow } from '@/components/pin-row';
import { ProBadge, UnlockRow } from '@/components/paywall';
import { PlanName } from '@/lib/pro';
import { PinColor, SpotMap } from '@/components/spot-map';
import { ThemedText } from '@/components/themed-text';
import { Card, Header, Icon, Screen, WebsiteUrl } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { Activities, getActivity } from '@/data/activities';
import { requestAlertPermission } from '@/lib/alerts';
import { useAutoAlerts } from '@/lib/auto-alerts';
import { ChangeAlertModes, syncChangeAlerts } from '@/lib/push';
import { fetchNowRatings, type NowRating } from '@/lib/spot-ratings';
import { getSpot, isSurfSpot, makeCustomSpot, Regions, searchPlaces, Spots, type Place, type Spot } from '@/data/spots';
import type { Units } from '@/lib/format';
import { usePro } from '@/state/pro';
import { useSettings } from '@/state/settings';

const C = Colors.dark;

function SpotRow({ spot, editing }: { spot: Spot; editing?: boolean }) {
  const { spotId, favorites, setSpot, toggleFavorite, hideSpot, setFollowMe } = useSettings();
  const { onStar } = useAutoAlerts();
  const selected = spot.id === spotId;
  const favorite = favorites.includes(spot.id);

  return (
    <View style={styles.row}>
      <Pressable
        style={styles.rowMain}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => {
          setSpot(spot.id);
          setFollowMe(false);
          router.navigate('/');
        }}>
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold">{spot.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {spot.custom
              ? `Searched place · tides from ${spot.tideStation.name}`
              : `Tides from ${spot.tideStation.name}`}
          </ThemedText>
        </View>
        {selected ? <Icon name="checkmark" size={16} /> : null}
      </Pressable>
      {editing ? (
        <Pressable
          onPress={() => hideSpot(spot.id)}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${spot.name} from the list`}>
          <Icon name="minus.circle.fill" size={22} color={C.noGo} />
        </Pressable>
      ) : (
        <Pressable
          onPress={() => {
            onStar(spot.id);
            toggleFavorite(spot.id);
          }}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={favorite ? `Remove ${spot.name} from favorites` : `Add ${spot.name} to favorites`}>
          <Icon name={favorite ? 'star.fill' : 'star'} size={20} color={favorite ? C.maybe : C.textSecondary} />
        </Pressable>
      )}
    </View>
  );
}

function PlaceSearch() {
  const { addCustomSpot, setFollowMe } = useSettings();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function search() {
    const q = query.trim();
    if (q.length < 2) return;
    setBusy(true);
    setMessage(null);
    setResults(null);
    try {
      const found = await searchPlaces(q);
      setResults(found);
      if (!found.length) setMessage(`No Florida places found for "${q}". Try a nearby town or beach name.`);
    } catch {
      setMessage("Search isn't available right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function pick(place: Place) {
    addCustomSpot(makeCustomSpot(place));
    setFollowMe(false);
    setQuery('');
    setResults(null);
    router.navigate('/');
  }

  return (
    <Card style={{ gap: Spacing.two }}>
      <View style={styles.searchRow}>
        <Icon name="magnifyingglass" size={16} color={C.textSecondary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={search}
          placeholder="Search any Florida beach or town"
          placeholderTextColor={C.textSecondary}
          returnKeyType="search"
          autoCorrect={false}
          style={styles.searchInput}
          accessibilityLabel="Search any Florida beach or town"
        />
        {busy ? <ActivityIndicator color={C.accent} /> : null}
      </View>
      {message ? (
        <ThemedText type="small" themeColor="textSecondary">
          {message}
        </ThemedText>
      ) : null}
      {results?.map((p) => (
        <Pressable key={p.id} onPress={() => pick(p)} style={styles.row} accessibilityRole="button">
          <View style={{ flex: 1 }}>
            <ThemedText type="smallBold">{p.name}</ThemedText>
            {p.admin2 ? (
              <ThemedText type="small" themeColor="textSecondary">
                {p.admin2}
              </ThemedText>
            ) : null}
          </View>
          <Icon name="chevron.right" size={14} />
        </Pressable>
      ))}
    </Card>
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
            Get a heads-up when conditions look favorable at your favorite spots.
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
              ? 'Tap the star on a spot to add it to your favorites. Alerts are for favorites only.'
              : !alerts.activities.length
                ? 'Pick at least one activity.'
                : 'Alerts come at 6am on a favorable day, or the evening before for an early start. They use the latest forecast your phone has, so open the app now and then to keep them fresh.'}
          </ThemedText>
          {!isPro && favorites.length > 1 ? (
            <UnlockRow text={`Free alerts cover ${getSpot(favorites[0]).name}. Get them for all ${favorites.length} favorites with ${PlanName}.`} />
          ) : null}
        </>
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
            Rain coming, improving, worsening or severe weather at your favorite spots, checked every 15 minutes.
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
            {ChangeAlertModes.find((m) => m.value === changeAlertMode)?.desc}
          </ThemedText>
        </>
      ) : null}
      {changeAlerts ? (
        <ThemedText type="small" themeColor="textSecondary">
          {favorites.length
            ? 'No alerts between 9pm and 6am except warnings. Always check forecasts before heading out.'
            : 'Tap the star on a spot to add it to your favorites. Alerts are for favorites only.'}
        </ThemedText>
      ) : null}
      {changeAlerts && !isPro && favorites.length > 1 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Your other favorites still get NWS warnings and lightning alerts. Safety alerts are always free.
        </ThemedText>
      ) : null}
      {changeAlerts && !isPro && favorites.length > 1 ? (
        <UnlockRow text={`Free alerts cover ${getSpot(favorites[0]).name}. Get them for all ${favorites.length} favorites with ${PlanName}.`} />
      ) : null}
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
          On. Quiet from 9pm to 6am except warnings. Always check forecasts before heading out.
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

/** Saltcast Pro: opens the paywall (plans, Restore Purchases, or the free preview note). */
function ProRow() {
  const { isPro, salesOpen, openPaywall } = usePro();
  return (
    <Pressable onPress={openPaywall} accessibilityRole="button">
      <Card style={[styles.row, { paddingHorizontal: Spacing.three }]}>
        <Icon name="star.circle.fill" size={26} color={C.maybe} />
        <View style={{ flex: 1, gap: 2 }}>
          <ThemedText type="smallBold">{PlanName}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {salesOpen ? (isPro ? 'Active. Thanks for your support!' : 'Spoken alerts and more. Try it free.') : isPro ? `Free preview until ${PlanName} launches.` : 'Coming soon.'}
          </ThemedText>
        </View>
        <Icon name="chevron.right" size={14} />
      </Card>
    </Pressable>
  );
}

function UnitsPicker() {
  const { units, setUnits } = useSettings();
  const options: { value: Units; label: string }[] = [
    { value: 'imperial', label: 'ft, kt, °F' },
    { value: 'metric', label: 'm, km/h, °C' },
  ];
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const selected = o.value === units;
        return (
          <Pressable
            key={o.value}
            onPress={() => setUnits(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={[styles.segmentItem, selected && styles.segmentSelected]}>
            <ThemedText type="smallBold" style={{ color: selected ? C.background : C.text }}>
              {o.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

type View_ = 'list' | 'map';
const ViewKey = 'spots-view';

/** List or Map, like the website's Map button. Remembered on the phone. */
function useSpotsView(): [View_, (v: View_) => void] {
  const [view, setView] = useState<View_>('list');
  useEffect(() => {
    AsyncStorage.getItem(ViewKey)
      .then((v) => v === 'map' && setView('map'))
      .catch(() => {});
  }, []);
  return [
    view,
    (v) => {
      setView(v);
      AsyncStorage.setItem(ViewKey, v).catch(() => {});
    },
  ];
}

function ViewPicker({ view, onChange }: { view: View_; onChange: (v: View_) => void }) {
  return (
    <View style={styles.segment}>
      {(['list', 'map'] as const).map((v) => {
        const selected = v === view;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={[styles.segmentItem, styles.viewItem, selected && styles.segmentSelected]}>
            <Icon name={v === 'list' ? 'list.bullet' : 'map'} size={15} color={selected ? C.background : C.text} />
            <ThemedText type="smallBold" style={{ color: selected ? C.background : C.text }}>
              {v === 'list' ? 'List' : 'Map'}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The Map view: every spot on the list (plus saved and searched places), pins colored by the rating right now. */
function MapSection({ spots }: { spots: Spot[] }) {
  const { activityId, spotId, favorites, units, waterAt, setSpot, setFollowMe } = useSettings();
  const activity = getActivity(activityId);
  const [ratings, setRatings] = useState<Record<string, NowRating>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  // Which water each pin is read on (Inshore / Nearshore / Offshore), so a change reloads the ratings.
  const key = `${activityId}|${spots.map((s) => `${s.id}:${waterAt(s.id)}`).join(',')}`;

  useEffect(() => {
    let live = true;
    (async () => {
      setBusy(true);
      setFailed(false);
      try {
        const r = await fetchNowRatings(spots, waterAt, activity);
        if (live) setRatings(r);
      } catch {
        if (live) setFailed(true);
      } finally {
        if (live) setBusy(false);
      }
    })();
    return () => {
      live = false;
    };
    // `key` covers the spots, their water and the activity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);

  // Fresh ratings when the app comes back to the foreground (they are reused for 30 minutes).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && setTick((t) => t + 1));
    return () => sub.remove();
  }, []);

  return (
    <View style={{ gap: Spacing.two }}>
      <SpotMap
        spots={spots}
        ratings={ratings}
        selectedId={spotId}
        favorites={favorites}
        units={units}
        busy={busy}
        onOpen={(id) => {
          setSpot(id);
          setFollowMe(false);
          router.navigate('/');
        }}
      />
      <View style={styles.legend}>
        {(['go', 'maybe', 'nogo'] as const).map((v) => (
          <View key={v} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: PinColor[v] }]} />
            <ThemedText type="small">{v === 'go' ? 'Favorable' : v === 'maybe' ? 'Marginal' : 'Unfavorable'}</ThemedText>
          </View>
        ))}
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {failed
          ? "Couldn't load the ratings right now. The pins still open each spot."
          : `Colors show the ${activity.name.toLowerCase()} rating right now. Tap a pin, then Open this spot.`}
      </ThemedText>
    </View>
  );
}

export default function SpotsScreen() {
  const { favorites, customSpots, spotId, hidden, showSpot, activityId } = useSettings();
  const [editing, setEditing] = useState(false);
  const removed = Spots.filter((s) => hidden.includes(s.id));
  const allSpots = [...Spots, ...customSpots];
  const favoriteSpots = favorites.map((id) => allSpots.find((s) => s.id === id)).filter((s): s is Spot => !!s);
  const recent = customSpots.find((s) => s.id === spotId && !favorites.includes(s.id));
  const [view, setView] = useSpotsView();
  // On the map: the spots on the list, then saved and searched places.
  const mapSpots = [...Spots.filter((s) => !hidden.includes(s.id)), ...customSpots.filter((c) => !Spots.some((s) => s.id === c.id))];

  return (
    <Screen>
      <Header
        title="Spots"
        subtitle="Pick a spot or search for any Florida beach or town"
        right={
          view === 'map' ? undefined : (
          <Pressable
            onPress={() => setEditing(!editing)}
            hitSlop={10}
            accessibilityRole="button"
            style={styles.editButton}>
            <ThemedText type="smallBold" themeColor="accent">
              {editing ? 'Done' : 'Edit'}
            </ThemedText>
          </Pressable>
          )
        }
      />

      {editing ? (
        <ThemedText type="small" themeColor="textSecondary">
          Tap the red button to remove a spot from your list. Searched places are deleted. Tap Done when you&apos;re
          finished.
        </ThemedText>
      ) : null}

      <NearMeButton />
      <PlaceSearch />
      {/* Around the current spot (moved here from Salt Social, user 2026-12-08). */}
      <PinRow icon="mappin.and.ellipse" title={`Around ${getSpot(spotId).name}`} sub="Nearby places, live cams, local report">
        <LocalCard spot={getSpot(spotId)} activityId={activityId} />
      </PinRow>
      <ViewPicker
        view={view}
        onChange={(v) => {
          setEditing(false);
          setView(v);
        }}
      />


      {view === 'map' ? (
        <MapSection spots={activityId === 'surfing' ? mapSpots.filter(isSurfSpot) : mapSpots} />
      ) : null}
      {view === 'map' && activityId === 'surfing' && mapSpots.some((s) => !isSurfSpot(s)) ? (
        <ThemedText type="small" themeColor="textSecondary">
          Not surf spots, so not on the surf map: {mapSpots.filter((s) => !isSurfSpot(s)).map((s) => s.name).join(', ')}.
        </ThemedText>
      ) : null}

      {view === 'list' && recent ? (
        <>
          <ThemedText type="smallBold">Searched place</ThemedText>
          <Card style={styles.list}>
            <SpotRow spot={recent} editing={editing} />
          </Card>
          <ThemedText type="small" themeColor="textSecondary">
            Tap the star to keep it. Otherwise it&apos;s replaced by your next search.
          </ThemedText>
        </>
      ) : null}

      {view === 'list' && favoriteSpots.length ? (
        <>
          <ThemedText type="smallBold">Favorites</ThemedText>
          <Card style={styles.list}>
            {favoriteSpots.map((s) => (
              <SpotRow key={s.id} spot={s} editing={editing} />
            ))}
          </Card>
        </>
      ) : null}

      <LocalAlerts />
      <GoAlerts />
      <ChangeAlerts />
      <VoiceAlerts />
      <ProRow />

      {view === 'map' ? null : Regions.map((region) => {
        const list = Spots.filter((s) => s.region === region && !hidden.includes(s.id));
        if (!list.length) return null;
        return (
          <View key={region} style={{ gap: Spacing.two }}>
            <ThemedText type="smallBold">{region}</ThemedText>
            <Card style={styles.list}>
              {list.map((s) => (
                <SpotRow key={s.id} spot={s} editing={editing} />
              ))}
            </Card>
          </View>
        );
      })}

      {view === 'list' && removed.length ? (
        <>
          <ThemedText type="smallBold">Removed spots</ThemedText>
          <Card style={styles.list}>
            {removed.map((s) => (
              <Pressable
                key={s.id}
                style={styles.row}
                onPress={() => showSpot(s.id)}
                accessibilityRole="button"
                accessibilityLabel={`Add ${s.name} back`}>
                <ThemedText style={{ flex: 1 }} themeColor="textSecondary">
                  {s.name}
                </ThemedText>
                <Icon name="plus.circle.fill" size={22} color={C.go} />
              </Pressable>
            ))}
            {removed.length > 1 ? (
              <Pressable style={styles.row} onPress={() => showSpot()} accessibilityRole="button">
                <ThemedText type="smallBold" themeColor="accent">
                  Show all spots
                </ThemedText>
              </Pressable>
            ) : null}
          </Card>
        </>
      ) : null}

      <ThemedText type="smallBold">Units</ThemedText>
      <UnitsPicker />

      <ThemedText type="smallBold">About</ThemedText>
      <Card style={styles.list}>
        <Pressable style={styles.row} onPress={() => WebBrowser.openBrowserAsync(WebsiteUrl)}>
          <ThemedText style={{ flex: 1 }}>saltcastflorida.com</ThemedText>
          <Icon name="chevron.right" size={14} />
        </Pressable>
        <Pressable
          style={styles.row}
          onPress={() => WebBrowser.openBrowserAsync('https://saltcastflorida.com/privacy')}>
          <ThemedText style={{ flex: 1 }}>Privacy policy</ThemedText>
          <Icon name="chevron.right" size={14} />
        </Pressable>
        <ThemedText type="small" themeColor="textSecondary">
          Weather and marine data by Open-Meteo.com (CC BY 4.0). Tide predictions from NOAA CO-OPS. Alert voice made with the Piper LibriTTS voice model, trained on LibriTTS (Zen et al., CC BY 4.0).
        </ThemedText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 0, paddingVertical: Spacing.one },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: 10,
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    backgroundColor: C.backgroundElement,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, color: C.text, fontSize: 16, paddingVertical: 10 },
  editButton: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: C.border },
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
  viewItem: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: '#fff' },
});
