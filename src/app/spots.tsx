import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { LocalCard } from '@/components/extras';
import { NearMeButton } from '@/components/near-me-button';
import { PinRow } from '@/components/pin-row';
import { PlanName } from '@/lib/pro';
import { PinColor, SpotMap } from '@/components/spot-map';
import { ThemedText } from '@/components/themed-text';
import { Card, Header, Icon, Screen, WebsiteUrl } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { getActivity } from '@/data/activities';
import { useAutoAlerts } from '@/lib/auto-alerts';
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
    <View style={[styles.row, selected && styles.rowViewing]}>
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
        {selected ? (
          <View style={styles.viewingTag}>
            <ThemedText type="smallBold" style={{ color: C.background }}>
              Viewing
            </ThemedText>
          </View>
        ) : null}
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

/** The town you're viewing now, called out at the top of Spots. Tap to open it on Today. */
function ViewingCard() {
  const { spotId, followMe } = useSettings();
  const spot = getSpot(spotId);
  return (
    <Pressable onPress={() => router.navigate('/')} accessibilityRole="button" accessibilityLabel={`Viewing ${spot.name}. Open on Today`}>
      <View style={styles.viewing}>
        <Icon name="mappin.circle.fill" size={30} color={C.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <ThemedText type="smallBold" themeColor="accent" style={{ letterSpacing: 1 }}>
            {followMe ? 'VIEWING · NEAR ME' : 'VIEWING'}
          </ThemedText>
          <ThemedText style={styles.viewingName} numberOfLines={2}>
            {spot.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Pick another spot below, or tap to see it on Today.
          </ThemedText>
        </View>
        <Icon name="chevron.right" size={14} />
      </View>
    </Pressable>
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

      <ViewingCard />
      <NearMeButton />
      <PlaceSearch />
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

      {/* Around the current spot (moved here from Salt Social; below the map in Map view, user 2026-12-08). */}
      <PinRow icon="mappin.and.ellipse" title={`Around ${getSpot(spotId).name}`} sub="Nearby places, live cams, local report">
        <LocalCard spot={getSpot(spotId)} activityId={activityId} />
      </PinRow>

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

      <Pressable onPress={() => router.navigate({ pathname: '/radar', params: { show: 'alerts', at: String(Date.now()) } })} accessibilityRole="button">
        <Card style={[styles.row, { paddingHorizontal: Spacing.three }]}>
          <Icon name="bell.fill" size={22} color={C.accent} />
          <View style={{ flex: 1, gap: 2 }}>
            <ThemedText type="smallBold">Alerts</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Alert settings are on the Weather tab.
            </ThemedText>
          </View>
          <Icon name="chevron.right" size={14} />
        </Card>
      </Pressable>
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
  rowViewing: { backgroundColor: C.backgroundSelected, borderRadius: 10, marginHorizontal: -8, paddingHorizontal: 8 },
  viewingTag: { backgroundColor: C.accent, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  viewing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    backgroundColor: C.backgroundSelected,
    borderWidth: 2,
    borderColor: C.accent,
    borderRadius: 16,
    padding: Spacing.three,
  },
  viewingName: { fontSize: 24, lineHeight: 30, fontWeight: 700 },
  searchInput: { flex: 1, color: C.text, fontSize: 16, paddingVertical: 10 },
  editButton: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: C.border },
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
