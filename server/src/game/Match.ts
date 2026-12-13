import {
  TICK_RATE,
  TICK_SECONDS,
  TICKS_PER_SNAPSHOT,
  RULES,
  ABILITIES,
  ABILITY_TUNING,
  dash,
  distanceBetween,
  type AbilityId,
  type EffectType,
  type MysteryBox,
  type LobbyPlayer,
  type MapDefinition,
  type MatchStart,
  type PlayerResult,
  type Point,
  type Snapshot,
} from '@tag/shared';
import { EffectManager } from './EffectManager.ts';
import { ServerPlayer } from './MovementManager.ts';
import { MysteryBoxManager, type BoxSettings } from './MysteryBoxManager.ts';
import { ScoreManager } from './ScoreManager.ts';
import { TagManager } from './TagManager.ts';

const TICK_MS = TICK_SECONDS * 1000;
const round = (value: number) => Math.round(value * 100) / 100;
const pick = <T>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]!;

export interface MatchEvents {
  started(): void;
  snapshot(snapshot: Snapshot): void;
  tagged(taggerId: string, targetId: string): void;
  itChanged(itIds: string[]): void;
  boxSpawned(box: MysteryBox): void;
  boxCollected(boxId: number, playerId: string): void;
  boxExpired(boxId: number): void;
  effect(effect: EffectType, playerId: string): void;
  shieldUsed(playerId: string): void;
  abilityUsed(playerId: string, ability: AbilityId): void;
  timer(remainingSec: number): void;
  finished(results: PlayerResult[]): void;
}

export interface MatchOptions {
  countdownMs: number;
  durationSec: number;
  boxes: BoxSettings;
  abilities: boolean;
}

/** One running match: countdown, then a fixed-rate simulation until time runs out. */
export class Match {
  private readonly players = new Map<string, ServerPlayer>();
  private readonly scores: ScoreManager;
  private readonly tags: TagManager;
  readonly effects = new EffectManager();
  readonly boxes: MysteryBoxManager;
  private readonly abilities = new Map<string, AbilityId>();
  /** Tick at which each player's ability is ready again. */
  private readonly readyAt = new Map<string, number>();
  /** Players whose connection is down. */
  private readonly away = new Set<string>();
  private beginsAt = 0;
  private countdown?: NodeJS.Timeout;
  private loop?: NodeJS.Timeout;
  private tickCount = 0;
  private running = false;
  readonly start: MatchStart;

