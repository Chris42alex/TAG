import { BOXES, RULES, TICK_RATE, type AvatarId, type LobbyPlayer, type PlayerResult } from '@tag/shared';

interface Stats {
  nickname: string;
  color: number;
  avatar: AvatarId;
  score: number;
  tags: number;
  boxes: number;
  survivedTicks: number;
  /** Ticks towards the next survival award. */
  streak: number;
}

/** Individual scores. Only the server ever changes them. */
export class ScoreManager {
  private readonly stats = new Map<string, Stats>();

  constructor(players: readonly LobbyPlayer[]) {
    for (const { id, nickname, color, avatar } of players) {
      this.stats.set(id, { nickname, color, avatar, score: 0, tags: 0, boxes: 0, survivedTicks: 0, streak: 0 });
    }
  }

  score(id: string): number {
    return this.stats.get(id)?.score ?? 0;
  }

  tagged(taggerId: string, targetId: string): void {
    const tagger = this.stats.get(taggerId);
    const target = this.stats.get(targetId);
    if (tagger) {
      tagger.tags++;
      tagger.score += RULES.pointsPerTag;
    }
    if (target) target.streak = 0;
  }

  escaped(id: string): void {
    const stats = this.stats.get(id);
    if (stats) stats.score += RULES.pointsPerEscape;
  }

  collected(id: string): void {
    const stats = this.stats.get(id);
    if (!stats) return;
    stats.boxes++;
    stats.score += BOXES.points;
  }

  /** One tick of not being IT. */
  survived(id: string): void {
    const stats = this.stats.get(id);
    if (!stats) return;
    stats.survivedTicks++;
    if (++stats.streak < RULES.survivalIntervalSec * TICK_RATE) return;
    stats.streak = 0;
    stats.score += RULES.pointsPerSurvival;
  }

  remove(id: string): void {
    this.stats.delete(id);
  }

  /** Highest score first; ties go to more tags, and share a rank if still level. */
  results(): PlayerResult[] {
    const sorted = [...this.stats].sort(([, a], [, b]) => b.score - a.score || b.tags - a.tags);
    let rank = 0;
    return sorted.map(([id, s], i) => {
      const above = sorted[i - 1]?.[1];
      if (!above || above.score !== s.score || above.tags !== s.tags) rank = i + 1;
      const { nickname, color, avatar, score, tags, boxes } = s;
      return { id, nickname, color, avatar, score, tags, boxes, survivedSec: Math.floor(s.survivedTicks / TICK_RATE), rank };
    });
  }
}
