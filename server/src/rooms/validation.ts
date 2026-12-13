import {
  MAPS,
  MATCH_DURATIONS_SEC,
  MAX_PLAYERS,
  MIN_PLAYERS,
  NICKNAME_MAX_LENGTH,
  type RoomSettings,
} from '@tag/shared';

/** Everything from a client is untrusted: these accept `unknown` and check it. */
export function cleanNickname(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  // Strip control and invisible formatting characters, then collapse spaces.
  const name = value.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  const short = Array.from(name).slice(0, NICKNAME_MAX_LENGTH).join('').trim();
  return short || null;
}

const intBetween = (min: number, max: number) => (v: unknown) =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const isBoolean = (v: unknown) => typeof v === 'boolean';

const RULES: Record<keyof RoomSettings, (value: unknown) => boolean> = {
  maxPlayers: intBetween(MIN_PLAYERS, MAX_PLAYERS),
  matchDurationSec: (v) => MATCH_DURATIONS_SEC.includes(v as number),
  map: (v) => v === 'random' || MAPS.some((m) => m.id === v),
  mysteryBoxes: isBoolean,
  abilities: isBoolean,
  boxIntervalMinSec: intBetween(5, 120),
  boxIntervalMaxSec: intBetween(5, 120),
  maxActiveBoxes: intBetween(1, 8),
  boxPlacement: (v) => v === 'random' || v === 'path',
};

/** Returns the merged settings, or null if any part of the change is invalid. */
export function applySettings(current: RoomSettings, changes: unknown): RoomSettings | null {
  if (typeof changes !== 'object' || changes === null || Array.isArray(changes)) return null;
  for (const [key, value] of Object.entries(changes)) {
    if (!Object.hasOwn(RULES, key) || !RULES[key as keyof RoomSettings](value)) return null;
  }
  const next = { ...current, ...(changes as Partial<RoomSettings>) };
  return next.boxIntervalMinSec <= next.boxIntervalMaxSec ? next : null;
}