  constructor(
    lobby: readonly LobbyPlayer[],
    private readonly map: MapDefinition,
    { countdownMs, durationSec, boxes, abilities }: MatchOptions,
    private readonly events: MatchEvents,
  ) {
    const spawns = shuffle(map.spawnPoints);
    const players = lobby.map((p, i) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      avatar: p.avatar,
      ...(abilities && { ability: p.ability }),
      ...spawns[i]!,
    }));
    if (abilities) for (const p of lobby) this.abilities.set(p.id, p.ability);
    for (const p of players) this.players.set(p.id, new ServerPlayer(p.id, p));
    this.scores = new ScoreManager(lobby);
    this.boxes = new MysteryBoxManager(map, boxes);
    for (const p of lobby) if (!p.connected) this.away.add(p.id);
    this.tags = new TagManager(pick(players.filter((p) => !this.away.has(p.id))).id);
    this.start = { mapId: map.id, countdownMs, durationSec, players, itId: this.tags.itId };
  }

  begin(): void {
    this.beginsAt = performance.now() + this.start.countdownMs;
    this.countdown = setTimeout(() => this.run(), this.start.countdownMs);
  }

  input(id: string, input: unknown): void {
    if (this.running) this.players.get(id)?.receive(input);
  }

  /** The client only asks; whether it happens, and what it does, is decided here. */
  useAbility(id: string): void {
    const player = this.players.get(id);
    const ability = this.abilities.get(id);
    if (!this.running || !player || !ability) return;
    if (this.tickCount < (this.readyAt.get(id) ?? 0)) return;

    if (ability === 'dash') {
      const stuck = this.effects.of(id)?.movement?.type;
      const { x, y } = player.heading;
      // Not while held in place, and not before you have moved at all (no cooldown is spent).
      if (stuck === 'freeze' || stuck === 'trap' || (x === 0 && y === 0)) return;
      player.position = dash(player.position, x, ABILITY_TUNING.dashDistance, this.map);
    } else {
      const [kind, seconds] =
        ability === 'sprint'
          ? (['sprint', ABILITY_TUNING.sprintSec] as const)
          : (['invisible', ABILITY_TUNING.vanishSec] as const);
      this.effects.boost(kind, id, this.tickCount + seconds * TICK_RATE);
    }

    this.readyAt.set(id, this.tickCount + ABILITIES[ability].cooldownSec * TICK_RATE);
    this.events.abilityUsed(id, ability);
  }

  player(id: string): ServerPlayer | undefined {
    return this.players.get(id);
  }

  remove(id: string): void {
    this.players.delete(id);
    this.scores.remove(id);
    this.effects.remove(id);
    this.away.delete(id);
    this.releaseIt(id);
  }

  setAway(id: string, away: boolean): void {
    const player = this.players.get(id);
    if (!player) return;
    if (away) {
      this.away.add(id);
      player.resetInput();
      this.releaseIt(id);
    } else {
      this.away.delete(id);
      // If IT could not be handed on because nobody was here, the first one back takes it.
      if (this.away.has(this.tags.itId)) this.releaseIt(this.tags.itId);
    }
  }

  /** What a returning browser needs to rebuild the arena. */
  resume(id: string): MatchStart | undefined {
    const player = this.players.get(id);
    if (!player) return undefined;
    player.resetInput();
    const countdownMs = this.running ? 0 : Math.max(1, Math.round(this.beginsAt - performance.now()));
    return {
      ...this.start,
      countdownMs,
      durationSec: Math.ceil(this.start.durationSec - this.tickCount / TICK_RATE),
      players: this.start.players
        .filter((p) => this.players.has(p.id))
        .map((p) => ({ ...p, ...this.players.get(p.id)!.position })),
      itId: this.tags.itId,
      itIds: this.tags.itIds,
      boxes: this.boxes.active,
    };
  }

  private get presentIds(): string[] {
    return [...this.players.keys()].filter((id) => !this.away.has(id));
  }

  /** IT must be someone who is here to play it. */
  private releaseIt(id: string): void {
    if (!this.tags.itIds.includes(id)) return;
    if (this.tags.tempId === id) {
      this.tags.setTemp(undefined);
    } else {
      const others = this.presentIds.filter((other) => other !== id);
      // The second IT, if there is one, takes over before a random player does.
      const next = this.tags.tempId ?? (others.length > 0 ? pick(others) : undefined);
      if (!next) return;
      this.tags.assign(next);
    }
    this.events.itChanged(this.tags.itIds);
  }

  stop(): void {
    this.running = false;
    clearTimeout(this.countdown);
    clearInterval(this.loop);
  }

  private run(): void {
    this.running = true;
    this.events.started();
    this.events.timer(this.start.durationSec);
    // Timers are imprecise (about 15 ms on Windows), so poll often and count ticks by the clock.
    let previous = performance.now();
    let owed = 0;
    this.loop = setInterval(() => {
      const now = performance.now();
      owed = Math.min(owed + now - previous, 250); // after a stall, do not replay more than this
      previous = now;
      for (; owed >= TICK_MS && this.running; owed -= TICK_MS) this.tick();
    }, 8);
  }

  private tick(): void {
    this.tickCount++;
    if (this.effects.expire(this.tickCount) === 'double-trouble') {
      this.tags.setTemp(undefined);
      this.events.itChanged(this.tags.itIds);
    }

    const positions = new Map<string, Point>();
    for (const player of this.players.values()) {
      player.tick(this.map, this.effects.of(player.id), this.effects.global?.type);
      // Away players cannot be tagged or collect anything.
      if (!this.away.has(player.id)) positions.set(player.id, player.position);
    }

    for (const { boxId, playerId } of this.boxes.collect(positions)) {
      this.scores.collected(playerId);
      this.events.boxCollected(boxId, playerId);
      this.activate(this.effects.choose({ playerId, playerCount: this.presentIds.length }), playerId);
      positions.set(playerId, this.players.get(playerId)!.position);
    }
    const box = this.boxes.tick(positions.values());
    if (box) this.events.boxSpawned(box);
    const runners = new Map(
      [...positions].map(([id, position]) => [id, { ...position, ...this.players.get(id)!.velocity }]),
    );
    const { spawned, expired } = this.boxes.tickPath(runners);
    for (const id of expired) this.events.boxExpired(id);
    for (const pathBox of spawned) this.events.boxSpawned(pathBox);

    const { tagged, blocked, escaped } = this.tags.tick(positions, (id) => !!this.effects.of(id)?.shieldUntil);
    for (const id of escaped) this.scores.escaped(id);
    for (const { targetId } of blocked) {
      this.effects.breakShield(targetId);
      this.events.shieldUsed(targetId);
    }
    for (const { taggerId, targetId } of tagged) {
      this.scores.tagged(taggerId, targetId);
      this.events.tagged(taggerId, targetId);
      this.events.itChanged(this.tags.itIds);
    }
    for (const id of this.presentIds) if (!this.tags.itIds.includes(id)) this.scores.survived(id);

    const remaining = this.start.durationSec * TICK_RATE - this.tickCount;
    const done = remaining <= 0;
    if (done || this.tickCount % TICKS_PER_SNAPSHOT === 0) this.sendSnapshot();
    if (remaining % TICK_RATE === 0) this.events.timer(remaining / TICK_RATE);
    if (!done) return;
    this.stop();
    this.events.finished(this.scores.results());
  }

  /** Public so tests can trigger any effect without relying on chance. */
  activate(effect: EffectType, playerId: string): void {
    const player = this.players.get(playerId);
    if (!player) return;
    if (effect === 'teleport') {
      this.teleport(player);
    } else {
      this.effects.apply(effect, playerId, this.tickCount, player.position);
      if (effect === 'double-trouble') {
        const others = this.presentIds.filter((id) => !this.tags.itIds.includes(id));
        if (others.length > 0) this.tags.setTemp(pick(others));
        this.events.itChanged(this.tags.itIds);
      }
    }
    this.events.effect(effect, playerId);
  }

  /** To a spawn point, preferably away from whoever is IT. */
  private teleport(player: ServerPlayer): void {
    const its = this.tags.itIds.filter((id) => id !== player.id).map((id) => this.players.get(id)!.position);
    const safe = this.map.spawnPoints.filter((s) =>
      its.every((it) => distanceBetween(it, s) > RULES.clearDistance),
    );
    player.position = { ...pick(safe.length > 0 ? safe : this.map.spawnPoints) };
    player.velocity = { vx: 0, vy: 0 };
  }

  private sendSnapshot(): void {
    const global = this.effects.global;
    this.events.snapshot({
      tick: this.tickCount,
      ...(global && { global }),
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        x: round(p.position.x),
        y: round(p.position.y),
        ack: p.ack,
        score: this.scores.score(p.id),
        ...(this.away.has(p.id) && { away: true }),
        ...(p.velocity.vx !== 0 && { vx: round(p.velocity.vx) }),
        ...(p.velocity.vy !== 0 && { vy: round(p.velocity.vy) }),
        ...(this.effects.of(p.id) && { effects: this.effects.of(p.id) }),
        ...((this.readyAt.get(p.id) ?? 0) > this.tickCount && { abilityReadyTick: this.readyAt.get(p.id) }),
      })),
    });
  }
}

function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}
