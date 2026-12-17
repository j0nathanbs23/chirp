import { useState } from 'react';
import type { LivePost } from '../types';
import { copyLink, sharePost } from '../bridge';
import { formatCount } from '../lib/format';
import { renderRichText } from '../lib/entities';
import { Avatar, colorsFromHandle } from './Avatar';
import { HeartIcon, RepostIcon, ReplyIcon, VerifiedBadge, ViewIcon } from './Icons';
import { PostMedia } from './PostMedia';

type Props = {
  post: LivePost;
  onOpenProfile: (handle: string) => void;
  onOpenLink: (url: string) => void;
  onOpenPost?: (id: string) => void;
  onNotice?: (message: string) => void;
  variant?: 'full' | 'compact';
};

export function LivePostCard({
  post,
  onOpenProfile,
  onOpenLink,
  onOpenPost,
  onNotice,
  variant = 'full',
}: Props) {
  const [revealed, setRevealed] = useState(false);
  const { author } = post;
  const colors = author.colors ?? colorsFromHandle(author.handle);
  const hidden = Boolean(post.sensitive) && post.media.length > 0 && !revealed;
  const replies = post.replies ?? 0;

  return (
    <article className={variant === 'compact' ? 'post live reply' : 'post live'}>
      <span className="post-avatar" aria-hidden="true">
        <Avatar name={author.name} colors={colors} src={author.avatar} />
      </span>
      <div className="post-main">
        {post.repostedBy ? (
          <p className="post-repost">
            <RepostIcon size={14} />
            {post.repostedBy.name} reposted
          </p>
        ) : null}
        <div className="post-head">
          <button
            type="button"
            className="post-name"
            onClick={() => onOpenProfile(author.handle)}
            aria-label={`Open ${author.name}'s profile`}
          >
            {author.name}
          </button>
          {author.verified ? <VerifiedBadge /> : null}
          <span className="post-handle">@{author.handle}</span>
          {post.dateLabel ? (
            <>
              <span className="post-sep">·</span>
              <span className="post-time">{post.dateLabel}</span>
            </>
          ) : null}
        </div>

        <p className="post-text">{renderRichText(post.text, onOpenLink)}</p>

        {hidden ? (
          <button type="button" className="button sensitive-gate" onClick={() => setRevealed(true)}>
            Media marked sensitive — tap to show
          </button>
        ) : post.media.length > 0 ? (
          <PostMedia media={post.media} />
        ) : null}

        {post.poll ? (
          <div className="poll">
            {post.poll.choices.map((choice) => (
              <div key={choice.label} className="poll-choice">
                <span
                  className="poll-bar"
                  style={{ width: `${Math.max(2, Math.min(100, choice.percentage))}%` }}
                />
                <span className="poll-label">{choice.label}</span>
                <span className="poll-pct">{Math.round(choice.percentage)}%</span>
              </div>
            ))}
            <p className="tweet-meta">
              {formatCount(post.poll.totalVotes)} votes
              {post.poll.timeLeft ? ` · ${post.poll.timeLeft}` : ''}
            </p>
          </div>
        ) : null}

        {post.quote ? (
          <div className="quote">
            <div className="quote-head">
              <Avatar
                name={post.quote.author.name}
                colors={post.quote.author.colors ?? colorsFromHandle(post.quote.author.handle)}
                src={post.quote.author.avatar}
                size={20}
              />
              <span className="quote-name">{post.quote.author.name}</span>
              <span className="post-handle">@{post.quote.author.handle}</span>
              {onOpenPost ? (
                <button
                  type="button"
                  className="quote-open"
                  onClick={() => onOpenPost(post.quote ? post.quote.id : '')}
                >
                  View post
                </button>
              ) : null}
            </div>
            <p className="post-text">{renderRichText(post.quote.text, onOpenLink)}</p>
            {post.quote.media.length > 0 ? <PostMedia media={post.quote.media} /> : null}
          </div>
        ) : null}

        <div className="post-actions">
          {onOpenPost ? (
            <button
              type="button"
              className="action"
              onClick={() => onOpenPost(post.id)}
              aria-label={`Open the ${formatCount(replies)} replies`}
            >
              <ReplyIcon />
              {formatCount(replies)}
            </button>
          ) : (
            <span className="action" aria-label={`${formatCount(replies)} replies`}>
              <ReplyIcon />
              {formatCount(replies)}
            </span>
          )}
          <span className="action" aria-label={`${formatCount(post.reposts ?? 0)} reposts`}>
            <RepostIcon />
            {formatCount(post.reposts ?? 0)}
          </span>
          <span className="action like" aria-label={`${formatCount(post.likes ?? 0)} likes`}>
            <HeartIcon />
            {formatCount(post.likes ?? 0)}
          </span>
          <span className="action" aria-label={`${formatCount(post.views ?? 0)} views`}>
            <ViewIcon />
            {formatCount(post.views ?? 0)}
          </span>
          {post.url ? (
            <>
              <button
                type="button"
                className="action"
                onClick={() => sharePost(post.url ?? '')}
                aria-label="Share this post"
              >
                Share
              </button>
              <button
                type="button"
                className="action"
                onClick={() => {
                  copyLink(post.url ?? '');
                  onNotice?.('Link copied');
                }}
                aria-label="Copy a link to this post"
              >
                Copy
              </button>
            </>
          ) : null}
        </div>
      </div>
    </article>
  );
}
