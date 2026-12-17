import type { Profile } from '../types';
import { formatCount } from '../lib/format';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './Icons';

export function ProfileHeader({ profile }: { profile: Profile }) {
  return (
    <section className="profile-head">
      <div
        className="profile-banner"
        style={{ background: `linear-gradient(120deg, ${profile.colors[0]}, ${profile.colors[1]})` }}
      />
      <div className="profile-body">
        <div className="profile-avatar">
          <Avatar name={profile.name} colors={profile.colors} size={72} />
        </div>
        <h1 className="profile-name">
          {profile.name}
          {profile.verified ? <VerifiedBadge size={17} /> : null}
        </h1>
        <p className="profile-handle">@{profile.handle}</p>
        <p className="profile-bio">{profile.bio}</p>
        <p className="profile-meta">
          <strong>{formatCount(profile.followers)}</strong> followers
        </p>
      </div>
    </section>
  );
}
