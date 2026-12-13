import { TICK_SECONDS } from './constants.ts';
import type { MapDefinition, Point } from './maps/types.ts';
import { deltaX, distanceBetween, wrapX, type Body } from './movement.ts';
import { stepBody, type GlobalEffect, type PlayerEffects } from './effects.ts';
import type { PlayerInput, Snapshot } from './types.ts';

/**
 * Client prediction: start from where the server says we are, then re-apply the inputs
 * it has not processed yet. Returns the new position and the still-unprocessed inputs.
 */
export function reconcile(
  server: Point & Partial<Body>,
  ack: number,
  pending: readonly PlayerInput[],
  map: MapDefinition,
  effects?: PlayerEffects,
  global?: GlobalEffect,
): { position: Body; pending: PlayerInput[] } {
  const remaining = pending.filter((input) => input.seq > ack);
  const start: Body = { x: server.x, y: server.y, vx: server.vx ?? 0, vy: server.vy ?? 0 };
  const position = remaining.reduce((body, input) => stepBody(body, input, map, effects, global), start);
  return { position, pending: remaining };
}

/** Holds recent snapshots and reads positions between them. */
export class SnapshotBuffer {
  private readonly frames: { time: number; positions: Map<string, Point> }[] = [];

  add(snapshot: Snapshot): void {
    const time = snapshot.tick * TICK_SECONDS * 1000;
    if (time <= (this.frames.at(-1)?.time ?? -1)) return;
    this.frames.push({ time, positions: new Map(snapshot.players.map((p) => [p.id, { x: p.x, y: p.y }])) });
    if (this.frames.length > 40) this.frames.shift();
  }

  /** Position at a server time, held at the oldest or newest frame outside the known range. */
  sample(id: string, time: number): Point | undefined {
    const next = this.frames.findIndex((f) => f.time >= time);
    if (next === -1) return this.frames.at(-1)?.positions.get(id);
    const after = this.frames[next]!;
    const before = this.frames[next - 1] ?? after;
    const a = before.positions.get(id);
    const b = after.positions.get(id);
    if (!a || !b) return b ?? a;
    // A jump this big is a teleport: snap instead of sliding across the arena.
    if (distanceBetween(a, b) > 150) return time < after.time ? a : b;
    const t = after === before ? 0 : (time - before.time) / (after.time - before.time);
    return { x: wrapX(a.x + deltaX(a.x, b.x) * t), y: a.y + (b.y - a.y) * t };
  }
}
