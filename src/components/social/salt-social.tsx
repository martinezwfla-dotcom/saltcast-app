import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import { Icon, openWebsite } from "@/components/ui";
import {
  BottomTabInset,
  Colors,
  MaxContentWidth,
  Spacing,
} from "@/constants/theme";
import {
  AllBoards,
  ago,
  boardFor,
  boardName,
  Boards,
  FeedPage,
  loadFeed,
  nice,
  photoUrl,
  placeName,
  type BoardId,
  type Post,
} from "@/lib/social";
import { usePro } from "@/state/pro";
import { useSettings } from "@/state/settings";
import { useSocial } from "@/state/social";

import {
  Avatar,
  Btn,
  Chip,
  ErrorText,
  FitPhoto,
  Sheet,
  TownInput,
} from "./bits";
import {
  ComposeBody,
  PostBody,
  ProfileBody,
  ReportsBody,
  SignInBody,
  Tag,
} from "./sheets";

const C = Colors.dark;
const FilterKey = "saltcast.social.filter.v1";

type Next = { kind: "compose" } | { kind: "post"; id: number } | null;
type SheetState =
  | { kind: "signin"; error?: string | null }
  | { kind: "profile"; first: boolean }
  | { kind: "compose" }
  | { kind: "post"; id: number }
  | { kind: "reports" }
  | null;

/** "mine" = the boards in your profile (all boards when signed out), "all", or one board. */
type Filter = "mine" | "all" | BoardId;

/**
 * Salt Social, the community board (same posts and accounts as saltcastflorida.com/social/).
 * Anyone can read. Posting, replies, likes, Report and Block need a free account (email link sign-in).
 */
/**
 * Fills the whole screen (user, 2026-12-08): the header, compose bar, boards and Where stay put and only the
 * posts scroll; `footer` (the merch banner) stays put at the bottom, and the website button sits in the header.
 */
