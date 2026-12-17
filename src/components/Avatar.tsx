import { useState } from 'react';

type AvatarProps = {
  name: string;
  colors: [string, string];
  size?: number;
  src?: string;
};

export function Avatar({ name, colors, size = 44, src }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <img
        className="avatar avatar-img"
        src={src}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        style={{ width: size, height: size }}
        onError={() => setFailed(true)}
      />
    );
  }

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.36),
        background: `linear-gradient(135deg, ${colors[0]}, ${colors[1]})`,
      }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

/** Stable gradient for people who only arrive with a handle (resolved links). */
export function colorsFromHandle(handle: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < handle.length; index += 1) {
    hash = (hash * 31 + handle.charCodeAt(index)) % 360;
  }
  const hue = hash;
  return [`hsl(${hue} 62% 52%)`, `hsl(${(hue + 42) % 360} 58% 42%)`];
}
