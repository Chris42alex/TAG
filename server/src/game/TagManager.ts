import { distanceBetween, RULES, TICK_RATE, type Point } from '@tag/shared';

export interface Tag {
  taggerId: string;
  targetId: string;
}

export interface TagOutcome {
  tagged: Tag[];
  /** Tags stopped by a shield. */
  blocked: Tag[];
  escaped: string[];
}

const distance = distanceBetween;

/** Who is IT, whether a tag happens, and who has shaken IT off. Judged on server positions only. */
export class TagManager {
  itId: string;
  /** The second IT during Double Trouble. */
  tempId?: string;
  /**
   * Tags happen the moment you touch, with no waiting. The one exception: two players who
   * have just tagged must come apart before the new IT can tag back, or the role would
   * flip between them on every tick while they overlap.
   */
  private readonly touching = new Set<string>();
  /** Players an IT has got close to, with how many ticks they have since been well clear. */
  private readonly chased = new Map<string, number>();

  constructor(itId: string) {
    this.itId = itId;
  }

  get itIds(): string[] {
    return this.tempId ? [this.itId, this.tempId] : [this.itId];
  }

  /** Makes someone the lasting IT. */
  assign(id: string): void {
    this.itId = id;
    if (this.tempId === id) this.tempId = undefined;
    this.chased.clear();
  }

  setTemp(id: string | undefined): void {
    this.tempId = id;
    this.chased.clear();
  }

  tick(positions: ReadonlyMap<string, Point>, isShielded: (id: string) => boolean = () => false): TagOutcome {
    const outcome: TagOutcome = { tagged: [], blocked: [], escaped: [] };

    for (const pair of this.touching) {
      const [a, b] = pair.split(' ').map((id) => positions.get(id));
      if (!a || !b || distance(a, b) > RULES.tagDistance) this.touching.delete(pair);
    }

    for (const taggerId of this.itIds) {
      const from = positions.get(taggerId);
      // A tag earlier in this tick may have moved the role.
      if (!from || !this.itIds.includes(taggerId)) continue;
      let target: { id: string; distance: number } | undefined;
      for (const [id, position] of positions) {
        if (this.itIds.includes(id) || this.touching.has(`${taggerId} ${id}`)) continue;
        const d = distance(from, position);
        if (d <= RULES.tagDistance && d < (target?.distance ?? Infinity)) target = { id, distance: d };
      }
      if (!target) continue;

      const tag = { taggerId, targetId: target.id };
      if (isShielded(target.id)) {
        outcome.blocked.push(tag);
        this.touching.add(`${taggerId} ${target.id}`); // the shield pushes you off once
        continue;
      }
      outcome.tagged.push(tag);
      this.touching.add(`${target.id} ${taggerId}`);
      if (taggerId === this.itId) this.assign(target.id);
      else this.setTemp(target.id);
    }

    this.trackEscapes(positions, outcome.escaped);
    return outcome;
  }

  private trackEscapes(positions: ReadonlyMap<string, Point>, escaped: string[]): void {
    const its = this.itIds.map((id) => positions.get(id)).filter((p) => p !== undefined);
    if (its.length === 0) return;
    for (const [id, position] of positions) {
      if (this.itIds.includes(id)) continue;
      const nearest = Math.min(...its.map((it) => distance(it, position)));
      if (nearest <= RULES.chaseDistance) this.chased.set(id, 0);
      const clearFor = this.chased.get(id);
      if (clearFor === undefined) continue;
      if (nearest < RULES.clearDistance) this.chased.set(id, 0);
      else if (clearFor + 1 < RULES.escapeSec * TICK_RATE) this.chased.set(id, clearFor + 1);
      else {
        this.chased.delete(id);
        escaped.push(id);
      }
    }
  }
}