export function SaltSocial({
  footer,
  listEnd,
}: {
  footer?: ReactNode;
  listEnd?: ReactNode;
}) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const insets = useSafeAreaInsets();
  const { activityId } = useSettings();
  const { openPaywall } = usePro();
  const { ready, userId, profile, reloadProfile, linkResult, clearLinkResult } =
    useSocial();
  const [sheet, setSheet] = useState<SheetState>(null);
  const next = useRef<Next>(null);

  const [filter, setFilter] = useState<Filter>("mine");
  const [place, setPlace] = useState("");
  const [placeText, setPlaceText] = useState("");
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [filtersLoaded, setFiltersLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(FilterKey)
      .then((raw) => {
        if (!raw) return;
        const j = JSON.parse(raw) as { filter?: Filter; place?: string };
        if (j.filter) setFilter(j.filter);
        if (j.place) {
          setPlace(j.place);
          setPlaceText(j.place);
        }
      })
      .catch(() => {})
      .finally(() => setFiltersLoaded(true));
  }, []);
  useEffect(() => {
    if (filtersLoaded)
      AsyncStorage.setItem(FilterKey, JSON.stringify({ filter, place })).catch(
        () => {},
      );
  }, [filter, place, filtersLoaded]);

  const boards: BoardId[] =
    filter === "all"
      ? AllBoards
      : filter === "mine"
        ? profile?.follows?.length
          ? profile.follows
          : AllBoards
        : [filter];
  const boardsKey = boards.join(",");

  /** Loads the first page (reset) or the next one. Only sets state after the network answers. */
  const seq = useRef(0);
  const fetchPage = (reset: boolean) => {
    const n = ++seq.current;
    return loadFeed(boards, place, reset ? 0 : (posts?.length ?? 0))
      .then((page) => {
        if (n !== seq.current) return; // an older request answered late (filters changed since)
        setPosts((old) => (reset ? page : [...(old ?? []), ...page]));
        setMore(page.length === FeedPage);
        setErr(null);
      })
      .catch((e: Error) => {
        if (n === seq.current) setErr(nice(e.message));
      })
      .finally(() => setLoading(false));
  };
  const load = (reset: boolean) => {
    setLoading(true);
    fetchPage(reset);
  };

  // Reload when filters, account, or pull-to-refresh change.
  useEffect(() => {
    if (filtersLoaded && ready) fetchPage(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardsKey, place, refreshKey, userId, filtersLoaded, ready]);

  const go = useCallback((n: Next) => {
    if (!n) setSheet(null);
    else if (n.kind === "compose") setSheet({ kind: "compose" });
    else setSheet({ kind: "post", id: n.id });
  }, []);

  /** Runs `then` when signed in with a profile; otherwise signs in / makes the profile first. */
  const need = (n: Next, then?: () => void) => {
    if (!userId) {
      next.current = n;
      setSheet({ kind: "signin" });
      return;
    }
    if (!profile) {
      next.current = n;
      setSheet({ kind: "profile", first: true });
      return;
    }
    if (profile.banned) {
      Alert.alert(
        "Posting is off",
        "Your account can't post because it broke the community rules.",
      );
      return;
    }
    if (then) then();
    else go(n);
  };

  // A sign-in link opened the app (or the code was typed): close sign-in, then profile setup if new.
  const afterSignIn = useCallback(async () => {
    const p = await reloadProfile();
    const n = next.current;
    if (!p) setSheet({ kind: "profile", first: true });
    else {
      next.current = null;
      go(n);
    }
  }, [reloadProfile, go]);

  useEffect(() => {
    if (!linkResult) return;
    const r = linkResult;
    Promise.resolve().then(() => {
      clearLinkResult();
      if (r === "ok") afterSignIn();
      else setSheet({ kind: "signin", error: r.error });
    });
  }, [linkResult, clearLinkResult, afterSignIn]);

  // Code typed in the sign-in sheet: the session arrives while it is open.
  const prevUser = useRef(userId);
  useEffect(() => {
    if (userId && !prevUser.current && sheet?.kind === "signin")
      Promise.resolve().then(afterSignIn);
    prevUser.current = userId;
  }, [userId, sheet, afterSignIn]);

  const close = () => setSheet(null);
  const upgrade = () => {
    setSheet(null);
    setTimeout(openPaywall, 450); // let this sheet slide away before the plan page opens
  };

  const title =
    sheet?.kind === "signin"
      ? "Sign in"
      : sheet?.kind === "profile"
        ? sheet.first
          ? "Join Salt Social"
          : "Your profile"
        : sheet?.kind === "compose"
          ? "New post"
          : sheet?.kind === "reports"
            ? "Reports"
            : "Post";

  const defaultBoard: BoardId =
    filter !== "mine" && filter !== "all" ? filter : boardFor(activityId);

  return (
    <View style={{ flex: 1 }}>
      <View style={s.head}>
        <View style={s.top}>
          <ThemedText style={[s.h1, { flex: 1 }]}>Salt Social</ThemedText>
          <Pressable
            onPress={openWebsite}
            accessibilityRole="link"
            accessibilityLabel="Visit saltcastflorida.com"
            hitSlop={6}
            style={({ pressed }) => [s.web, pressed && { opacity: 0.7 }]}
          >
            <Icon name="globe" size={20} color={C.accent} />
          </Pressable>
          <Pressable
            onPress={() =>
              userId
                ? profile
                  ? setSheet({ kind: "profile", first: false })
                  : setSheet({ kind: "profile", first: true })
                : need(null)
            }
            accessibilityRole="button"
            accessibilityLabel={userId ? "Your profile" : "Sign in"}
            style={s.me}
          >
            {userId && profile ? (
              <Avatar name={profile.display_name} size={36} />
            ) : (
              <Btn
                small
                title={userId ? "Profile" : "Sign in"}
                kind="ghost"
                onPress={() =>
                  userId
                    ? setSheet({ kind: "profile", first: true })
                    : need(null)
                }
              />
            )}
          </Pressable>
        </View>

        <Pressable
          onPress={() => need({ kind: "compose" })}
          style={({ pressed }) => [
            s.compose,
            pressed && { borderColor: C.accent },
          ]}
          accessibilityRole="button"
          accessibilityLabel="New post"
        >
          <View style={s.plus}>
            <Icon name="plus" size={18} color={C.background} />
          </View>
          <ThemedText themeColor="textSecondary" style={{ flex: 1 }}>
            Share a report or ask a question
          </ThemedText>
        </Pressable>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.chipsBleed}
          contentContainerStyle={s.chips}
        >
          <Chip
            label={profile ? "My boards" : "All boards"}
            on={filter === "mine"}
            onPress={() => setFilter("mine")}
            icon="house.fill"
          />
          {profile ? (
            <Chip
              label="All"
              on={filter === "all"}
              onPress={() => setFilter("all")}
            />
          ) : null}
          {Boards.map((b) => (
            <Chip
              key={b.id}
              label={b.name}
              icon={b.icon}
              on={filter === b.id}
              onPress={() => setFilter(b.id)}
            />
          ))}
        </ScrollView>

        <View style={s.where}>
          <Icon name="mappin.and.ellipse" size={18} />
          <View style={{ flex: 1 }}>
            <TownInput
              value={placeText}
              onChange={(v) => {
                setPlaceText(v);
                if (!v.trim()) setPlace("");
              }}
              onPick={setPlace}
              placeholder="Where: all of Florida"
            />
          </View>
          {place ? (
            <Btn
              small
              title="Clear"
              kind="ghost"
              onPress={() => (setPlace(""), setPlaceText(""))}
            />
          ) : null}
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.list}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={C.accent}
            onRefresh={() => {
              setRefreshing(true);
              setRefreshKey((k) => k + 1);
              setTimeout(() => setRefreshing(false), 800);
            }}
          />
        }
      >
        {err ? (
          <View style={s.empty}>
            <ErrorText text={err} />
            <Btn
              small
              title="Try again"
              kind="ghost"
              onPress={() => load(true)}
            />
          </View>
        ) : posts === null ? (
          <ActivityIndicator
            color={C.accent}
            style={{ marginVertical: Spacing.four }}
          />
        ) : posts.length === 0 ? (
          <View style={s.empty}>
            <ThemedText
              themeColor="textSecondary"
              style={{ textAlign: "center" }}
            >
              No posts here yet{place ? ` for ${place}` : ""}. Be the first:
              share a report or ask a question.
            </ThemedText>
          </View>
        ) : (
          <View style={{ gap: Spacing.two }}>
            {posts.map((p) => (
              <PostCard
                key={p.id}
                p={p}
                onPress={() => setSheet({ kind: "post", id: p.id })}
              />
            ))}
            {more ? (
              <Btn
                title="Show more posts"
                kind="ghost"
                busy={loading}
                onPress={() => load(false)}
              />
            ) : null}
          </View>
        )}

        {listEnd}
      </ScrollView>

      {footer ? <View style={s.foot2}>{footer}</View> : null}

      <Sheet
        visible={!!sheet}
        title={title}
        onClose={close}
        top={insets.top}
        bottom={insets.bottom}
      >
        {sheet?.kind === "signin" ? (
          <SignInBody startError={sheet.error} />
        ) : null}
        {sheet?.kind === "profile" ? (
          <ProfileBody
            first={sheet.first}
            onReports={() => setSheet({ kind: "reports" })}
            onSaved={() => {
              const n = next.current;
              next.current = null;
              go(sheet.first ? n : null);
              load(true);
            }}
          />
        ) : null}
        {sheet?.kind === "compose" ? (
          <ComposeBody
            defaultBoard={defaultBoard}
            onUpgrade={upgrade}
            onPosted={(id) => {
              load(true);
              setSheet({ kind: "post", id });
            }}
          />
        ) : null}
        {sheet?.kind === "post" ? (
          <PostBody
            key={sheet.id}
            id={sheet.id}
            need={(then) => need({ kind: "post", id: sheet.id }, then)}
            onChanged={() => load(true)}
            onGone={close}
          />
        ) : null}
        {sheet?.kind === "reports" ? (
          <ReportsBody onChanged={() => load(true)} />
        ) : null}
      </Sheet>
    </View>
  );
}

