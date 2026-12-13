import {
  chooseMap,
  deltaX,
  wrapX,
  findMap,
  stepBody,
  type Body,
  type AbilityId,
  type EffectType,
  type GlobalState,
  type MatchPlayer,
  type MysteryBox,
  type PlayerEffects,
  type MoveInput,
  type Point,
} from '@tag/shared';
import { savedAvatar } from '../ui/AvatarPicker.ts';

/** What the arena scene needs to know, whether it is a networked match or solo practice. */
export interface ArenaSession {
  readonly mapId: string;
  readonly selfId: string;
  readonly players: readonly MatchPlayer[];
  /** Milliseconds until movement is allowed; 0 once the match is running. */
  countdownLeft(): number;
  /** Advances your own player by one simulation step. */
  step(input: MoveInput): void;
  /** Your position, `alpha` (0..1) of the way from the previous step to the latest. */
  selfPosition(alpha: number): Point;
  otherPosition(id: string): Point | undefined;
  isPresent(id: string): boolean;
  /** Their connection is down; they are out of play until they return. */
  isAway(id: string): boolean;
  /** Who is IT: empty in practice, two during Double Trouble. */
  readonly itIds: readonly string[];
  readonly boxes: ReadonlyMap<number, MysteryBox>;
  readonly global: GlobalState | undefined;
  effectsOf(id: string): PlayerEffects | undefined;
  /** Seconds until the server tick at which something ends. */
  secondsLeft(endTick: number): number;
  /** Seconds left; undefined in practice. */
  readonly remainingSec: number | undefined;
  score(id: string): number;
  /** Things that happened since the last call, for one-off animations and messages. */
  takeEvents(): ArenaEvent[];
  /** Your ability; undefined in practice or when abilities are off. */
  readonly ability: AbilityId | undefined;
  /** Seconds until you can use it; 0 when ready. */
  abilityCooldown(): number;
  useAbility(): void;
}

export type ArenaEvent =
  | { kind: 'tag'; playerId: string }
  | { kind: 'collected'; playerId: string; x: number; y: number }
  | { kind: 'effect'; playerId: string; effect: EffectType }
  | { kind: 'shield-used'; playerId: string }
  | { kind: 'ability'; playerId: string; ability: AbilityId };

/** Blends two positions, going across an edge when that is the short way. */
export const lerp = (a: Point, b: Point, t: number): Point => ({
  x: wrapX(a.x + deltaX(a.x, b.x) * t),
  y: a.y + (b.y - a.y) * t,
});

export class PracticeSession implements ArenaSession {
  /** A different arena each visit, to try them all. */
  private readonly map = chooseMap('random');
  readonly mapId = this.map.id;
  readonly selfId = 'you';
  readonly players: MatchPlayer[] = [
    { id: 'you', nickname: 'Practice', color: 0x4fd1c5, avatar: savedAvatar(), ...this.map.spawnPoints[0]! },
  ];
  private previous: Point = { ...this.map.spawnPoints[0]! };
  private current: Body = { ...this.map.spawnPoints[0]!, vx: 0, vy: 0 };

  readonly itIds: string[] = [];
  readonly boxes = new Map<number, MysteryBox>();
  readonly global = undefined;
  effectsOf = () => undefined;
  secondsLeft = () => 0;
  readonly remainingSec = undefined;
  score = () => 0;
  takeEvents = () => [];
  readonly ability = undefined;
  abilityCooldown = () => 0;
  useAbility = () => {};
  countdownLeft = () => 0;
  otherPosition = () => undefined;
  isPresent = () => true;
  isAway = () => false;

  step(input: MoveInput): void {
    this.previous = this.current;
    this.current = stepBody(this.current, input, findMap(this.mapId));
  }

  selfPosition(alpha: number): Point {
    return lerp(this.previous, this.current, alpha);
  }
}
