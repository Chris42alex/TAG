import {
  stepBody,
  type GlobalEffect,
  type MapDefinition,
  type MoveInput,
  type PlayerEffects,
  type PlayerInput,
  type Point,
} from '@tag/shared';

/** Inputs a lagging client may catch up on at once. */
const MAX_BURST = 6;
const MAX_QUEUED = 10;
/** After this long without input you still fall, so going quiet cannot keep you in the air. */
const IDLE_TICKS = 10;

/**
 * The server's copy of one player. Clients only send directions; each input moves exactly
 * one step, and a player earns one step per server tick, so sending faster gains nothing.
 */
export class ServerPlayer {
  position: Point;
  velocity = { vx: 0, vy: 0 };
  /** The way the player last moved, which is where a Dash goes. */
  heading = { x: 0, y: 0 };
  /** Highest seq applied. */
  ack = 0;
  private lastReceived = 0;
  private credit = 0;
  private idle = 0;
  private readonly queue: PlayerInput[] = [];

  constructor(readonly id: string, spawn: Point) {
    this.position = { ...spawn };
  }

  /** A returning browser starts counting its inputs again. */
  resetInput(): void {
    this.queue.length = 0;
    this.lastReceived = 0;
    this.ack = 0;
    this.velocity = { vx: 0, vy: 0 };
  }

  receive(input: unknown): void {
    if (typeof input !== 'object' || input === null) return;
    const { seq, x, y } = input as Partial<PlayerInput>;
    if (!Number.isSafeInteger(seq) || seq! <= this.lastReceived) return;
    if (typeof x !== 'number' || typeof y !== 'number') return;
    this.lastReceived = seq!;
    this.queue.push({ seq: seq!, x, y }); // stepBody limits the values
    if (this.queue.length > MAX_QUEUED) this.queue.shift();
  }

  tick(map: MapDefinition, effects?: PlayerEffects, global?: GlobalEffect): void {
    this.credit = Math.min(this.credit + 1, MAX_BURST);
    if (this.queue.length === 0) {
      if (++this.idle > IDLE_TICKS) this.move({ x: 0, y: 0 }, map, effects, global);
      return;
    }
    this.idle = 0;
    while (this.credit >= 1 && this.queue.length > 0) {
      const input = this.queue.shift()!;
      this.move(input, map, effects, global);
      this.ack = input.seq;
      this.credit--;
    }
  }

  private move(input: MoveInput, map: MapDefinition, effects?: PlayerEffects, global?: GlobalEffect): void {
    const { x, y, vx, vy } = stepBody({ ...this.position, ...this.velocity }, input, map, effects, global);
    if (vx !== 0) this.heading = { x: Math.sign(vx), y: 0 };
    this.position = { x, y };
    this.velocity = { vx, vy };
  }
}
