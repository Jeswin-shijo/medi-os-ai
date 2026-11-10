import React from 'react';
import { getAvatar } from '../../mock/avatars';

/** Initial tiles on the dark ground: a family tint with its light text shade (each pair is at least 4.5:1). */
const INITIAL_COLORS: { bg: string; fg: string }[] = [
  { bg: 'var(--blue-light)', fg: 'var(--blue-text)' },
  { bg: 'var(--purple-light)', fg: 'var(--purple-dark)' },
  { bg: 'var(--cyan-light)', fg: 'var(--cyan-lab)' },
  { bg: 'var(--green-light)', fg: 'var(--green-dark)' },
  { bg: 'var(--orange-light)', fg: 'var(--orange-dark)' },
  { bg: 'color-mix(in srgb, var(--pink-accent) 15%, var(--bg-card))', fg: 'var(--pink-accent)' },
  { bg: 'var(--purple-light)', fg: 'var(--blue-text)' }
];

const colorFor = (name: string) => {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return INITIAL_COLORS[hash % INITIAL_COLORS.length];
};

interface AvatarProps {
  name: string;
  size?: number;
  /** Explicit image URL; defaults to the demo portrait for `name`. */
  src?: string;
  /** Force the coloured-initial style even when a photo exists. */
  initialsOnly?: boolean;
  color?: string;
  radius?: string;
  style?: React.CSSProperties;
}

export const Avatar: React.FC<AvatarProps> = ({ name, size = 40, src, initialsOnly, color, radius = '50%', style }) => {
  const url = initialsOnly ? undefined : src ?? getAvatar(name, size * 2);
  const base: React.CSSProperties = {
    width: size,
    height: size,
    borderRadius: radius,
    flexShrink: 0,
    ...style,
  };

  if (url) {
    return <img src={url} alt={name} style={{ ...base, objectFit: 'cover', backgroundColor: 'var(--bg-hover)' }} />;
  }

  const initial = name.replace(/^Dr\.?\s+/, '').charAt(0).toUpperCase();
  // An explicit `color` is a vivid fill, so its initial stays white.
  const tone = color ? { bg: color, fg: 'var(--text-white)' } : colorFor(name);
  return (
    <span
      aria-label={name}
      style={{
        ...base,
        backgroundColor: tone.bg,
        color: tone.fg,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: Math.round(size * 0.42),
        fontWeight: 500,
      }}
    >
      {initial}
    </span>
  );
};
