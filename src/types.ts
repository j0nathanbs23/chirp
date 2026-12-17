export type Tab = 'all' | 'following';

/** A bundled sample account: the home timeline ships with the app. */
export type Profile = {
  id: string;
  name: string;
  handle: string;
  verified?: boolean;
  following?: boolean;
  colors: [string, string];
  bio: string;
  followers: number;
};

export type FeedResponse = {
  profile: Profile | null;
  tab: Tab;
  posts: LivePost[];
};

/* ── posts, whether bundled or resolved by the Android layer ─ */

export type MediaItem = {
  kind: 'photo' | 'video';
  url: string;
  poster?: string;
  alt?: string;
  /** Intrinsic size, used to reserve the box before the image loads. */
  width?: number;
  height?: number;
};

export type PollChoice = {
  label: string;
  count: number;
  percentage: number;
};

export type Poll = {
  choices: PollChoice[];
  totalVotes: number;
  endsAt: string;
  timeLeft: string;
};

export type Author = {
  handle: string;
  name: string;
  bio?: string;
  avatar?: string;
  banner?: string;
  followers?: number;
  verified?: boolean;
  /** Gradient for bundled accounts, which have no avatar image. */
  colors?: [string, string];
};

/** A post as the mirror describes it: the one shape used everywhere. */
export type LivePost = {
  id: string;
  /** Absent for bundled samples, which have no page on X to open or share. */
  url?: string;
  text: string;
  timestamp?: number;
  dateLabel?: string;
  author: Author;
  /** Set when a followed account reposted this rather than writing it. */
  repostedBy?: { handle: string; name: string };
  media: MediaItem[];
  poll?: Poll | null;
  quote?: LivePost | null;
  sensitive?: boolean;
  likes?: number;
  replies?: number;
  reposts?: number;
  views?: number;
};

/** One opened post: its ancestors, the first page of replies, and the next cursor. */
export type PostDetail = {
  post: LivePost;
  thread: LivePost[];
  replies: LivePost[];
  cursor: string;
  fallback?: boolean;
  /** The payload came from the mirror's disk cache because the mirror was unreachable. */
  cached?: boolean;
};

export type LiveProfile = {
  account: Author;
  posts: LivePost[];
  cached?: boolean;
};

export type AppVersion = {
  name: string;
  code: number;
};
