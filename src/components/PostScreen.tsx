import { useEffect, useRef } from 'react';
import type { PostDetail } from '../types';
import { openExternally } from '../bridge';
import { formatCount } from '../lib/format';
import { ExternalIcon } from './Icons';
import { LivePostCard } from './LivePostCard';
import { SavedCopyNote } from './SavedCopyNote';

type Props = {
  detail: PostDetail | null;
  loading: boolean;
  error: string | null;
  loadingMore: boolean;
  fallbackId: string;
  onRetry: () => void;
  onLoadMore: () => void;
  onOpenProfile: (handle: string) => void;
  onOpenLink: (url: string) => void;
  onOpenPost: (id: string) => void;
  onNotice: (message: string) => void;
  /** A bundled sample: nothing here has a page of its own on X. */
  sample?: boolean;
};

export function PostScreen({
  detail,
  loading,
  error,
  loadingMore,
  fallbackId,
  onRetry,
  onLoadMore,
  onOpenProfile,
  onOpenLink,
  onOpenPost,
  onNotice,
  sample = false,
}: Props) {
  const openPost = sample ? undefined : onOpenPost;
  const replyList = useRef<HTMLDivElement | null>(null);
  const replyCount = useRef(0);
  const replyTotal = detail?.replies.length ?? 0;

  // A new page lands above the button, i.e. off the bottom of the screen, so
  // bring its first reply into view instead of leaving the view where it was.
  useEffect(() => {
    const previous = replyCount.current;
    replyCount.current = replyTotal;
    if (previous === 0 || replyTotal <= previous) return;
    const first = replyList.current?.children[previous];
    if (first instanceof HTMLElement) first.scrollIntoView({ block: 'start' });
  }, [replyTotal]);

  // Nothing to show and nothing has failed yet: the frame before the request
  // starts, which must not look like a failure.
  if (loading || (!detail && !error)) {
    return (
      <div className="tweet">
        <div className="tweet-head">
          <span className="skeleton skeleton-avatar" />
          <div className="skeleton-stack">
            <span className="skeleton" style={{ width: '38%', height: 12 }} />
            <span className="skeleton" style={{ width: '26%', height: 12 }} />
          </div>
        </div>
        <div className="skeleton-stack" style={{ marginTop: 18 }}>
          <span className="skeleton" style={{ height: 14 }} />
          <span className="skeleton" style={{ height: 14, width: '92%' }} />
          <span className="skeleton" style={{ height: 14, width: '64%' }} />
        </div>
        <p className="tweet-meta">Fetching the post, its media and its replies…</p>
      </div>
    );
  }

  // Without a post there is nothing to show; a post already on screen survives a
  // failed extra page, and the button below reports it.
  if (!detail) {
    return (
      <div className="tweet">
        <h2 className="tweet-title">Could not open that post</h2>
        <p className="tweet-message">{error ?? 'That post could not be read.'}</p>
        <div className="tweet-buttons">
          <button type="button" className="button primary" onClick={onRetry}>
            Try again
          </button>
          <button
            type="button"
            className="button"
            onClick={() => openExternally(`https://x.com/i/status/${fallbackId}`)}
          >
            Open on x.com <ExternalIcon />
          </button>
        </div>
      </div>
    );
  }

  const { post, thread, replies, cursor, fallback } = detail;

  return (
    <>
      {fallback ? (
        <p className="tweet-note tweet-note-inline">
          Plain-text fallback: the public mirror was unreachable, so this post came from X's embed
          endpoint and its media and replies could not be loaded.
        </p>
      ) : null}

      {detail.cached ? <SavedCopyNote /> : null}

      {thread.length > 0 ? (
        <>
          <h2 className="thread-title">Earlier in this thread</h2>
          {thread.map((ancestor) => (
            <LivePostCard
              key={ancestor.id}
              post={ancestor}
              variant="compact"
              onOpenProfile={onOpenProfile}
              onOpenLink={onOpenLink}
              onOpenPost={openPost}
              onNotice={onNotice}
            />
          ))}
        </>
      ) : null}

      <LivePostCard
        post={post}
        onOpenProfile={onOpenProfile}
        onOpenLink={onOpenLink}
        onOpenPost={openPost}
        onNotice={onNotice}
      />

      {replies.length > 0 ? (
        <h2 className="thread-title">{formatCount(post.replies ?? replies.length)} replies</h2>
      ) : null}

      <div ref={replyList}>
        {replies.map((reply) => (
          <LivePostCard
            key={reply.id}
            post={reply}
            variant="compact"
            onOpenProfile={onOpenProfile}
            onOpenLink={onOpenLink}
            onOpenPost={openPost}
            onNotice={onNotice}
          />
        ))}
      </div>

      {cursor ? (
        <button type="button" className="button load-more" disabled={loadingMore} onClick={onLoadMore}>
          {loadingMore ? 'Loading…' : error ? 'Could not load more replies — tap to try again' : 'Show more replies'}
        </button>
      ) : null}

      {!sample && replies.length > 0 && post.replies && post.replies > replies.length ? (
        <p className="reply-progress">
          Showing {formatCount(replies.length)} of {formatCount(post.replies)} replies
        </p>
      ) : null}

      {replies.length === 0 && !fallback ? (
        <p className="empty">No replies came back for this post.</p>
      ) : null}
    </>
  );
}
