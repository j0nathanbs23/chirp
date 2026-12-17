import type { LiveProfile } from '../types';
import { formatCount } from '../lib/format';
import { Avatar, colorsFromHandle } from './Avatar';
import { VerifiedBadge } from './Icons';
import { LivePostCard } from './LivePostCard';
import { SavedCopyNote } from './SavedCopyNote';

type Props = {
  handle: string;
  live: LiveProfile | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenProfile: (handle: string) => void;
  onOpenLink: (url: string) => void;
  onOpenPost: (id: string) => void;
  onNotice: (message: string) => void;
};

export function ProfileScreen({
  handle,
  live,
  loading,
  error,
  onRetry,
  onOpenProfile,
  onOpenLink,
  onOpenPost,
  onNotice,
}: Props) {
  if (loading) {
    return (
      <div className="tweet">
        <p className="tweet-meta">Fetching @{handle}…</p>
      </div>
    );
  }

  if (error || !live) {
    return (
      <div className="tweet">
        <h2 className="tweet-title">Could not open @{handle}</h2>
        <p className="tweet-message">{error ?? 'That profile could not be read.'}</p>
        <div className="tweet-buttons">
          <button type="button" className="button primary" onClick={onRetry}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  const { account, posts } = live;

  return (
    <>
      {account.banner ? (
        <div className="profile-banner">
          <img src={account.banner} alt="" loading="lazy" decoding="async" />
        </div>
      ) : (
        <div className="profile-banner" />
      )}

      <div className="profile-body">
        <div className="profile-avatar">
          <Avatar
            name={account.name}
            colors={colorsFromHandle(account.handle)}
            src={account.avatar}
            size={72}
          />
        </div>
        <h2 className="profile-name">
          {account.name}
          {account.verified ? <VerifiedBadge /> : null}
        </h2>
        <p className="profile-handle">@{account.handle}</p>
        {account.bio ? <p className="profile-bio">{account.bio}</p> : null}
        {account.followers ? (
          <p className="profile-followers">{formatCount(account.followers)} followers</p>
        ) : null}
      </div>

      {live.cached ? <SavedCopyNote /> : null}

      {posts.length > 0 ? (
        posts.map((post) => (
          <LivePostCard
            key={post.id}
            post={post}
            onOpenProfile={onOpenProfile}
            onOpenLink={onOpenLink}
            onOpenPost={onOpenPost}
            onNotice={onNotice}
          />
        ))
      ) : (
        <p className="empty">This account has no posts the mirror can show.</p>
      )}
    </>
  );
}
