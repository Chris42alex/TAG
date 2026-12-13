import { ARENA_WIDTH, FLOOR_Y, GRAVITY, JUMP_SPEED, MAX_FALL_SPEED, PLAYER_RADIUS } from './constants.ts';
import type { Ledge, MapDefinition, Point } from './maps/types.ts';

/** What the player is pressing. `x` runs (-1..1) and a negative `y` jumps. */
export interface MoveInput {
  x: number;
  y: number;
}

/** A moving player: position (centre) and velocity. */
export interface Body extends Point {
  vx: number;
  vy: number;
}

export const wantsJump = (input: MoveInput) => input.y < -0.5;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Keeps each axis within -1..1. Bad values (NaN, Infinity) count as no input. */
export function sanitizeInput({ x, y }: MoveInput): MoveInput {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: 0, y: 0 };
  return { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
}

/** The sides are open: leaving one brings you in at the other. */
export const wrapX = (x: number) => ((x % ARENA_WIDTH) + ARENA_WIDTH) % ARENA_WIDTH;

/** The shortest way from one x to another, which may be across an edge. */
export const deltaX = (from: number, to: number) => wrapX(to - from + ARENA_WIDTH / 2) - ARENA_WIDTH / 2;

export const distanceBetween = (a: Point, b: Point) => Math.hypot(deltaX(a.x, b.x), a.y - b.y);

/** Height of a ledge's top at `x`; level beyond its ends. */
export const surfaceY = (ledge: Pick<Ledge, 'x' | 'y' | 'width' | 'rise'>, x: number) =>
  ledge.y + (ledge.rise ?? 0) * clamp((x - ledge.x) / ledge.width, 0, 1);

/** The most the ground can rise or fall under you in one step and still be walked. */
const MAX_STEP = 14;

/**
 * `x` as this ledge sees it, if at least half of you is over it. Near an edge you can be
 * standing on a ledge that starts at the other side.
 */
function over(ledge: Ledge, x: number): number | undefined {
  return [x, x - ARENA_WIDTH, x + ARENA_WIDTH].find(
    (at) => at + PLAYER_RADIUS / 2 > ledge.x && at - PLAYER_RADIUS / 2 < ledge.x + ledge.width,
  );
}

/** The ledge's top where you are, or undefined if you are not over it. */
const topAt = (ledge: Ledge, x: number) => {
  const at = over(ledge, x);
  return at === undefined ? undefined : surfaceY(ledge, at);
};

/** Its top at the nearest point to `x`, over it or not. */
const nearestTop = (ledge: Ledge, x: number) =>
  topAt(ledge, x) ?? surfaceY(ledge, ledge.x + ledge.width / 2 + deltaX(ledge.x + ledge.width / 2, x));

/** True when the body is inside the ledge itself, too deep to have stepped up onto it. */
function inside(ledge: Ledge, x: number, y: number): boolean {
  const top = topAt(ledge, x);
  return top !== undefined && y + PLAYER_RADIUS > top + MAX_STEP && y - PLAYER_RADIUS < top + ledge.height;
}

/** Running into the end or the underside of a ledge stops you there. */
const blocked = (map: MapDefinition, from: Point, x: number) =>
  map.platforms.some((p) => inside(p, x, from.y) && !inside(p, from.x, from.y));

/** The ledge under a player's feet, if they are on one. */
export function ledgeUnder({ x, y }: Point, map: MapDefinition): Ledge | undefined {
  return map.platforms.find((p) => {
    const top = topAt(p, x);
    return top !== undefined && Math.abs(y + PLAYER_RADIUS - top) < 1;
  });
}

/** True when standing on the floor or on a ledge. */
export function isGrounded(body: Body, map: MapDefinition): boolean {
  if (body.vy < 0) return false;
  if (body.y + PLAYER_RADIUS >= FLOOR_Y - 1) return true;
  return !!ledgeUnder(body, map);
}

export interface Motion {
  /** Horizontal speed for this step, in pixels per second. */
  vx: number;
  jump: boolean;
  gravityScale?: number;
}

/**
 * Advances one player by dt seconds. Pure: the client and server get the same answer.
 * Ledges are solid: you can only leave one by jumping or running off its end.
 */
export function stepPhysics(body: Body, { vx, jump, gravityScale = 1 }: Motion, dt: number, map: MapDefinition): Body {
  const jumping = jump && isGrounded(body, map);
  let vy = jumping ? -JUMP_SPEED : Math.min(body.vy + GRAVITY * gravityScale * dt, MAX_FALL_SPEED);
  let x = wrapX(body.x + vx * dt);
  if (blocked(map, body, x)) {
    x = body.x;
    vx = 0;
  }
  let y = body.y + vy * dt;

  if (vy >= 0) {
    const feet = body.y + PLAYER_RADIUS;
    // Walking follows the ground: up and down slopes, and from one piece onto the next.
    const walking = !jumping && body.vy === 0 && isGrounded(body, map);
    let top: number = FLOOR_Y;
    let stepped = false;
    for (const p of map.platforms) {
      const surface = topAt(p, x);
      if (surface === undefined || surface >= top) continue;
      const step = walking && Math.abs(surface - feet) <= MAX_STEP;
      // Otherwise, land if the feet cross the top, or only just miss the end of it.
      const crossed = feet <= nearestTop(p, body.x) + 0.5 && y + PLAYER_RADIUS >= surface;
      const clipped = topAt(p, body.x) === undefined && feet > surface && feet - surface <= MAX_STEP;
      if (step || crossed || clipped) {
        top = surface;
        stepped = step || clipped;
      }
    }
    if (stepped || y + PLAYER_RADIUS >= top) {
      y = top - PLAYER_RADIUS;
      vy = 0;
    }
  } else {
    // Rising: bump your head on the underside of anything in the way.
    for (const p of map.platforms) {
      const surface = topAt(p, x);
      if (surface === undefined) continue;
      const underside = surface + p.height;
      if (body.y - PLAYER_RADIUS >= nearestTop(p, body.x) + p.height - 0.5 && y - PLAYER_RADIUS < underside) {
        y = underside + PLAYER_RADIUS;
        vy = 0;
      }
    }
  }
  if (y < PLAYER_RADIUS) {
    y = PLAYER_RADIUS;
    vy = 0;
  }
  return { x, y, vx, vy };
}

/** A burst sideways. It follows a slope you are on and stops at anything solid. */
export function dash(from: Point, direction: number, distance: number, map: MapDefinition): Point {
  let { x, y } = from;
  let ledge = ledgeUnder(from, map);
  for (let moved = 0; moved < distance; moved += 6) {
    const next = wrapX(x + direction * Math.min(6, distance - moved));
    if (blocked(map, { x, y }, next)) break;
    const top = ledge && topAt(ledge, next);
    x = next;
    if (top !== undefined) y = top - PLAYER_RADIUS;
    else ledge = ledgeUnder({ x, y }, map);
  }
  return { x, y };
}
