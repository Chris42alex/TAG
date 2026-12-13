import { ABILITY_TUNING } from './abilities.ts';
import { PLAYER_SPEED, TICK_SECONDS } from './constants.ts';
import type { MapDefinition, Point } from './maps/types.ts';
import { deltaX, sanitizeInput, stepPhysics, wantsJump, type Body, type MoveInput } from './movement.ts';

/** Effects that change how you move. You can only have one: a new one replaces it. */
export type MovementEffect = 'speed' | 'slow' | 'freeze' | 'trap' | 'reverse';
export type PersonalEffect = MovementEffect | 'invisible' | 'shield' | 'teleport';
/** Events for the whole arena. Only one runs at a time. */
export type GlobalEffect = 'blackout' | 'gravity' | 'double-trouble';
export type EffectType = PersonalEffect | GlobalEffect;

export const EFFECTS: Record<EffectType, { name: string; durationSec: number }> = {
  speed: { name: 'Speed Boost', durationSec: 8 },
  invisible: { name: 'Invisibility', durationSec: 6 },
  shield: { name: 'Shield', durationSec: 12 },
  teleport: { name: 'Teleport', durationSec: 0 },
  reverse: { name: 'Reverse World', durationSec: 8 },
  freeze: { name: 'Freeze', durationSec: 3 },
  slow: { name: 'Slow', durationSec: 6 },
  trap: { name: 'Trap', durationSec: 4 },
  blackout: { name: 'Blackout', durationSec: 10 },
  gravity: { name: 'Gravity Shift', durationSec: 8 },
  'double-trouble': { name: 'Double Trouble', durationSec: 15 },
};

/** A category is picked by weight, then one of its effects at random. */
export const EFFECT_CATEGORIES: readonly { weight: number; effects: readonly EffectType[] }[] = [
  { weight: 40, effects: ['speed', 'invisible', 'shield', 'teleport'] },
  { weight: 30, effects: ['reverse', 'freeze', 'slow'] },
  { weight: 20, effects: ['blackout', 'gravity', 'double-trouble'] },
  { weight: 10, effects: ['trap'] },
];

export const BOXES = {
  size: 36,
  points: 20,
  speedFactor: 1.5,
  slowFactor: 0.5,
  /** A trapped player can only move this far from where they were caught. */
  trapRadius: 50,
  /** How quickly you change speed during Gravity Shift (0..1 per step). Lower is floatier. */
  floatResponse: 0.1,
  /** Fraction of normal gravity during Gravity Shift. */
  floatGravity: 0.45,
  blackoutRadius: 150,
} as const;

export interface PlayerEffects {
  movement?: { type: MovementEffect; endTick: number; anchor?: Point };
  invisibleUntil?: number;
  shieldUntil?: number;
  /** From the Sprint ability. A Slow or Speed Boost takes priority over it. */
  sprintUntil?: number;
}

export interface GlobalState {
  type: GlobalEffect;
  endTick: number;
}

export function stepBody(
  body: Body,
  input: MoveInput,
  map: MapDefinition,
  effects: PlayerEffects = {},
  global?: GlobalEffect,
): Body {
  const movement = effects.movement;
  let { x, y } = sanitizeInput(input);
  if (movement?.type === 'freeze') [x, y] = [0, 0];
  if (movement?.type === 'trap') y = 0; // no jumping out of it
  // Only left and right swap: turning jump upside down as well would be baffling.
  if (movement?.type === 'reverse') x = -x;
  const factor =
    movement?.type === 'speed'
      ? BOXES.speedFactor
      : movement?.type === 'slow'
        ? BOXES.slowFactor
        : effects.sprintUntil
          ? ABILITY_TUNING.sprintFactor
          : 1;

  const floating = global === 'gravity';
  let vx = x * PLAYER_SPEED * factor;
  if (floating) vx = body.vx + (vx - body.vx) * BOXES.floatResponse;

  const anchor = movement?.type === 'trap' ? movement.anchor : undefined;
  if (anchor) {
    // Limited before moving, so that on a slope you stay on its surface.
    const wanted = deltaX(anchor.x, body.x + vx * TICK_SECONDS);
    const allowed = Math.min(Math.max(wanted, -BOXES.trapRadius), BOXES.trapRadius);
    vx = deltaX(body.x, anchor.x + allowed) / TICK_SECONDS;
  }

  const next = stepPhysics(
    body,
    { vx, jump: wantsJump({ x, y }), gravityScale: floating ? BOXES.floatGravity : 1 },
    TICK_SECONDS,
    map,
  );
  return next;
}
