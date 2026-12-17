import type { Author, FeedResponse, LivePost, MediaItem, PostDetail, Profile, Tab } from './types';
import { relativeTime } from './lib/format';

// The home timeline ships with the app: X's timeline endpoints refuse requests
// without a logged-in session, so there is nothing to fetch. Links opened from
// other apps are resolved live by the Android layer instead. Both sources are
// the same `LivePost` shape, so one card renders either.

export const profiles: Profile[] = [
  {
    id: 'maya',
    name: 'Maya Okonkwo',
    handle: 'mayabuilds',
    verified: true,
    following: true,
    colors: ['#f97316', '#e11d48'],
    bio: 'Design engineer. Type, motion, and the occasional synthesizer patch.',
    followers: 48_200,
  },
  {
    id: 'dario',
    name: 'Dario Fermi',
    handle: 'dariofermi',
    following: true,
    colors: ['#0ea5e9', '#6366f1'],
    bio: 'Infrastructure. I make the pager stop going off.',
    followers: 12_400,
  },
  {
    id: 'priya',
    name: 'Priya Raman',
    handle: 'priyaraman',
    verified: true,
    colors: ['#a855f7', '#ec4899'],
    bio: 'Product at a small company you have probably never heard of.',
    followers: 31_800,
  },
  {
    id: 'lerp',
    name: 'The Lerp Report',
    handle: 'lerpreport',
    verified: true,
    colors: ['#14b8a6', '#0ea5e9'],
    bio: 'A weekly letter about design systems, shipping, and the mess in between.',
    followers: 74_500,
  },
  {
    id: 'ines',
    name: 'Ines Duarte',
    handle: 'inescodes',
    colors: ['#f59e0b', '#ea580c'],
    bio: 'Machine learning, telescopes, and too many notebooks.',
    followers: 9_870,
  },
  {
    id: 'jonah',
    name: 'Jonah Weber',
    handle: 'jonahbuilds',
    following: true,
    colors: ['#22c55e', '#0d9488'],
    bio: 'Building a tiny SaaS in public. Currently at $612 MRR.',
    followers: 5_310,
  },
  {
    id: 'sam',
    name: 'Sam Ito',
    handle: 'samito',
    following: true,
    colors: ['#64748b', '#334155'],
    bio: 'Photos of ordinary streets. Mostly at 6pm.',
    followers: 21_900,
  },
  {
    id: 'orbit',
    name: 'Orbit Weather',
    handle: 'orbitweather',
    verified: true,
    colors: ['#38bdf8', '#1e3a8a'],
    bio: 'Automated sky reports. Clear nights, good seeing, no small talk.',
    followers: 156_000,
  },
];

const byId = new Map(profiles.map((profile) => [profile.id, profile]));

function authorOf(authorId: string): Author {
  const author = byId.get(authorId);
  if (!author) throw new Error(`Unknown author ${authorId}`);
  return {
    handle: author.handle,
    name: author.name,
    bio: author.bio,
    followers: author.followers,
    verified: author.verified,
    colors: author.colors,
  };
}

/** Same label the Android layer writes, phrased the way a feed reads. */
function labelFor(minutes: number): string {
  return relativeTime(new Date(Date.now() - minutes * 60_000).toISOString());
}

type RawPost = {
  id: string;
  authorId: string;
  minutes: number;
  text: string;
  replies: number;
  reposts: number;
  likes: number;
  views: number;
  media?: { src: string; alt: string }[];
};

