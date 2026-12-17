export type LinkTarget =
  | { kind: 'tweet'; id: string }
  | { kind: 'profile'; handle: string }
  | { kind: 'other'; path: string };

const X_HOSTS = new Set([
  'x.com',
  'www.x.com',
  'mobile.x.com',
  'twitter.com',
  'www.twitter.com',
  'mobile.twitter.com',
]);

const RESERVED = new Set([
  'i',
  'home',
  'explore',
  'search',
  'settings',
  'messages',
  'notifications',
  'compose',
  'login',
  'signup',
  'intent',
  'share',
  'hashtag',
]);

/** True when the URL points at an X host, even if it is not a post or a profile. */
export function isXUrl(input: string): boolean {
  try {
    return X_HOSTS.has(new URL(input.trim()).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Turns any x.com / twitter.com URL into the thing this reader can show.
 * Accepts full URLs and bare paths so the native layer can just hand over the
 * intent string.
 */
export function parseTwitterUrl(input: string): LinkTarget {
  const raw = input.trim();
  let url: URL;

  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://x.com${raw.startsWith('/') ? '' : '/'}${raw}`);
  } catch {
    return { kind: 'other', path: raw };
  }

  if (!X_HOSTS.has(url.hostname.toLowerCase())) return { kind: 'other', path: url.pathname };

  const segments = url.pathname.split('/').filter(Boolean);

  // /user/status/123, /i/status/123, /i/web/status/123
  const statusIndex = segments.indexOf('status');
  if (statusIndex > 0 && segments[statusIndex + 1]) {
    const id = segments[statusIndex + 1].replace(/\D/g, '');
    if (id) return { kind: 'tweet', id };
  }

  const first = segments[0]?.toLowerCase();
  if (segments.length === 1 && first && !RESERVED.has(first) && /^[a-z0-9_]{1,15}$/.test(first)) {
    return { kind: 'profile', handle: first };
  }

  return { kind: 'other', path: url.pathname + url.search };
}
