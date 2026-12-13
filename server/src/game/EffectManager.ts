import {
  EFFECT_CATEGORIES,
  EFFECTS,
  TICK_RATE,
  type EffectType,
  type GlobalEffect,
  type GlobalState,
  type MovementEffect,
  type PlayerEffects,
  type Point,
} from '@tag/shared';

export interface EffectContext {
  playerId: string;
  playerCount: number;
}

const isGlobal = (effect: EffectType): effect is GlobalEffect =>
  effect === 'blackout' || effect === 'gravity' || effect === 'double-trouble';

/** Which effects are running, on whom, and for how long. */
export class EffectManager {
  private readonly players = new Map<string, PlayerEffects>();
  global?: GlobalState;

  constructor(private readonly random: () => number = Math.random) {}

  of(id: string): PlayerEffects | undefined {
    return this.players.get(id);
  }

  /** Picks an effect that makes sense right now. */
  choose({ playerId, playerCount }: EffectContext): EffectType {
    const allowed = (effect: EffectType) => {
      if (effect === 'shield') return !this.players.get(playerId)?.shieldUntil;
      if (!isGlobal(effect)) return true;
      // Two ITs need someone left to chase.
      return !this.global && (effect !== 'double-trouble' || playerCount >= 3);
    };
    const open = EFFECT_CATEGORIES.map((c) => ({ weight: c.weight, effects: c.effects.filter(allowed) })).filter(
      (c) => c.effects.length > 0,
    );
    let roll = this.random() * open.reduce((sum, c) => sum + c.weight, 0);
    const category = open.find((c) => (roll -= c.weight) < 0) ?? open[0]!;
    return category.effects[Math.floor(this.random() * category.effects.length)]!;
  }

  /** Starts a timed effect. Teleport is instant and handled by the match. */
  apply(effect: Exclude<EffectType, 'teleport'>, playerId: string, tick: number, position: Point): void {
    const endTick = tick + EFFECTS[effect].durationSec * TICK_RATE;
    if (isGlobal(effect)) {
      this.global = { type: effect, endTick };
      return;
    }
    const effects = this.players.get(playerId) ?? {};
    if (effect === 'invisible') effects.invisibleUntil = endTick;
    else if (effect === 'shield') effects.shieldUntil = endTick;
    else {
      const anchor = effect === 'trap' ? { x: position.x, y: position.y } : undefined;
      effects.movement = { type: effect satisfies MovementEffect, endTick, ...(anchor && { anchor }) };
    }
    this.players.set(playerId, effects);
  }

  /** The timed part of an ability. Never shortens something already running. */
  boost(kind: 'sprint' | 'invisible', playerId: string, endTick: number): void {
    const effects = this.players.get(playerId) ?? {};
    const key = kind === 'sprint' ? 'sprintUntil' : 'invisibleUntil';
    effects[key] = Math.max(effects[key] ?? 0, endTick);
    this.players.set(playerId, effects);
  }

  breakShield(id: string): void {
    const effects = this.players.get(id);
    if (effects) delete effects.shieldUntil;
  }

  remove(id: string): void {
    this.players.delete(id);
  }

  /** Ends whatever has run out. Returns the global event if it ended on this tick. */
  expire(tick: number): GlobalEffect | undefined {
    for (const effects of this.players.values()) {
      if (effects.movement && effects.movement.endTick <= tick) delete effects.movement;
      if (effects.invisibleUntil && effects.invisibleUntil <= tick) delete effects.invisibleUntil;
      if (effects.shieldUntil && effects.shieldUntil <= tick) delete effects.shieldUntil;
      if (effects.sprintUntil && effects.sprintUntil <= tick) delete effects.sprintUntil;
    }
    if (!this.global || this.global.endTick > tick) return undefined;
    const ended = this.global.type;
    this.global = undefined;
    return ended;
  }
}