const raw: RawPost[] = [
  {
    id: 'p1',
    authorId: 'maya',
    minutes: 6,
    text: 'spent the morning deleting a feature instead of building one. the diff is −840 lines and the product is better. we should do this more often.',
    replies: 24,
    reposts: 118,
    likes: 1_840,
    views: 96_200,
  },
  {
    id: 'p2',
    authorId: 'dario',
    minutes: 22,
    text: 'psa: if your retry loop has no jitter you have built a self-DDoS with extra steps.\n\nadded 200ms of randomness to the nightly sync job and the error rate went from 4% to zero.',
    replies: 12,
    reposts: 64,
    likes: 512,
    views: 38_400,
  },
  {
    id: 'p3',
    authorId: 'priya',
    minutes: 48,
    text: 'we shipped the onboarding rewrite to 10% of signups today.\n\nthe first metric i am watching is not conversion. it is how many people come back on day two.',
    replies: 41,
    reposts: 87,
    likes: 1_260,
    views: 71_900,
  },
  {
    id: 'p4',
    authorId: 'lerp',
    minutes: 80,
    text: 'The Lerp Report #214: what happens when your design system outlives the product it was built for.\n\nThree case studies, one uncomfortable conclusion. https://lerp.report/214',
    replies: 9,
    reposts: 203,
    likes: 940,
    views: 128_000,
  },
  {
    id: 'p5',
    authorId: 'ines',
    minutes: 130,
    text: 'first light from the new backyard scope. 40 minutes of exposure, no filters, straight off the sensor.\n\ni did not expect to get this from a city balcony.',
    replies: 67,
    reposts: 412,
    likes: 8_940,
    views: 402_000,
    media: [
      { src: './media/nebula.jpg', alt: 'A magenta and teal nebula surrounded by dense star fields.' },
    ],
  },
  {
    id: 'p6',
    authorId: 'jonah',
    minutes: 185,
    text: 'day 41 of the indie thing: $612 MRR, 2 support tickets, and one bug that only happens on tuesdays.\n\nhonestly the best job i have had.',
    replies: 38,
    reposts: 22,
    likes: 604,
    views: 29_700,
  },
  {
    id: 'p7',
    authorId: 'sam',
    minutes: 240,
    text: '6pm, the good light lasted about nine minutes. corner of 4th and main.',
    replies: 14,
    reposts: 96,
    likes: 2_310,
    views: 88_100,
    media: [
      { src: './media/city.jpg', alt: 'A brick street corner lit by warm low evening sun with long shadows.' },
    ],
  },
  {
    id: 'p8',
    authorId: 'orbit',
    minutes: 300,
    text: 'Clear skies over the eastern seaboard tonight. Best viewing window for the meteor shower: 01:40–03:10 local. Bring a jacket.',
    replies: 22,
    reposts: 318,
    likes: 1_470,
    views: 214_000,
  },
  {
    id: 'p9',
    authorId: 'maya',
    minutes: 420,
    text: '#tipoftheday optical sizes matter more than weight. your 14px caption does not need the same weight as your 48px headline, even if the brief says "bold".',
    replies: 31,
    reposts: 174,
    likes: 2_880,
    views: 141_000,
  },
  {
    id: 'p10',
    authorId: 'dario',
    minutes: 540,
    text: '@jonahbuilds tuesdays are when the weekly cron and the monthly cron collide. ask me how i know.',
    replies: 6,
    reposts: 3,
    likes: 97,
    views: 8_400,
  },
  {
    id: 'p11',
    authorId: 'priya',
    minutes: 660,
    text: 'unpopular: most "growth" problems are retention problems wearing a costume.',
    replies: 84,
    reposts: 231,
    likes: 3_120,
    views: 189_000,
  },
  {
    id: 'p12',
    authorId: 'sam',
    minutes: 780,
    text: 'shot a roll of film for the first time in two years. forgot how much i missed not being able to check the back of the camera.',
    replies: 11,
    reposts: 42,
    likes: 731,
    views: 33_600,
  },
  {
    id: 'p13',
    authorId: 'ines',
    minutes: 960,
    text: 'the thing nobody tells you about eval sets is that you are not measuring the model. you are measuring the 200 examples you wrote at 11pm in a hurry.',
    replies: 29,
    reposts: 386,
    likes: 4_050,
    views: 232_000,
  },
  {
    id: 'p14',
    authorId: 'lerp',
    minutes: 1_080,
    text: 'New issue tomorrow: the design system that outlived the product.\n\nSubscribe if you like post-mortems. https://lerp.report/subscribe',
    replies: 4,
    reposts: 58,
    likes: 302,
    views: 41_200,
  },
  {
    id: 'p15',
    authorId: 'jonah',
    minutes: 1_260,
    text: 'if you are building in public and nobody replies, keep going. the first 40 posts are just you learning to write.',
    replies: 51,
    reposts: 129,
    likes: 1_680,
    views: 74_800,
  },
  {
    id: 'p16',
    authorId: 'maya',
    minutes: 1_560,
    text: 'rebuilt the settings page as a single vertical rhythm instead of six nested cards. it is 30% shorter and, somehow, people can find things now.',
    replies: 19,
    reposts: 141,
    likes: 2_140,
    views: 118_000,
  },
];

export const posts: LivePost[] = raw.map(({ authorId, minutes, media, ...post }) => {
  const images: MediaItem[] = (media ?? []).map((item) => ({
    kind: 'photo',
    url: item.src,
    alt: item.alt,
  }));
  return {
    ...post,
    dateLabel: labelFor(minutes),
    author: authorOf(authorId),
    media: images,
  };
});

