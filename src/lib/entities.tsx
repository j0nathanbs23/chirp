import type { ReactNode } from 'react';

const TOKEN = /(https?:\/\/[^\s]+|#[\p{L}\p{N}_]+|@[A-Za-z0-9_]{1,15})/gu;

function hrefFor(token: string): string {
  if (token.startsWith('http')) return token;
  if (token.startsWith('#')) return `https://x.com/hashtag/${encodeURIComponent(token.slice(1))}`;
  return `https://x.com/${token.slice(1)}`;
}

/** Links read better as the bare domain than as a full URL, like X does it. */
function labelFor(token: string): string {
  if (!token.startsWith('http')) return token;
  try {
    return new URL(token).hostname.replace(/^www\./, '');
  } catch {
    return token;
  }
}

/**
 * Each token becomes an anchor, but a handler takes the click: the app routes X
 * links into its own views instead of letting the WebView load x.com.
 */
export function renderRichText(text: string, onOpen?: (url: string) => void): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let key = 0;

  for (const match of text.matchAll(TOKEN)) {
    const token = match[0];
    const index = match.index ?? 0;

    if (index > cursor) nodes.push(text.slice(cursor, index));
    cursor = index + token.length;

    const href = hrefFor(token);
    nodes.push(
      <a
        key={key++}
        className="entity"
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        onClick={
          onOpen
            ? (event) => {
                event.preventDefault();
                onOpen(href);
              }
            : undefined
        }
      >
        {labelFor(token)}
      </a>,
    );
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}
