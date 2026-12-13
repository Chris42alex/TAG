import {
  ARENA_WIDTH,
  BOXES,
  FLOOR_Y,
  isGrounded,
  PATH_BOXES,
  PLAYER_SPEED,
  stepPhysics,
  TICK_SECONDS,
  type Body,
  PLAYER_RADIUS,
  surfaceY,
  TICK_RATE,
  type MapDefinition,
  type MysteryBox,
  distanceBetween,
  type Point,
  type RoomSettings,
} from '@tag/shared';

const distance = distanceBetween;
export type BoxSettings = Pick<RoomSettings, 'mysteryBoxes' | 'boxIntervalMinSec' | 'boxIntervalMaxSec' | 'maxActiveBoxes' | 'boxPlacement'>;

/** When boxes appear, where, and who picks them up. */
export class MysteryBoxManager {
  private readonly boxes = new Map<number, MysteryBox>();
  private nextId = 1;
  private wait: number;
  /** Path boxes only: ticks each one has left. */
  private readonly life = new Map<number, number>();
  /** Path boxes only: each player's wait for the next one, and how long they have run one way. */
  private readonly runs = new Map<string, { wait: number; direction: number; ticks: number }>();

  constructor(
    private readonly map: MapDefinition,
    private readonly settings: BoxSettings,
    private readonly random: () => number = Math.random,
  ) {
    this.wait = this.interval();
  }

  get active(): MysteryBox[] {
    return [...this.boxes.values()];
  }

  /** Random placement: returns a new box when one is due. */
  tick(players: Iterable<Point>): MysteryBox | undefined {
    if (!this.settings.mysteryBoxes || this.settings.boxPlacement !== 'random' || --this.wait > 0) return undefined;
    this.wait = this.interval();
    if (this.boxes.size >= this.settings.maxActiveBoxes) return undefined;
    const spot = this.freeSpot([...players]);
    return spot && this.spawnAt(spot);
  }

  /** Path placement: puts boxes in front of runners, and takes away the ones they dodged. */
  tickPath(runners: ReadonlyMap<string, Body>): { spawned: MysteryBox[]; expired: number[] } {
    const spawned: MysteryBox[] = [];
    const expired: number[] = [];
    if (!this.settings.mysteryBoxes || this.settings.boxPlacement !== 'path') return { spawned, expired };

    for (const [id, ticks] of this.life) {
      if (ticks > 1) {
        this.life.set(id, ticks - 1);
        continue;
      }
      this.life.delete(id);
      this.boxes.delete(id);
      expired.push(id);
    }

    for (const [id, body] of runners) {
      const run = this.runs.get(id) ?? { wait: this.pathWait(), direction: 0, ticks: 0 };
      this.runs.set(id, run);
      run.wait--;
      const direction = isGrounded(body, this.map) ? Math.sign(body.vx) : 0;
      run.ticks = direction !== 0 && direction === run.direction ? run.ticks + 1 : 0;
      run.direction = direction;
      if (run.wait > 0 || run.ticks < PATH_BOXES.runTicks || this.boxes.size >= this.settings.maxActiveBoxes) continue;

      const spot = this.ahead(body, direction);
      // Not where someone else would get it for free, nor on top of another box.
      if ([...runners].some(([other, p]) => other !== id && distance(p, spot) < 90)) continue;
      if (this.active.some((b) => distance(b, spot) < 100)) continue;
      const box = this.spawnAt(spot);
      this.life.set(box.id, PATH_BOXES.lifeSec * TICK_RATE);
      run.wait = this.pathWait();
      spawned.push(box);
    }
    return { spawned, expired };
  }

  spawnAt({ x, y }: Point): MysteryBox {
    const box = { id: this.nextId++, x, y };
    this.boxes.set(box.id, box);
    return box;
  }

  /** Each box goes to the nearest player touching it, and then it is gone. */
  collect(players: ReadonlyMap<string, Point>): { boxId: number; playerId: string }[] {
    const taken: { boxId: number; playerId: string }[] = [];
    for (const box of this.boxes.values()) {
      let best: { id: string; distance: number } | undefined;
      for (const [id, position] of players) {
        const d = distance(box, position);
        if (d <= PLAYER_RADIUS + BOXES.size / 2 && d < (best?.distance ?? Infinity)) best = { id, distance: d };
      }
      if (!best) continue;
      this.boxes.delete(box.id);
      this.life.delete(box.id);
      taken.push({ boxId: box.id, playerId: best.id });
    }
    return taken;
  }

  /** Where running on would take you, following slopes, walls and ledge ends. */
  private ahead(from: Body, direction: number): Point {
    let body = from;
    for (let i = 0; i < PATH_BOXES.aheadTicks; i++) {
      body = stepPhysics(body, { vx: direction * PLAYER_SPEED, jump: false }, TICK_SECONDS, this.map);
    }
    return { x: Math.round(body.x), y: Math.round(body.y) };
  }

  private pathWait(): number {
    const { minSec, maxSec } = PATH_BOXES;
    return Math.round((minSec + this.random() * (maxSec - minSec)) * TICK_RATE);
  }

  private interval(): number {
    const { boxIntervalMinSec: min, boxIntervalMaxSec: max } = this.settings;
    return Math.round((min + this.random() * (max - min)) * TICK_RATE);
  }

  /** Resting on a random ledge or the floor, and not on top of anyone. */
  private freeSpot(players: Point[]): Point | undefined {
    const surfaces = [...this.map.platforms, { x: 0, y: FLOOR_Y, width: ARENA_WIDTH }];
    const margin = BOXES.size / 2;
    for (let attempt = 0; attempt < 50; attempt++) {
      const surface = surfaces[Math.floor(this.random() * surfaces.length)]!;
      const x = Math.round(surface.x + margin + this.random() * (surface.width - margin * 2));
      const spot = { x, y: surfaceY(surface, x) - PLAYER_RADIUS };
      if (players.some((p) => distance(p, spot) < 120)) continue;
      if (this.active.some((b) => distance(b, spot) < 100)) continue;
      return spot;
    }
    return undefined;
  }
}
