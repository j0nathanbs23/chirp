import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { findProfile, getFeed, getPostDetail } from './data';
import {
  appVersion,
  detailFrom,
  errorFrom,
  followingHandles,
  hasNativeBridge,
  mirrorBase,
  notifyReady,
  openExternally,
  profileFrom,
  requestId as newRequestId,
  resolvePost,
  resolveProfile,
  resolveTimeline,
  saveFollowing,
  setMirrorBase,
  timelineFrom,
} from './bridge';
import { isXUrl, parseTwitterUrl } from './lib/links';
import { onMediaViewerRequest } from './lib/mediaViewer';
import type { AppVersion, LivePost, LiveProfile, MediaItem, PostDetail, Tab } from './types';
import { PostScreen } from './components/PostScreen';
import { ProfileHeader } from './components/ProfileHeader';
import { ProfileScreen } from './components/ProfileScreen';
import { MediaViewer } from './components/MediaViewer';
import { SettingsSheet } from './components/SettingsSheet';
import { LivePostCard } from './components/LivePostCard';
import { SavedCopyNote } from './components/SavedCopyNote';
import { BackIcon, BirdMark, GearIcon, SearchIcon } from './components/Icons';

type Screen =
  | { kind: 'post'; id: string }
  | { kind: 'profile'; handle: string; bundled: boolean };

const STORAGE_KEY = 'chirp-view';

function isScreen(value: unknown): value is Screen {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (record.kind === 'post') return typeof record.id === 'string';
  if (record.kind === 'profile') return typeof record.handle === 'string';
  return false;
}