function PostCard({ p, onPress }: { p: Post; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [s.card, pressed && { borderColor: C.accent }]}
      accessibilityRole="button"
      accessibilityLabel={p.title}
    >
      <View style={s.meta}>
        <Avatar name={p.display_name} size={26} />
        <ThemedText type="smallBold">{p.display_name}</ThemedText>
        <Tag text={boardName(p.activity)} />
        {p.spot ? <Tag text={placeName(p.spot)} outline /> : null}
        <ThemedText type="small" themeColor="textSecondary">
          {ago(p.created_at)}
        </ThemedText>
      </View>
      <ThemedText style={s.title}>{p.title}</ThemedText>
      {p.body ? (
        <ThemedText themeColor="textSecondary" numberOfLines={3}>
          {p.body}
        </ThemedText>
      ) : null}
      {p.photos?.length ? (
        <View style={{ marginTop: Spacing.two }}>
          <FitPhoto uri={photoUrl(p.photos[0])} />
          {p.photos.length > 1 ? (
            <View style={s.more}>
              <Icon name="photo.on.rectangle" size={14} color="#fff" />
              <ThemedText type="smallBold" style={{ color: "#fff" }}>
                +{p.photos.length - 1}
              </ThemedText>
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={s.foot}>
        <Icon name="hand.thumbsup" size={14} color={C.textSecondary} />
        <ThemedText type="small" themeColor="textSecondary">
          {p.like_count}
        </ThemedText>
        <Icon name="bubble.left" size={14} color={C.textSecondary} />
        <ThemedText type="small" themeColor="textSecondary">
          {p.reply_count}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  head: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.border,
  },
  list: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.three,
    gap: Spacing.three,
  },
  foot2: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: BottomTabInset + Spacing.two,
  },
  web: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  top: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  h1: { fontSize: 28, lineHeight: 34, fontWeight: 800 },
  me: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  compose: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    backgroundColor: C.backgroundElement,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    padding: 10,
    marginTop: Spacing.two,
  },
  plus: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  chipsBleed: {
    marginHorizontal: -Spacing.three,
    marginTop: Spacing.two,
    flexGrow: 0,
  },
  chips: { gap: 6, paddingHorizontal: Spacing.three },
  where: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.two,
    marginTop: Spacing.two,
    marginBottom: Spacing.two,
  },
  empty: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: C.border,
    borderRadius: 12,
    padding: 18,
    alignItems: "center",
    gap: Spacing.two,
  },
  card: {
    backgroundColor: C.backgroundElement,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    padding: 12,
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  title: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: 700,
    marginTop: 6,
    marginBottom: 2,
  },
  more: {
    position: "absolute",
    right: 8,
    bottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  foot: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: Spacing.two,
  },
});