type RawReply = { id: string; authorId: string; minutes: number; text: string; likes: number };

// Only a few posts carry a thread: X's conversation endpoint needs a session, so
// replies ship with the sample instead of being fetched.
const rawReplies: Record<string, RawReply[]> = {
  p1: [
    {
      id: 'r1a',
      authorId: 'dario',
      minutes: 4,
      text: 'the −840 diff is the feature. shipping it is the hard part.',
      likes: 42,
    },
    {
      id: 'r1b',
      authorId: 'priya',
      minutes: 2,
      text: 'we deleted a settings panel last quarter and support tickets went down, not up. nobody missed it.',
      likes: 118,
    },
  ],
  p2: [
    {
      id: 'r2a',
      authorId: 'jonah',
      minutes: 18,
      text: 'adding this to the cron job tonight. the 4am failure emails are not a lifestyle.',
      likes: 21,
    },
    {
      id: 'r2b',
      authorId: 'ines',
      minutes: 12,
      text: 'full jitter or equal jitter? i relitigate this every six months.',
      likes: 9,
    },
    {
      id: 'r2c',
      authorId: 'dario',
      minutes: 8,
      text: 'full jitter. equal jitter is for people with spare capacity.',
      likes: 34,
    },
  ],
  p3: [
    {
      id: 'r3a',
      authorId: 'maya',
      minutes: 40,
      text: 'day-two return is the only onboarding number i trust.',
      likes: 64,
    },
    {
      id: 'r3b',
      authorId: 'lerp',
      minutes: 31,
      text: 'would read a post-mortem of what you had to cut to get it to 10%.',
      likes: 27,
    },
  ],
  p5: [
    {
      id: 'r5a',
      authorId: 'sam',
      minutes: 96,
      text: 'the colour separation at the edges is unreal for a balcony.',
      likes: 51,
    },
    {
      id: 'r5b',
      authorId: 'orbit',
      minutes: 88,
      text: 'seeing was well above average last night. you caught the right window.',
      likes: 143,
    },
  ],
  p6: [
    {
      id: 'r6a',
      authorId: 'dario',
      minutes: 150,
      text: 'the tuesday bug is the monthly job colliding with the weekly one. i will die on this hill.',
      likes: 38,
    },
  ],
  p11: [
    {
      id: 'r11a',
      authorId: 'jonah',
      minutes: 600,
      text: 'most acquisition problems are retention problems with a bigger budget.',
      likes: 96,
    },
    {
      id: 'r11b',
      authorId: 'maya',
      minutes: 540,
      text: 'screenshotting this for the next roadmap meeting.',
      likes: 71,
    },
  ],
};

/** Bundled posts and replies by id, so a bundled post opens like a live one. */
const bundled = new Map<string, LivePost>();
const bundledReplies = new Map<string, LivePost[]>();

for (const post of posts) {
  bundled.set(post.id, post);
}

for (const [postId, thread] of Object.entries(rawReplies)) {
  const replies: LivePost[] = thread.map((reply) => ({
    id: reply.id,
    text: reply.text,
    dateLabel: labelFor(reply.minutes),
    author: authorOf(reply.authorId),
    media: [],
    likes: reply.likes,
  }));
  bundledReplies.set(postId, replies);
  for (const reply of replies) {
    bundled.set(reply.id, reply);
  }
}

/**
 * A bundled post, shaped like a resolved one: its replies come from the sample,
 * and it has no ancestors or cursor because nothing more is fetched.
 */
export function getPostDetail(id: string): PostDetail | null {
  const post = bundled.get(id);
  if (!post) return null;
  return { post, thread: [], replies: bundledReplies.get(post.id) ?? [], cursor: '' };
}

export function findProfile(handle: string): Profile | null {
  const normalized = handle.replace(/^@/, '').trim().toLowerCase();
  return profiles.find((profile) => profile.handle === normalized) ?? null;
}

const followedHandles = new Set(
  profiles.filter((profile) => profile.following).map((profile) => profile.handle),
);

export function getFeed(handle: string, tab: Tab): FeedResponse {
  const profile = handle ? findProfile(handle) : null;

  const list = profile
    ? posts.filter((post) => post.author.handle === profile.handle)
    : tab === 'following'
      ? posts.filter((post) => followedHandles.has(post.author.handle))
      : posts;

  // `posts` is already newest-first, so filtering preserves the order.
  return { profile, tab: profile ? 'all' : tab, posts: list };
}
