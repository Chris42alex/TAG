import {
  deltaX,
  findMap,
  wrapX,
  INTERPOLATION_DELAY_MS,
  sanitizeInput,
  reconcile,
  SnapshotBuffer,
  stepBody,
  TICK_RATE,
  TICK_SECONDS,
  type MatchPlayer,
  type MatchStart,
  type AbilityId,
  type MysteryBox,
  type EffectType,
  type GlobalState,
  type PlayerEffects,
  type MoveInput,
  type PlayerInput,
  type Point,
  type Snapshot,
} from '@tag/shared';
import { lerp, type ArenaEvent, type ArenaSession } from '../game/ArenaSession.ts';
import { socket } from './SocketClient.ts';

/**
 * A live match seen from one browser. Your own player is predicted so controls feel instant
 * and corrected from server snapshots; other players are interpolated between snapshots.
 */
export class GameClient implements ArenaSession {
  readonly mapId: string;
  readonly players: readonly MatchPlayer[];
  private readonly buffer = new SnapshotBuffer();
  private startsAt: number;
  private running = false;
  /** Set once the connection drops: a fresh instance replaces this one on return. */
  private suspended = false;
  private seq = 0;
  private pending: PlayerInput[] = [];
  private previous: Point;
  private current: Point;
  /** Estimated server match time minus local time. */
  private clockOffset: number | null = null;
  private present: Set<string>;
  private away = new Set<string>();
  private scores = new Map<string, number>();
  private events: ArenaEvent[] = [];
  private effects = new Map<string, PlayerEffects>();
  private velocity = { vx: 0, vy: 0 };
  private tick = 0;
  private readyTick = 0;
  readonly ability: AbilityId | undefined;
  readonly boxes = new Map<number, MysteryBox>();
  global: GlobalState | undefined;
  itIds: string[];
  remainingSec: number;

  constructor(
    start: MatchStart,
    readonly selfId: string,
  ) {
    this.mapId = start.mapId;
    this.players = start.players;
    this.startsAt = performance.now() + start.countdownMs;
    this.itIds = start.itIds ?? [start.itId];
    for (const box of start.boxes ?? []) this.boxes.set(box.id, box);
    this.running = start.countdownMs === 0;
    socket.on('disconnect', this.onDisconnect);
    this.ability = start.players.find((p) => p.id === selfId)?.ability;
    socket.on('ability-activated', this.onAbility);
    socket.on('mystery-box-spawned', this.onBoxSpawned);
    socket.on('mystery-box-collected', this.onBoxCollected);
    socket.on('mystery-box-expired', this.onBoxExpired);
    socket.on('effect-activated', this.onEffect);
    socket.on('shield-used', this.onShieldUsed);
    this.remainingSec = start.durationSec;
    socket.on('it-changed', this.onItChanged);
    socket.on('player-tagged', this.onTagged);
    socket.on('timer-updated', this.onTimer);
    const me = start.players.find((p) => p.id === selfId)!;
    this.previous = this.current = { x: me.x, y: me.y };
    this.present = new Set(start.players.map((p) => p.id));
    socket.on('game-started', this.onStarted);
    socket.on('game-state', this.onSnapshot);
  }

  destroy(): void {
    socket.off('game-started', this.onStarted);
    socket.off('game-state', this.onSnapshot);
    socket.off('it-changed', this.onItChanged);
    socket.off('player-tagged', this.onTagged);
    socket.off('timer-updated', this.onTimer);
    socket.off('mystery-box-spawned', this.onBoxSpawned);
    socket.off('mystery-box-collected', this.onBoxCollected);
    socket.off('mystery-box-expired', this.onBoxExpired);
    socket.off('effect-activated', this.onEffect);
    socket.off('shield-used', this.onShieldUsed);
    socket.off('ability-activated', this.onAbility);
    socket.off('disconnect', this.onDisconnect);
  }

  countdownLeft(): number {
    // Hold at 1 ms until the server says go, in case our clock is a little ahead.
    return this.running ? 0 : Math.max(1, this.startsAt - performance.now());
  }

  step(input: MoveInput): void {
    if (!this.running || this.suspended || !socket.connected) return;
    const message = { seq: ++this.seq, ...sanitizeInput(input) };
    this.pending.push(message);
    if (this.pending.length > TICK_RATE * 3) this.pending.shift(); // about 3 seconds
    socket.emit('player-input', message);
    this.previous = this.current;
    const body = stepBody(
      { ...this.current, ...this.velocity },
      message,
      findMap(this.mapId),
      this.effects.get(this.selfId),
      this.global?.type,
    );
    this.current = { x: body.x, y: body.y };
    this.velocity = { vx: body.vx, vy: body.vy };
  }

