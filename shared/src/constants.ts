/** Values both client and server must agree on. */
export const SERVER_PORT = 3001;
export const ARENA_WIDTH = 1280;
export const ARENA_HEIGHT = 720;

export const PLAYER_RADIUS = 24;
/** Running speed, in pixels per second. */
export const PLAYER_SPEED = 300;
/** Jumps rise about 165 px, enough for ledges 120 px apart. */
export const GRAVITY = 2200;
export const JUMP_SPEED = 820;
export const MAX_FALL_SPEED = 900;
/** Top of the floor that runs along the bottom of every arena. */
export const FLOOR_Y = 690;

/** Simulation steps per second, on the server and in each client's prediction. */
export const TICK_RATE = 30;
export const TICK_SECONDS = 1 / TICK_RATE;
/** Server snapshots are sent every this many ticks (15 per second). */
export const TICKS_PER_SNAPSHOT = 2;
/** Other players are drawn this far in the past, so there is usually a later position to move towards. */
export const INTERPOLATION_DELAY_MS = 120;
export const COUNTDOWN_MS = 3000;
/** How long a dropped player's place is held. */
export const RECONNECT_GRACE_MS = 30_000;

/** Boxes that pop up in a runner's way. */
export const PATH_BOXES = {
  /** How long you must keep running one way first. */
  runTicks: 9,
  /** How far ahead the box appears, as time at running speed: about 130 px. */
  aheadTicks: 13,
  /** Each player is due another one this long after the last, chosen between the two. */
  minSec: 4,
  maxSec: 7,
  /** A box you avoid disappears again. */
  lifeSec: 3,
} as const;

/** Gameplay rules. Change these to tune the game. */
export const RULES = {
  /** Centre to centre: characters touching, plus a small margin. */
  tagDistance: PLAYER_RADIUS * 2 + 6,
  pointsPerTag: 100,
  /** Awarded for each full interval spent not IT. Being tagged restarts the interval. */
  pointsPerSurvival: 10,
  survivalIntervalSec: 10,
  /** Escape: IT came within `chaseDistance`, then you stayed beyond `clearDistance`. */
  pointsPerEscape: 15,
  chaseDistance: 150,
  clearDistance: 300,
  escapeSec: 2,
} as const;
