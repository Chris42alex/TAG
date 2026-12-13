import type { RoomSettings } from './types.ts';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const NICKNAME_MAX_LENGTH = 12;
export const ROOM_CODE_LENGTH = 5;
/** No 0/O or 1/I, so a code can be read aloud without mistakes. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const PLAYER_COLORS: readonly number[] = [
  0x4fd1c5, 0xffd166, 0xef6f9a, 0x8ecae6, 0x9be564, 0xff9f5a, 0xb794f6, 0xf4f1de,
];

export const MATCH_DURATIONS_SEC: readonly number[] = [60, 120, 180, 300];

export const DEFAULT_ROOM_SETTINGS: Readonly<RoomSettings> = {
  maxPlayers: MAX_PLAYERS,
  matchDurationSec: 180,
  map: 'random',
  mysteryBoxes: true,
  abilities: true,
  boxIntervalMinSec: 15,
  boxIntervalMaxSec: 25,
  maxActiveBoxes: 4,
  boxPlacement: 'random',
};
