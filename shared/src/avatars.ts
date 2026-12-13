export type AvatarId = 'sprout' | 'fox' | 'frog' | 'bot' | 'cat' | 'ghost';

/** Looks only: every character plays the same. Your colour is still given by the room. */
export const AVATARS: Record<AvatarId, { name: string }> = {
  sprout: { name: 'Sprout' },
  fox: { name: 'Fox' },
  frog: { name: 'Frog' },
  bot: { name: 'Bot' },
  cat: { name: 'Cat' },
  ghost: { name: 'Ghost' },
};

export const DEFAULT_AVATAR: AvatarId = 'sprout';
export const isAvatarId = (value: unknown): value is AvatarId =>
  typeof value === 'string' && Object.hasOwn(AVATARS, value);