export default function App() {
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [viewer, setViewer] = useState<MediaItem | null>(null);
  const [stack, setStack] = useState<Screen[]>([]);

  const [detail, setDetail] = useState<PostDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [moreLoading, setMoreLoading] = useState(false);

  const [liveProfile, setLiveProfile] = useState<LiveProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [liveFeed, setLiveFeed] = useState<LivePost[] | null>(null);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedCached, setFeedCached] = useState(false);

  const [following, setFollowing] = useState<string[]>(() => followingHandles());
  const [mirror, setMirror] = useState(() => mirrorBase());
  const inApp = hasNativeBridge();
  const version: AppVersion | null = useMemo(() => appVersion(), []);

  const postRequest = useRef('');
  const profileRequest = useRef('');
  const feedRequest = useRef('');
  const appending = useRef(false);
  const firstPersist = useRef(true);
  const scrollFor = useRef(new Map<string, number>());
  const restoredFor = useRef('');

  const current = stack.length > 0 ? stack[stack.length - 1] : null;
  /** One key per screen, so each one remembers its own scroll offset. */
  const screenKey = current
    ? current.kind === 'post'
      ? `post:${current.id}`
      : `profile:${current.handle}`
    : 'home';

  const loadPost = useCallback((id: string, cursor: string, append: boolean) => {
    appending.current = append;
    const request = newRequestId();
    postRequest.current = request;
    if (append) {
      setMoreLoading(true);
    } else {
      setDetailLoading(true);
      setDetail(null);
    }
    setDetailError(null);
    resolvePost(id, cursor, request);
  }, []);

  const loadProfile = useCallback((handle: string) => {
    const request = newRequestId();
    profileRequest.current = request;
    setProfileLoading(true);
    setLiveProfile(null);
    setProfileError(null);
    resolveProfile(handle, request);
  }, []);

  const loadTimeline = useCallback(() => {
    const request = newRequestId();
    feedRequest.current = request;
    setFeedLoading(true);
    setFeedError(null);
    setFeedCached(false);
    resolveTimeline(request);
  }, []);

  // A tapped photo or video in any card opens over the reader.
  useEffect(() => onMediaViewerRequest(setViewer), []);

  /* ── native callbacks ───────────────────────────────────── */

  useEffect(() => {
    window.chirpPost = (request, payload) => {
      if (postRequest.current !== request) return;
      setDetailLoading(false);
      setMoreLoading(false);
      const next = detailFrom(payload);
      if (!next) {
        // With a post already on screen this only marks the extra page as failed;
        // the screen keeps the post and offers the button again.
        setDetailError(errorFrom(payload, 'That post could not be read.'));
        return;
      }
      setDetail((previous) =>
        previous && appending.current
          ? { ...previous, replies: [...previous.replies, ...next.replies], cursor: next.cursor }
          : next,
      );
    };

    window.chirpProfile = (request, payload) => {
      if (profileRequest.current !== request) return;
      setProfileLoading(false);
      const next = profileFrom(payload);
      if (!next) {
        setProfileError(errorFrom(payload, 'That profile could not be read.'));
        return;
      }
      setLiveProfile(next);
    };

    window.chirpTimeline = (request, payload) => {
      if (feedRequest.current !== request) return;
      setFeedLoading(false);
      const next = timelineFrom(payload);
      if (!next) {
        setFeedError(errorFrom(payload, 'The timeline could not be loaded.'));
        return;
      }
      setLiveFeed(next.posts);
      setFeedCached(next.cached);
    };

    return () => {
      delete window.chirpPost;
      delete window.chirpProfile;
      delete window.chirpTimeline;
    };
  }, []);

  /* ── navigation ─────────────────────────────────────────── */

  const goHome = useCallback(() => {
    setStack([]);
    setQuery('');
  }, []);

  const goBack = useCallback(() => setStack((previous) => previous.slice(0, -1)), []);

  const openProfile = useCallback((handle: string) => {
    const bundled = findProfile(handle);
    const clean = bundled ? bundled.handle : handle.replace(/^@/, '').toLowerCase();
    setQuery(handle);
    setStack((previous) => [
      ...previous,
      { kind: 'profile', handle: clean, bundled: Boolean(bundled) },
    ]);
  }, []);

  const openPost = useCallback(
    (id: string) =>
      setStack((previous) => {
        // Tapping the post you are already reading should not stack it twice.
        const top = previous[previous.length - 1];
        if (top && top.kind === 'post' && top.id === id) return previous;
        return [...previous, { kind: 'post', id }];
      }),
    [],
  );

  /** A link inside the reader: push, so back returns to the post you left. */
  const openLink = useCallback(
    (url: string) => {
      const target = parseTwitterUrl(url);
      if (target.kind === 'tweet') {
        openPost(target.id);
        return;
      }
      if (target.kind === 'profile') {
        openProfile(target.handle);
        return;
      }
      if (isXUrl(url)) {
        setNotice(`Chirp opens post and profile links. ${target.path} is something else on X.`);
        return;
      }
      openExternally(url);
    },
    [openPost, openProfile],
  );

  /** A link from another app: it becomes the whole stack, so back is the timeline. */
  const openIncoming = useCallback(
    (url: string) => {
      const target = parseTwitterUrl(url);
      if (target.kind === 'tweet') {
        setStack([{ kind: 'post', id: target.id }]);
        return;
      }
      if (target.kind === 'profile') {
        const bundled = findProfile(target.handle);
        setStack([
          {
            kind: 'profile',
            handle: bundled ? bundled.handle : target.handle,
            bundled: Boolean(bundled),
          },
        ]);
        return;
      }
      if (isXUrl(url)) {
        setNotice(`Chirp opens post and profile links. ${target.path} is something else on X.`);
        return;
      }
      openExternally(url);
    },
    [],
  );

  useEffect(() => {
    window.chirpOpen = (url: string) => {
      setSettingsOpen(false);
      openIncoming(url);
    };
    notifyReady();
    return () => {
      delete window.chirpOpen;
    };
  }, [openIncoming]);

  /** Back is the page's stack first; native finishes the activity when this says no. */
  useEffect(() => {
    window.chirpBack = () => {
      // An attachment floating over the reader closes before the screen behind it moves.
      if (viewer) {
        setViewer(null);
        return true;
      }
      if (stack.length === 0) return false;
      setStack((previous) => previous.slice(0, -1));
      return true;
    };
    return () => {
      delete window.chirpBack;
    };
  }, [stack.length, viewer]);

  /* ── loading the current screen ─────────────────────────── */

  useEffect(() => {
    if (!current) return;
    if (current.kind === 'post') {
      // Bundled posts are already in memory; only live ones are fetched.
      if (!getPostDetail(current.id)) loadPost(current.id, '', false);
    } else if (current.kind === 'profile' && !current.bundled) {
      loadProfile(current.handle);
    }
  }, [current, loadPost, loadProfile]);

  useEffect(() => {
    if (tab !== 'following' || liveFeed !== null || feedLoading || feedError) return;
    if (following.length === 0) return;
    loadTimeline();
  }, [tab, liveFeed, feedLoading, feedError, following, loadTimeline]);

  /* ── keeping each screen's place ────────────────────────── */

  // Layout effects, so the listener is gone before the browser reports the scroll
  // clamp the incoming screen causes: otherwise the screen you left saves 0.
  useLayoutEffect(() => {
    const key = screenKey;
    const remember = () => scrollFor.current.set(key, window.scrollY);
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [screenKey]);

  // Runs after every render, so a screen is put back where it was as soon as it is
  // tall enough to hold the offset; live posts and profiles arrive after it opens.
  useLayoutEffect(() => {
    if (restoredFor.current === screenKey) return;
    const target = scrollFor.current.get(screenKey) ?? 0;
    if (target > 0 && document.documentElement.scrollHeight - window.innerHeight < target) return;
    window.scrollTo(0, target);
    restoredFor.current = screenKey;
  });

  /* ── restoring the last view ────────────────────────────── */

  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
      if (saved && typeof saved === 'object') {
        const record = saved as Record<string, unknown>;
        if (Array.isArray(record.stack)) {
          const restored = record.stack.filter(isScreen);
          if (restored.length > 0) setStack(restored);
        }
        if (record.tab === 'following') setTab('following');
      }
    } catch {
      // A corrupt saved view starts at the timeline instead.
    }
  }, []);

  useEffect(() => {
    if (firstPersist.current) {
      firstPersist.current = false;
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ stack, tab }));
    } catch {
      // Storage can be full or disabled; losing the position is not fatal.
    }
  }, [stack, tab]);

  /* ── editing what the app reads ─────────────────────────── */

  const updateFollowing = useCallback((handles: string[]) => {
    saveFollowing(handles);
    setFollowing(handles);
    setLiveFeed(null);
    setFeedError(null);
    setFeedLoading(false);
    setFeedCached(false);
  }, []);

  const updateMirror = useCallback((value: string) => {
    setMirrorBase(value);
    setMirror(mirrorBase());
  }, []);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const text = query.trim();
    if (!text) {
      goHome();
      return;
    }

    // The field takes whatever arrives from elsewhere too: a post link, a status
    // id, or a bare handle.
    const target = parseTwitterUrl(text);
    if (target.kind === 'tweet') {
      setStack([{ kind: 'post', id: target.id }]);
      return;
    }
    if (/^\d{1,25}$/.test(text)) {
      setStack([{ kind: 'post', id: text }]);
      return;
    }

    const handle = target.kind === 'profile' ? target.handle : text.replace(/^@/, '').toLowerCase();
    const bundled = findProfile(handle);
    setStack([{ kind: 'profile', handle: bundled ? bundled.handle : handle, bundled: Boolean(bundled) }]);
  };

  /* ── render ─────────────────────────────────────────────── */

  const bundledHandle = current?.kind === 'profile' && current.bundled ? current.handle : '';
  const feed = useMemo(() => getFeed(bundledHandle, tab), [bundledHandle, tab]);
  /** A bundled post needs no request; a live one is resolved by the Android layer. */
  const bundledDetail = useMemo(
    () => (current?.kind === 'post' ? getPostDetail(current.id) : null),
    [current],
  );

  return (
    <>
      <header className="appbar">
        {stack.length > 0 ? (
          <button type="button" className="icon-button" onClick={goBack} aria-label="Back">
            <BackIcon />
          </button>
        ) : (
          <span className="brand" aria-label="Chirp">
            <BirdMark />
          </span>
        )}

        <form className="search" onSubmit={submitSearch} role="search">
          <SearchIcon />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search a profile or paste a post link"
            aria-label="Search a profile or paste a post link"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </form>

        <button
          type="button"
          className="icon-button"
          onClick={() => setSettingsOpen(true)}
          aria-label="Settings"
        >
          <GearIcon />
        </button>
      </header>

      {notice ? (
        <div className="notice" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      ) : null}

      <main className="column">
        {current?.kind === 'post' ? (
          <PostScreen
            detail={bundledDetail ?? detail}
            loading={!bundledDetail && detailLoading}
            error={bundledDetail ? null : detailError}
            loadingMore={moreLoading}
            fallbackId={current.id}
            onRetry={() => loadPost(current.id, '', false)}
            onLoadMore={() => {
              if (bundledDetail || !detail?.cursor) return;
              loadPost(current.id, detail.cursor, true);
            }}
            // A bundled sample has no page of its own, so its replies stay inline.
            sample={Boolean(bundledDetail)}
            onOpenProfile={openProfile}
            onOpenLink={openLink}
            onOpenPost={openPost}
            onNotice={setNotice}
          />
        ) : null}

        {current?.kind === 'profile' && current.bundled ? (
          <>
            {feed.profile ? <ProfileHeader profile={feed.profile} /> : null}
            {feed.posts.map((post) => (
              <LivePostCard
                key={post.id}
                post={post}
                onOpenProfile={openProfile}
                onOpenLink={openLink}
                onOpenPost={openPost}
                onNotice={setNotice}
              />
            ))}
          </>
        ) : null}

        {current?.kind === 'profile' && !current.bundled ? (
          <ProfileScreen
            handle={current.handle}
            live={liveProfile}
            loading={profileLoading}
            error={profileError}
            onRetry={() => loadProfile(current.handle)}
            onOpenProfile={openProfile}
            onOpenLink={openLink}
            onOpenPost={openPost}
            onNotice={setNotice}
          />
        ) : null}

        {!current ? (
          <>
            <div className="tabs" role="tablist" aria-label="Timeline">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'all'}
                className={tab === 'all' ? 'tab active' : 'tab'}
                onClick={() => setTab('all')}
              >
                For you
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'following'}
                className={tab === 'following' ? 'tab active' : 'tab'}
                onClick={() => setTab('following')}
              >
                Following
              </button>
            </div>

            {tab === 'following' ? (
              <>
                {following.length === 0 ? (
                  <div className="feed-empty">
                    <p className="empty">
                      No accounts yet. Add a few handles in settings and their posts show up here,
                      newest first, with no ads and no login.
                    </p>
                    <button
                      type="button"
                      className="button primary"
                      onClick={() => setSettingsOpen(true)}
                    >
                      Add accounts
                    </button>
                  </div>
                ) : null}

                {following.length > 0 ? (
                  <div className="feed-controls">
                    <span>{following.length} accounts</span>
                    <button
                      type="button"
                      className="button small"
                      onClick={loadTimeline}
                      disabled={feedLoading}
                    >
                      {feedLoading ? 'Refreshing…' : 'Refresh'}
                    </button>
                  </div>
                ) : null}

                {feedCached ? <SavedCopyNote /> : null}

                {feedError ? (
                  <div className="tweet">
                    <h2 className="tweet-title">Could not load your timeline</h2>
                    <p className="tweet-message">{feedError}</p>
                    <div className="tweet-buttons">
                      <button type="button" className="button primary" onClick={loadTimeline}>
                        Try again
                      </button>
                    </div>
                  </div>
                ) : null}

                {!feedError && feedLoading && liveFeed === null ? (
                  <p className="feed-note">Reading {following.length} accounts…</p>
                ) : null}

                {liveFeed?.map((post) => (
                  <LivePostCard
                    key={post.id}
                    post={post}
                    onOpenProfile={openProfile}
                    onOpenLink={openLink}
                    onOpenPost={openPost}
                    onNotice={setNotice}
                  />
                ))}

                {liveFeed && liveFeed.length === 0 && !feedLoading ? (
                  <p className="empty">Those accounts have no posts the mirror can show.</p>
                ) : null}
              </>
            ) : (
              <>
                {feed.posts.map((post) => (
                  <LivePostCard
                    key={post.id}
                    post={post}
                    onOpenProfile={openProfile}
                    onOpenLink={openLink}
                    onOpenPost={openPost}
                    onNotice={setNotice}
                  />
                ))}
                {feed.posts.length > 0 ? (
                  <p className="feed-end">
                    Bundled sample timeline. Add accounts under Following to read real posts.
                  </p>
                ) : (
                  <p className="empty">Nothing here yet. Try another profile from the search field.</p>
                )}
              </>
            )}
          </>
        ) : null}
      </main>

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        following={following}
        onFollowingChange={updateFollowing}
        mirror={mirror}
        onMirrorChange={updateMirror}
        version={version}
        inApp={inApp}
      />

      {viewer ? <MediaViewer item={viewer} onClose={() => setViewer(null)} /> : null}
    </>
  );
}
