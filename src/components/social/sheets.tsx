import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Switch, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import { PlanName } from '@/lib/pro';
import {
  addReply,
  ago,
  AllBoards,
  ban,
  block,
  boardName,
  Boards,
  closeReport,
  createPost,
  deleteAccount,
  deleteItem,
  deletePhotos,
  deleteVideo,
  MaxPhotos,
  MaxVideoBytes,
  MaxVideoSeconds,
  photoUrl,
  shrinkPhoto,
  uploadPhoto,
  uploadVideo,
  loadBlocked,
  loadPost,
  loadReports,
  nice,
  placeName,
  postsThisWeek,
  report,
  RulesText,
  nameTaken,
  saveProfile,
  sendSignInEmail,
  setLike,
  unblock,
  unhide,
  verifyCode,
  type BoardId,
  type Post,
  type Reply,
  type Report,
} from '@/lib/social';
import { usePro } from '@/state/pro';
import { useSocial } from '@/state/social';

import { Avatar, Btn, Chip, ErrorText, Field, FitPhoto, isTown, Label, PostVideo, Rules, TownInput } from './bits';

const C = Colors.dark;
const msg = (e: unknown) => nice((e as Error)?.message ?? String(e));

/* ------------------------------------------------------------------ Sign in */

export function SignInBody({ startError }: { startError?: string | null }) {
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'sent'>('email');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(startError ?? null);

  const send = async () => {
    const e = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setErr('Please enter your email.');
    setBusy(true);
    setErr(null);
    try {
      await sendSignInEmail(e);
      setStep('sent');
    } catch (x) {
      setErr(msg(x));
    }
    setBusy(false);
  };

  const verify = async (c: string) => {
    if (c.length !== 6) return setErr('Enter the 6 numbers from the email.');
    setBusy(true);
    setErr(null);
    try {
      await verifyCode(email.trim(), c);
      // The screen closes this sheet when the session arrives.
    } catch (x) {
      setErr(msg(x));
    }
    setBusy(false);
  };

  if (step === 'sent') {
    return (
      <View>
        <ThemedText>
          We sent a 6-digit code to <ThemedText style={{ fontWeight: 700 }}>{email.trim()}</ThemedText>.
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={{ marginTop: Spacing.two }}>
          Type it here. It can take a minute, so check spam too.
        </ThemedText>
        <Label>Code</Label>
        <Field
          value={code}
          onChangeText={(t) => {
            const d = t.replace(/\D/g, '').slice(0, 6);
            setCode(d);
            if (d.length === 6) verify(d);
          }}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          placeholder="123456"
          maxLength={6}
        />
        <ErrorText text={err} />
        <View style={st.actions}>
          <Btn title="Sign in" onPress={() => verify(code)} busy={busy} />
          <Btn title="Send a new code" kind="link" onPress={() => send()} />
          <Btn title="Use a different email" kind="link" onPress={() => setStep('email')} />
        </View>
      </View>
    );
  }

  return (
    <View>
      <ThemedText>Sign in to post, reply and like. No password: we email you a 6-digit code.</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={{ marginTop: Spacing.two }}>
        Same account as Saltcast Social on saltcastflorida.com.
      </ThemedText>
      <Label>Email</Label>
      <Field
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        placeholder="you@example.com"
        returnKeyType="send"
        onSubmitEditing={send}
      />
      <ErrorText text={err} />
      <View style={st.actions}>
        <Btn title="Email me a sign-in link" onPress={send} busy={busy} icon="envelope.fill" />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ Profile */

export function ProfileBody({ first, onSaved, onReports }: { first: boolean; onSaved: () => void; onReports: () => void }) {
  const { profile, setProfile, email, signOut } = useSocial();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [town, setTown] = useState(profile?.home_spot ?? '');
  const [follows, setFollows] = useState<BoardId[]>(profile?.follows?.length ? profile.follows : AllBoards);
  const [agree, setAgree] = useState(!first);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<{ id: string; name: string }[] | null>(null);
  // Live name check: 'taken' / 'ok' for the name as typed (null while typing or unchanged).
  const [nameState, setNameState] = useState<{ for: string; taken: boolean } | null>(null);
  useEffect(() => {
    const n = name.trim();
    if (n.length < 2 || n.toLowerCase() === (profile?.display_name ?? '').toLowerCase()) return;
    const t = setTimeout(() => {
      nameTaken(n)
        .then((taken) => setNameState({ for: n, taken }))
        .catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [name, profile?.display_name]);
  const shown = nameState && nameState.for === name.trim() ? nameState : null;

  useEffect(() => {
    if (!first)
      loadBlocked()
        .then(setBlocked)
        .catch(() => setBlocked([]));
  }, [first]);

  const toggle = (b: BoardId) => setFollows((f) => (f.includes(b) ? f.filter((x) => x !== b) : [...f, b]));

  const save = async () => {
    const n = name.trim();
    if (n.length < 2 || n.length > 30) return setErr('Your name needs 2 to 30 letters.');
    if (shown?.taken) return setErr('That name is taken. Please pick another.');
    if (!follows.length) return setErr('Pick at least one board to follow.');
    if (first && !agree) return setErr('Please agree to the community rules.');
    let home: string | null = null;
    if (town.trim()) {
      home = await isTown(town);
      if (!home) return setErr('Pick your home town from the list.');
    }
    setBusy(true);
    setErr(null);
    try {
      setProfile(await saveProfile({ display_name: n, home_spot: home, follows }, first));
      onSaved();
    } catch (x) {
      setErr(msg(x));
    }
    setBusy(false);
  };

  const confirmDelete = () =>
    Alert.alert(
      'Delete your account?',
      'This deletes your Saltcast Social account, profile, posts and replies for good. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAccount();
              setProfile(null);
              Alert.alert('Account deleted', 'Your Saltcast Social account and everything you posted are gone.');
              onSaved();
            } catch (x) {
              Alert.alert("Couldn't delete", msg(x));
            }
          },
        },
      ],
    );

  return (
    <View>
      {first ? <ThemedText>Make your profile. Your name shows on your posts.</ThemedText> : null}
      <Label>Your name</Label>
      <Field value={name} onChangeText={setName} placeholder="Captain Tom" maxLength={30} autoCorrect={false} autoCapitalize="words" />
      {shown ? (
        <ThemedText type="small" style={{ color: shown.taken ? C.noGo : C.accent, marginTop: 4 }}>
          {shown.taken ? 'That name is taken. Please pick another.' : 'Name is available.'}
        </ThemedText>
      ) : null}
      <Label>Home town (optional)</Label>
      <TownInput value={town} onChange={setTown} />
      <Label>Boards you follow</Label>
      <ThemedText type="small" themeColor="textSecondary" style={{ marginBottom: 6 }}>
        Your feed shows these. You can still open any board.
      </ThemedText>
      <View style={st.wrap}>
        {Boards.map((b) => (
          <Chip key={b.id} label={b.name} icon={b.icon} on={follows.includes(b.id)} onPress={() => toggle(b.id)} />
        ))}
      </View>
      {first ? (
        <>
          <Rules items={RulesText} />
          <Pressable onPress={() => setAgree(!agree)} style={st.agree} accessibilityRole="switch" accessibilityState={{ checked: agree }}>
            <Switch value={agree} onValueChange={setAgree} trackColor={{ true: C.accent }} />
            <ThemedText style={{ flex: 1, fontWeight: 600 }}>I agree to the community rules</ThemedText>
          </Pressable>
        </>
      ) : null}
      <ErrorText text={err} />
      <View style={st.actions}>
        <Btn title={first ? 'Join Saltcast Social' : 'Save'} onPress={save} busy={busy} />
      </View>

      {!first ? (
        <View style={st.section}>
          <ThemedText style={st.h}>Account</ThemedText>
          {email ? (
            <ThemedText type="small" themeColor="textSecondary">
              Signed in as {email}
            </ThemedText>
          ) : null}
          {profile?.is_admin ? <Btn title="Open reports (admin)" kind="ghost" icon="flag.fill" onPress={onReports} /> : null}
          <ThemedText style={[st.h, { marginTop: Spacing.three }]}>People you blocked</ThemedText>
          {blocked === null ? (
            <ActivityIndicator color={C.accent} />
          ) : blocked.length ? (
            blocked.map((b) => (
              <View key={b.id} style={st.row}>
                <ThemedText style={{ flex: 1 }}>{b.name}</ThemedText>
                <Btn
                  title="Unblock"
                  kind="link"
                  onPress={async () => {
                    await unblock(b.id).catch(() => {});
                    setBlocked((l) => (l ?? []).filter((x) => x.id !== b.id));
                  }}
                />
              </View>
            ))
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              Nobody. Tap Block on a post to hide someone.
            </ThemedText>
          )}
          <View style={[st.actions, { marginTop: Spacing.four }]}>
            <Btn
              title="Sign out"
              kind="ghost"
              onPress={async () => {
                await signOut();
                onSaved();
              }}
            />
            <Btn title="Delete my account" kind="danger" onPress={confirmDelete} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ New post */

export function ComposeBody({
  defaultBoard,
  onPosted,
  onUpgrade,
}: {
  defaultBoard: BoardId;
  onPosted: (id: number) => void;
  onUpgrade: () => void;
}) {
  const { profile } = useSocial();
  const { limits } = usePro();
  const [board, setBoard] = useState<BoardId>(defaultBoard);
  const [town, setTown] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [used, setUsed] = useState<number | null>(null);
  const [photos, setPhotos] = useState<{ uri: string; width: number; height: number }[]>([]);
  const [video, setVideo] = useState<{ uri: string; mime?: string | null; seconds: number; mb: number } | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const limited = Number.isFinite(limits.socialPostsPerWeek);

  useEffect(() => {
    if (limited)
      postsThisWeek()
        .then(setUsed)
        .catch(() => setUsed(0));
  }, [limited]);
  const left = limited && used !== null ? Math.max(0, limits.socialPostsPerWeek - used) : null;

  // One "Add photo or video" button (user 2026-12-09): up to 4 photos OR 1 video, from one picker. Videos are
  // exported as 720p H.264 by iOS; the server keeps the first 30 s and shrinks them again after the check.
  const pick = async () => {
    setErr(null);
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: photos.length ? ['images'] : ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: MaxPhotos - photos.length,
      videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
      quality: 1,
      exif: false,
    });
    if (r.canceled || !r.assets?.length) return;
    const vids = r.assets.filter((a) => a.type === 'video');
    if (vids.length) {
      if (r.assets.length > 1 || photos.length) {
        return setErr(`A post can have up to ${MaxPhotos} photos or 1 video. Pick just the video, or just photos.`);
      }
      const a = vids[0];
      const seconds = (a.duration ?? 0) / 1000;
      if (a.fileSize && a.fileSize > MaxVideoBytes) {
        return setErr(`That video is ${Math.round(a.fileSize / 1048576)} MB. Videos can be 50 MB at most. Trim it in Photos and try again.`);
      }
      setVideo({ uri: a.uri, mime: a.mimeType, seconds, mb: a.fileSize ? Math.max(1, Math.round(a.fileSize / 1048576)) : 0 });
      return;
    }
    setStep('Getting photos ready…');
    try {
      const out: typeof photos = [];
      for (const a of r.assets.slice(0, MaxPhotos - photos.length)) out.push(await shrinkPhoto(a.uri));
      setPhotos((p) => [...p, ...out].slice(0, MaxPhotos));
    } catch {
      setErr("Couldn't open that photo. Try another one.");
    }
    setStep(null);
  };

  const post = async () => {
    if (title.trim().length < 3) return setErr('Give it a title (3 letters or more).');
    if (!body.trim() && !photos.length && !video) return setErr('Write something or add a photo or video first.');
    let place = '';
    if (town.trim()) {
      place = (await isTown(town)) ?? '';
      if (!place) return setErr('Pick the town from the list, or leave Where empty.');
    }
    setBusy(true);
    setErr(null);
    const uploaded: string[] = [];
    let clip: string | null = null;
    try {
      if (video) clip = await uploadVideo(video.uri, video.mime, setStep);
      for (let i = 0; i < photos.length; i++) {
        setStep(photos.length > 1 ? `Uploading photo ${i + 1} of ${photos.length}…` : 'Uploading photo…');
        uploaded.push(await uploadPhoto(photos[i].uri));
      }
      setStep('Posting…');
      onPosted(
        await createPost({
          activity: board,
          place,
          title,
          body,
          photos: uploaded,
          video: clip,
        }),
      );
    } catch (x) {
      deletePhotos(uploaded); // don't leave photos behind when the post didn't go up
      deleteVideo(clip);
      setErr(msg(x));
    }
    setStep(null);
    setBusy(false);
  };

  if (left === 0) {
    return (
      <View style={{ gap: Spacing.three }}>
        <ThemedText>
          You&apos;ve made {limits.socialPostsPerWeek} posts this week, the most on the free plan. You can still reply and like.
        </ThemedText>
        <ThemedText themeColor="textSecondary">{PlanName} members post as often as they like.</ThemedText>
        <Btn title={`See ${PlanName}`} icon="star.fill" onPress={onUpgrade} />
      </View>
    );
  }

  return (
    <View>
      <Label>Board</Label>
      <View style={st.wrap}>
        {Boards.map((b) => (
          <Chip key={b.id} label={b.name} icon={b.icon} on={board === b.id} onPress={() => setBoard(b.id)} />
        ))}
      </View>
      <Label>Where (optional)</Label>
      <TownInput
        value={town}
        onChange={setTown}
        placeholder={profile?.home_spot ? `e.g. ${placeName(profile.home_spot)}` : 'Type a Florida town'}
      />
      <Label>Title</Label>
      <Field value={title} onChangeText={setTitle} placeholder="Snook biting at the inlet" maxLength={120} />
      <Label>Your post</Label>
      <Field
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={4000}
        placeholder="Share a report or ask a question. What, where, when, and how it went."
      />
      <Label>{`Photos (up to ${MaxPhotos}) or one video (${MaxVideoSeconds} seconds)`}</Label>
      {video ? (
        <View style={[st.row, st.videoPicked]}>
          <Icon name="video.fill" size={20} color={C.accent} />
          <ThemedText style={{ flex: 1, fontWeight: 700 }}>
            Video{video.seconds ? ` · ${Math.round(video.seconds)} s` : ''}
            {video.mb ? ` · ${video.mb} MB` : ''}
          </ThemedText>
          <Pressable
            onPress={() => setVideo(null)}
            disabled={busy}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Remove video">
            <Icon name="xmark.circle.fill" size={22} color={C.textSecondary} />
          </Pressable>
        </View>
      ) : null}
      {video && video.seconds > MaxVideoSeconds + 1 ? (
        <ThemedText type="small" themeColor="textSecondary" style={{ marginTop: Spacing.one }}>
          {`This video is ${Math.round(video.seconds)} seconds. Only the first ${MaxVideoSeconds} seconds will be posted.`}
        </ThemedText>
      ) : null}
      <View style={[st.thumbs, video ? { display: 'none' } : null]}>
        {photos.map((ph, i) => (
          <View key={ph.uri} style={st.thumbWrap}>
            <Image source={{ uri: ph.uri }} style={st.thumb} contentFit="cover" />
            <Pressable
              onPress={() => setPhotos((l) => l.filter((_, j) => j !== i))}
              style={st.thumbX}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Remove photo">
              <Icon name="xmark" size={12} color={C.text} />
            </Pressable>
          </View>
        ))}
        {photos.length < MaxPhotos ? (
          <Pressable
            onPress={pick}
            disabled={busy}
            style={[st.addPhoto, !photos.length && { width: 130 }]}
            accessibilityRole="button"
            accessibilityLabel={photos.length ? 'Add photos' : 'Add photo or video'}>
            <Icon name="photo.badge.plus" size={26} />
            <ThemedText type="smallBold" themeColor="accent" style={{ textAlign: 'center' }}>
              {photos.length ? 'Add photos' : 'Add photo or video'}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
      {step ? (
        <View style={[st.row, { gap: Spacing.two, marginTop: Spacing.two }]}>
          <ActivityIndicator color={C.accent} />
          <ThemedText themeColor="textSecondary">{step}</ThemedText>
        </View>
      ) : null}
      {left !== null ? (
        <ThemedText type="small" themeColor="textSecondary" style={{ marginTop: Spacing.two }}>
          Free plan: {left} of {limits.socialPostsPerWeek} posts left this week. Replies are unlimited.
        </ThemedText>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary" style={{ marginTop: Spacing.two }}>
        Keep it friendly and clean. Conditions posts are opinions, not safety advice.
      </ThemedText>
      <ErrorText text={err} />
      <View style={st.actions}>
        <Btn title="Post" onPress={post} busy={busy} icon="paperplane.fill" />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ One post */

const Reasons = ['Spam or selling', 'Rude, hateful or bullying', 'Adult content', 'Dangerous advice', 'Private info', 'Something else'];

type Target = {
  kind: 'post' | 'reply';
  id: number;
  author: string;
  name: string;
};

export function PostBody({
  id,
  need,
  onChanged,
  onGone,
}: {
  id: number;
  /** Runs `go` when signed in with a profile, else starts sign-in. */
  need: (go: () => void) => void;
  onChanged: () => void;
  onGone: () => void;
}) {
  const { userId, profile } = useSocial();
  const [data, setData] = useState<{
    post: Post | null;
    replies: Reply[];
    liked: boolean;
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState<Target | null>(null);
  const [reported, setReported] = useState<Target | null>(null);
  const [viewer, setViewer] = useState<number | null>(null);
  const admin = !!profile?.is_admin;

  const load = useCallback(async () => {
    try {
      setData(await loadPost(id));
      setErr(null);
    } catch (x) {
      setErr(msg(x));
    }
  }, [id]);
  useEffect(() => {
    loadPost(id)
      .then((d) => (setData(d), setErr(null)))
      .catch((x) => setErr(msg(x)));
  }, [id]);

  if (reporting) {
    return (
      <ReportForm target={reporting} onCancel={() => setReporting(null)} onSent={() => (setReported(reporting), setReporting(null))} />
    );
  }
  if (reported) {
    return (
      <View style={{ gap: Spacing.three }}>
        <ThemedText style={{ fontWeight: 700, fontSize: 18 }}>Thanks for reporting.</ThemedText>
        <ThemedText themeColor="textSecondary">
          Saltcast reviews every report and removes what breaks the rules. Posts reported by 3 people are hidden right away.
        </ThemedText>
        {reported.author !== userId ? (
          <Btn
            title={`Also block ${reported.name}`}
            kind="ghost"
            icon="hand.raised.fill"
            onPress={async () => {
              await block(reported.author).catch(() => {});
              onChanged();
              if (reported.kind === 'post') onGone();
              else {
                setReported(null);
                load();
              }
            }}
          />
        ) : null}
        <Btn title="Done" onPress={() => (setReported(null), load())} />
      </View>
    );
  }

  if (err) return <ErrorText text={err} />;
  if (!data) return <ActivityIndicator color={C.accent} style={{ marginTop: Spacing.five }} />;
  const p = data.post;
  if (!p) return <ThemedText themeColor="textSecondary">This post was removed.</ThemedText>;
  const mine = p.author === userId;

  const doBlock = (author: string, name: string) =>
    need(() =>
      Alert.alert(`Block ${name}?`, "You won't see their posts or replies anymore. You can unblock them in your profile.", [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              await block(author);
              onChanged();
              if (author === p.author) onGone();
              else load();
            } catch (x) {
              Alert.alert("Couldn't block", msg(x));
            }
          },
        },
      ]),
    );

  const doDelete = (kind: 'post' | 'reply', rid: number) =>
    Alert.alert(kind === 'post' ? 'Delete this post?' : 'Delete this reply?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteItem(kind, rid, kind === 'post' ? p.photos : null, kind === 'post' ? p.video : null);
            onChanged();
            if (kind === 'post') onGone();
            else load();
          } catch (x) {
            Alert.alert("Couldn't delete", msg(x));
          }
        },
      },
    ]);

  const doBan = (author: string, name: string) =>
    Alert.alert(`Ban ${name}?`, 'They can still read but can no longer post, reply or like.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Ban',
        style: 'destructive',
        onPress: () =>
          ban(author)
            .then(() => Alert.alert('Banned', `${name} can no longer post.`))
            .catch((x) => Alert.alert("Couldn't ban", msg(x))),
      },
    ]);

  const like = () =>
    need(async () => {
      const on = !data.liked;
      setData({
        ...data,
        liked: on,
        post: { ...p, like_count: p.like_count + (on ? 1 : -1) },
      });
      try {
        await setLike(p.id, on);
        onChanged();
      } catch {
        load();
      }
    });

  const send = () =>
    need(async () => {
      if (!reply.trim()) return;
      setBusy(true);
      try {
        await addReply(p.id, reply);
        setReply('');
        onChanged();
        await load();
      } catch (x) {
        Alert.alert("Couldn't send", msg(x));
      }
      setBusy(false);
    });

  return (
    <View>
      <View style={st.meta}>
        <Avatar name={p.display_name} />
        <ThemedText style={{ fontWeight: 700 }}>{p.display_name}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {ago(p.created_at)}
        </ThemedText>
      </View>
      <View style={[st.meta, { marginTop: Spacing.two }]}>
        <Tag text={boardName(p.activity)} />
        {p.spot ? <Tag text={placeName(p.spot)} outline /> : null}
      </View>
      <ThemedText style={st.title}>{p.title}</ThemedText>
      {p.body ? <ThemedText selectable>{p.body}</ThemedText> : null}
      {p.photos?.length ? (
        <View style={{ gap: Spacing.two, marginTop: Spacing.three }}>
          {p.photos.map((ph, i) => (
            <Pressable
              key={ph}
              onPress={() => setViewer(i)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`Photo ${i + 1}, tap to enlarge`}>
              <FitPhoto uri={photoUrl(ph)} radius={12} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {p.video ? (
        <View style={{ marginTop: Spacing.three }}>
          <PostVideo path={p.video} />
        </View>
      ) : null}
      {viewer !== null && p.photos?.length ? <PhotoViewer photos={p.photos} start={viewer} onClose={() => setViewer(null)} /> : null}

      <View style={st.tools}>
        <Pressable
          onPress={like}
          style={st.likeBtn}
          accessibilityRole="button"
          accessibilityState={{ selected: data.liked }}
          accessibilityLabel="Like">
          <Icon name={data.liked ? 'hand.thumbsup.fill' : 'hand.thumbsup'} size={18} color={data.liked ? C.accent : C.textSecondary} />
          <ThemedText
            style={{
              color: data.liked ? C.accent : C.textSecondary,
              fontWeight: 700,
            }}>
            {p.like_count}
          </ThemedText>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Btn
          title="Report"
          kind="link"
          onPress={() =>
            need(() =>
              setReporting({
                kind: 'post',
                id: p.id,
                author: p.author,
                name: p.display_name,
              }),
            )
          }
        />
        {!mine ? <Btn title="Block" kind="link" onPress={() => doBlock(p.author, p.display_name)} /> : null}
        {mine || admin ? <Btn title="Delete" kind="linkDanger" onPress={() => doDelete('post', p.id)} /> : null}
        {admin && !mine ? <Btn title="Ban" kind="linkDanger" onPress={() => doBan(p.author, p.display_name)} /> : null}
      </View>

      <ThemedText style={[st.h, { marginTop: Spacing.three }]}>
        {data.replies.length ? `${data.replies.length} ${data.replies.length === 1 ? 'reply' : 'replies'}` : 'No replies yet'}
      </ThemedText>
      {data.replies.map((r) => {
        const rn = r.profiles?.display_name ?? 'Someone';
        const rMine = r.author === userId;
        return (
          <View key={r.id} style={st.reply}>
            <View style={st.meta}>
              <Avatar name={rn} size={26} />
              <ThemedText style={{ fontWeight: 700 }}>{rn}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {ago(r.created_at)}
              </ThemedText>
            </View>
            <ThemedText selectable style={{ marginTop: 4 }}>
              {r.body}
            </ThemedText>
            <View style={[st.tools, { marginTop: 0 }]}>
              <View style={{ flex: 1 }} />
              <Btn
                title="Report"
                kind="link"
                onPress={() =>
                  need(() =>
                    setReporting({
                      kind: 'reply',
                      id: r.id,
                      author: r.author,
                      name: rn,
                    }),
                  )
                }
              />
              {!rMine ? <Btn title="Block" kind="link" onPress={() => doBlock(r.author, rn)} /> : null}
              {rMine || admin ? <Btn title="Delete" kind="linkDanger" onPress={() => doDelete('reply', r.id)} /> : null}
            </View>
          </View>
        );
      })}

      <Label>Reply</Label>
      <Field
        value={reply}
        onChangeText={setReply}
        multiline
        maxLength={2000}
        placeholder={userId ? 'Write a reply' : 'Sign in to reply'}
        style={{ minHeight: 90 }}
      />
      <View style={st.actions}>
        <Btn title="Send reply" onPress={send} busy={busy} disabled={!!userId && !reply.trim()} icon="arrowshape.turn.up.left.fill" />
      </View>
    </View>
  );
}

/** Full-screen photos, swipe between them. */
function PhotoViewer({ photos, start, onClose }: { photos: string[]; start: number; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  // Measured outside the Modal: inside it the safe area reads as zero on iPhone.
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={st.viewer}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: start * width, y: 0 }}>
          {photos.map((ph) => (
            <Image key={ph} source={{ uri: photoUrl(ph) }} style={{ width, height }} contentFit="contain" />
          ))}
        </ScrollView>
        <Pressable onPress={onClose} style={[st.viewerX, { top: Math.max(56, insets.top + 8) }]} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close photo">
          <Icon name="xmark" size={20} color="#fff" />
        </Pressable>
        {photos.length > 1 ? (
          <ThemedText type="smallBold" style={[st.viewerHint, { bottom: Math.max(48, insets.bottom + 16) }]}>
            Swipe for more photos
          </ThemedText>
        ) : null}
      </View>
    </Modal>
  );
}

function ReportForm({ target, onCancel, onSent }: { target: Target; onCancel: () => void; onSent: () => void }) {
  const [reason, setReason] = useState<string | null>(null);
  const [more, setMore] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    if (!reason) return setErr('Pick a reason.');
    setBusy(true);
    try {
      await report(target.kind, target.id, (reason + (more.trim() ? `: ${more.trim()}` : '')).slice(0, 300));
      onSent();
    } catch (x) {
      setErr(msg(x));
    }
    setBusy(false);
  };
  return (
    <View>
      <ThemedText style={{ fontWeight: 700, fontSize: 18 }}>Report this {target.kind === 'post' ? 'post' : 'reply'}</ThemedText>
      <ThemedText themeColor="textSecondary" style={{ marginTop: 4 }}>
        What&apos;s wrong with it?
      </ThemedText>
      <View style={[st.wrap, { marginTop: Spacing.three }]}>
        {Reasons.map((r) => (
          <Chip key={r} label={r} on={reason === r} onPress={() => setReason(r)} />
        ))}
      </View>
      <Label>More details (optional)</Label>
      <Field value={more} onChangeText={setMore} maxLength={250} placeholder="Anything we should know" />
      <ErrorText text={err} />
      <View style={st.actions}>
        <Btn title="Send report" onPress={send} busy={busy} icon="flag.fill" />
        <Btn title="Cancel" kind="link" onPress={onCancel} />
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ Admin reports */

export function ReportsBody({ onChanged }: { onChanged: () => void }) {
  const [list, setList] = useState<Report[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => {
    loadReports()
      .then((l) => (setList(l), setErr(null)))
      .catch((x) => setErr(msg(x)));
  }, []);
  useEffect(load, [load]);

  if (err) return <ErrorText text={err} />;
  if (!list) return <ActivityIndicator color={C.accent} />;
  if (!list.length) return <ThemedText themeColor="textSecondary">No open reports. All clear.</ThemedText>;

  return (
    <View style={{ gap: Spacing.three }}>
      {list.map((r) => {
        const kind: 'post' | 'reply' = r.reply_id ? 'reply' : 'post';
        const item = kind === 'post' ? r.posts : r.replies;
        const text = r.posts ? `${r.posts.title}\n${r.posts.body}` : (r.replies?.body ?? '(already deleted)');
        const done = async (remove: boolean) => {
          try {
            if (item) {
              if (remove)
                await deleteItem(kind, item.id, kind === 'post' ? r.posts?.photos : null, kind === 'post' ? r.posts?.video : null);
              else if (item.hidden) await unhide(kind, item.id);
            }
            await closeReport(r.id);
            onChanged();
            load();
          } catch (x) {
            Alert.alert("Couldn't update", msg(x));
          }
        };
        return (
          <View key={r.id} style={st.reply}>
            <ThemedText type="smallBold" style={{ color: C.maybe }}>
              {r.reason} · {ago(r.created_at)}
              {item?.hidden ? ' · hidden' : ''}
            </ThemedText>
            <ThemedText numberOfLines={5} style={{ marginTop: 4 }}>
              {text}
            </ThemedText>
            {r.posts?.photos?.length ? (
              <View style={[st.thumbs, { marginTop: Spacing.two }]}>
                {r.posts.photos.map((ph) => (
                  <Image key={ph} source={{ uri: photoUrl(ph) }} style={st.thumb} contentFit="cover" />
                ))}
              </View>
            ) : null}
            {r.posts?.video ? (
              <View style={{ marginTop: Spacing.two }}>
                <PostVideo path={r.posts.video} radius={10} />
              </View>
            ) : null}
            <View style={st.actions}>
              <Btn small title="Keep" kind="ghost" onPress={() => done(false)} />
              <Btn small title="Remove" kind="danger" onPress={() => done(true)} />
              {item ? (
                <Btn
                  small
                  title="Ban author"
                  kind="danger"
                  onPress={() =>
                    ban(item.author)
                      .then(() => Alert.alert('Banned'))
                      .catch((x) => Alert.alert("Couldn't ban", msg(x)))
                  }
                />
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function Tag({ text, outline }: { text: string; outline?: boolean }) {
  return (
    <View style={[st.tag, outline && st.tagOutline]}>
      <ThemedText type="small" style={{ fontWeight: 600, color: outline ? C.textSecondary : C.text }}>
        {text}
      </ThemedText>
    </View>
  );
}

export const st = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.three,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  agree: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.three,
  },
  section: {
    marginTop: Spacing.five,
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
    gap: Spacing.two,
  },
  h: { fontWeight: 700, fontSize: 17 },
  row: { flexDirection: 'row', alignItems: 'center' },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: 800,
    marginTop: Spacing.three,
    marginBottom: Spacing.two,
  },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: Spacing.three,
  },
  likeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingRight: 12,
  },
  reply: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.border,
    paddingVertical: Spacing.two,
  },
  tag: {
    backgroundColor: C.backgroundSelected,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 1,
  },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  thumbWrap: { width: 76, height: 76 },
  thumb: {
    width: 76,
    height: 76,
    borderRadius: 10,
    backgroundColor: C.backgroundElement,
  },
  thumbX: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: C.backgroundSelected,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPhoto: {
    width: 76,
    height: 76,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: C.accent,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  videoPicked: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.backgroundElement,
  },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerX: {
    position: 'absolute',
    top: 56,
    right: 18,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerHint: {
    position: 'absolute',
    bottom: 48,
    alignSelf: 'center',
    color: '#fff',
    opacity: 0.8,
  },
  tagOutline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: C.border,
  },
});
