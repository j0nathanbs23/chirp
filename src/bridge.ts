/**
 * The native side is optional: in a browser none of this exists and the UI says so.
 */

import type { AppVersion, Author, LivePost, LiveProfile, PostDetail } from './types';

type ChirpBridge = {
  ready?: () => void;
  linkStatus?: () => string;
  openLinkSettings?: () => void;
  openExternally?: (url: string) => void;
  resolvePost?: (id: string, cursor: string, requestId: string) => void;
  resolveProfile?: (handle: string, requestId: string) => void;
  resolveTimeline?: (requestId: string) => void;
  following?: () => string;
  setFollowing?: (json: string) => void;
  mirror?: () => string;
  setMirror?: (value: string) => void;
  share?: (url: string) => void;
  copy?: (text: string) => void;
  version?: () => string;
  exit?: () => void;
};

declare global {
  interface Window {
    ChirpAndroid?: ChirpBridge;
    chirpOpen?: (url: string) => void;
    chirpBack?: () => boolean;
    chirpPost?: (requestId: string, payload: string) => void;
    chirpProfile?: (requestId: string, payload: string) => void;
    chirpTimeline?: (requestId: string, payload: string) => void;
  }
}

export function hasNativeBridge(): boolean {
  return Boolean(window.ChirpAndroid);
}

export type LinkStatus = { x: boolean; twitter: boolean };

/** Which domains Android currently routes to this app. Approval is granted per domain. */
export function linkStatus(): LinkStatus {
  try {
    const status: unknown = JSON.parse(window.ChirpAndroid?.linkStatus?.() ?? 'null');
    const read = (key: keyof LinkStatus) =>
      Boolean(status && typeof status === 'object' && (status as Record<string, unknown>)[key] === true);
    return { x: read('x'), twitter: read('twitter') };
  } catch {
    return { x: false, twitter: false };
  }
}

export function openLinkSettings(): void {
  window.ChirpAndroid?.openLinkSettings?.();
}

export function openExternally(url: string): void {
  window.ChirpAndroid?.openExternally?.(url);
}

export function notifyReady(): void {
  window.ChirpAndroid?.ready?.();
}

export function requestId(): string {
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function resolvePost(id: string, cursor: string, request: string): void {
  window.ChirpAndroid?.resolvePost?.(id, cursor, request);
}

export function resolveProfile(handle: string, request: string): void {
  window.ChirpAndroid?.resolveProfile?.(handle, request);
}

export function resolveTimeline(request: string): void {
  window.ChirpAndroid?.resolveTimeline?.(request);
}

/** The handles the user follows, without an account. */
export function followingHandles(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.ChirpAndroid?.following?.() ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function saveFollowing(handles: string[]): void {
  window.ChirpAndroid?.setFollowing?.(JSON.stringify(handles));
}

export function mirrorBase(): string {
  return window.ChirpAndroid?.mirror?.() ?? '';
}

export function setMirrorBase(value: string): void {
  window.ChirpAndroid?.setMirror?.(value);
}

export function sharePost(url: string): void {
  window.ChirpAndroid?.share?.(url);
}

export function copyLink(url: string): void {
  window.ChirpAndroid?.copy?.(url);
}

export function appVersion(): AppVersion | null {
  try {
    const parsed: unknown = JSON.parse(window.ChirpAndroid?.version?.() ?? 'null');
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Record<string, unknown>;
    return {
      name: typeof record.name === 'string' ? record.name : '',
      code: typeof record.code === 'number' ? record.code : 0,
    };
  } catch {
    return null;
  }
}

export function exitApp(): void {
  window.ChirpAndroid?.exit?.();
}

/* ── payload readers ─────────────────────────────────────── */

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function asBool(value: unknown): boolean {
  return value === true;
}

export function mediaFrom(value: unknown): import('./types').MediaItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const record = asRecord(item);
    const kind = record.kind === 'video' ? 'video' : record.kind === 'photo' ? 'photo' : null;
    const url = asString(record.url);
    if (!kind || !url) return [];
    return [
      {
        kind,
        url,
        poster: asString(record.poster) || undefined,
        alt: asString(record.alt),
        width: asNumber(record.width),
        height: asNumber(record.height),
      },
    ];
  });
}

export function authorFrom(value: unknown): Author {
  const record = asRecord(value);
  return {
    handle: asString(record.handle),
    name: asString(record.name, 'Unknown'),
    bio: asString(record.bio),
    avatar: asString(record.avatar),
    banner: asString(record.banner),
    followers: asNumber(record.followers),
    verified: asBool(record.verified),
  };
}

function repostedByFrom(value: unknown): { handle: string; name: string } | undefined {
  const record = asRecord(value);
  const handle = asString(record.handle);
  if (!handle) return undefined;
  return { handle, name: asString(record.name, handle) };
}

export function postFrom(value: unknown): LivePost | null {
  const record = asRecord(value);
  const id = asString(record.id);
  if (!id) return null;
  const poll = asRecord(record.poll);
  const choices = Array.isArray(poll.choices)
    ? poll.choices.map((choice) => {
        const entry = asRecord(choice);
        return {
          label: asString(entry.label),
          count: asNumber(entry.count) ?? 0,
          percentage: asNumber(entry.percentage) ?? 0,
        };
      })
    : [];

  return {
    id,
    url: asString(record.url, `https://x.com/i/status/${id}`),
    text: asString(record.text),
    timestamp: asNumber(record.timestamp),
    dateLabel: asString(record.dateLabel) || undefined,
    author: authorFrom(record.author),
    repostedBy: repostedByFrom(record.repostedBy),
    media: mediaFrom(record.media),
    poll:
      choices.length > 0
        ? {
            choices,
            totalVotes: asNumber(poll.totalVotes) ?? 0,
            endsAt: asString(poll.endsAt),
            timeLeft: asString(poll.timeLeft),
          }
        : null,
    quote: postFrom(record.quote),
    sensitive: asBool(record.sensitive),
    likes: asNumber(record.likes),
    replies: asNumber(record.replies),
    reposts: asNumber(record.reposts),
    views: asNumber(record.views),
  };
}

function postsFrom(value: unknown): LivePost[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const post = postFrom(item);
    return post ? [post] : [];
  });
}

export function detailFrom(payload: string): PostDetail | null {
  try {
    const record = asRecord(JSON.parse(payload));
    if (record.ok !== true) return null;
    const post = postFrom(record.post);
    if (!post) return null;
    return {
      post,
      thread: postsFrom(record.thread),
      replies: postsFrom(record.replies),
      cursor: asString(record.cursor),
      fallback: asBool(record.fallback),
      cached: asBool(record.cached),
    };
  } catch {
    return null;
  }
}

export function profileFrom(payload: string): LiveProfile | null {
  try {
    const record = asRecord(JSON.parse(payload));
    if (record.ok !== true) return null;
    return {
      account: authorFrom(record.account),
      posts: postsFrom(record.posts),
      cached: asBool(record.cached),
    };
  } catch {
    return null;
  }
}

export function timelineFrom(payload: string): { posts: LivePost[]; cached: boolean } | null {
  try {
    const record = asRecord(JSON.parse(payload));
    if (record.ok !== true) return null;
    return { posts: postsFrom(record.posts), cached: asBool(record.cached) };
  } catch {
    return null;
  }
}

export function errorFrom(payload: string, fallback: string): string {
  try {
    const record = asRecord(JSON.parse(payload));
    return typeof record.error === 'string' && record.error ? record.error : fallback;
  } catch {
    return fallback;
  }
}