  selfPosition(alpha: number): Point {
    return lerp(this.previous, this.current, alpha);
  }

  otherPosition(id: string): Point | undefined {
    if (this.clockOffset === null) return undefined;
    return this.buffer.sample(id, performance.now() + this.clockOffset - INTERPOLATION_DELAY_MS);
  }

  isPresent(id: string): boolean {
    return this.present.has(id);
  }

  score(id: string): number {
    return this.scores.get(id) ?? 0;
  }

  takeEvents(): ArenaEvent[] {
    return this.events.splice(0);
  }

  effectsOf(id: string): PlayerEffects | undefined {
    return this.effects.get(id);
  }

  abilityCooldown(): number {
    return this.secondsLeft(this.readyTick);
  }

  useAbility(): void {
    if (this.ability && this.running && socket.connected) socket.emit('use-ability');
  }

  private onAbility = ({ playerId, ability }: { playerId: string; ability: AbilityId }): void => {
    this.events.push({ kind: 'ability', playerId, ability });
  };

  secondsLeft(endTick: number): number {
    return Math.max(0, Math.ceil((endTick - this.tick) * TICK_SECONDS));
  }

  private onItChanged = ({ itIds }: { itIds: string[] }): void => {
    this.itIds = itIds;
  };

  private onTagged = ({ targetId }: { targetId: string }): void => {
    this.events.push({ kind: 'tag', playerId: targetId });
  };

  private onBoxSpawned = (box: MysteryBox): void => {
    this.boxes.set(box.id, box);
  };

  private onBoxCollected = ({ boxId, playerId }: { boxId: number; playerId: string }): void => {
    const box = this.boxes.get(boxId);
    this.boxes.delete(boxId);
    if (box) this.events.push({ kind: 'collected', playerId, x: box.x, y: box.y });
  };

  private onBoxExpired = (boxId: number): void => {
    this.boxes.delete(boxId);
  };

  private onEffect = ({ effect, playerId }: { effect: EffectType; playerId: string }): void => {
    this.events.push({ kind: 'effect', effect, playerId });
  };

  private onShieldUsed = ({ playerId }: { playerId: string }): void => {
    this.events.push({ kind: 'shield-used', playerId });
  };

  private onTimer = ({ remainingSec }: { remainingSec: number }): void => {
    this.remainingSec = remainingSec;
  };

  private onDisconnect = (): void => {
    this.suspended = true;
  };

  isAway(id: string): boolean {
    return this.away.has(id);
  }

  private onStarted = (): void => {
    this.running = true;
  };

  private onSnapshot = (snapshot: Snapshot): void => {
    this.running = true;
    this.buffer.add(snapshot);
    const sample = snapshot.tick * TICK_SECONDS * 1000 - performance.now();
    // Smoothed, so uneven packet arrival does not make other players stutter.
    this.clockOffset = this.clockOffset === null ? sample : this.clockOffset + (sample - this.clockOffset) * 0.1;
    this.present = new Set(snapshot.players.map((p) => p.id));
    this.away = new Set(snapshot.players.filter((p) => p.away).map((p) => p.id));
    this.scores = new Map(snapshot.players.map((p) => [p.id, p.score]));
    this.tick = snapshot.tick;
    this.readyTick = snapshot.players.find((p) => p.id === this.selfId)?.abilityReadyTick ?? 0;
    this.global = snapshot.global;
    this.effects = new Map(snapshot.players.flatMap((p) => (p.effects ? [[p.id, p.effects] as const] : [])));

    const me = snapshot.players.find((p) => p.id === this.selfId);
    if (!me) return;
    const result = reconcile(me, me.ack, this.pending, findMap(this.mapId), me.effects, this.global?.type);
    this.pending = result.pending;
    this.velocity = { vx: result.position.vx, vy: result.position.vy };
    // Shift both ends by the correction so the blend between them stays smooth.
    const dx = deltaX(this.current.x, result.position.x);
    const dy = result.position.y - this.current.y;
    this.previous = { x: wrapX(this.previous.x + dx), y: this.previous.y + dy };
    this.current = { x: result.position.x, y: result.position.y };
  };
}
