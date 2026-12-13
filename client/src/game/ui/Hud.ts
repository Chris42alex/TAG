import type Phaser from 'phaser';
import { ARENA_HEIGHT, ARENA_WIDTH, EFFECTS } from '@tag/shared';
import type { ArenaSession } from '../ArenaSession.ts';
import { FONT, RENDER_SCALE } from '../resolution.ts';

const OUTLINE = {
  fontFamily: FONT,
  stroke: '#2b3a75',
  strokeThickness: 6,
  resolution: RENDER_SCALE,
} as const;

/** Timer, who is IT, and the live scores. */
export class Hud {
  private readonly timer: Phaser.GameObjects.Text;
  private readonly role: Phaser.GameObjects.Text;
  private readonly scores: Phaser.GameObjects.Text;
  private readonly status: Phaser.GameObjects.Text;
  private readonly news: Phaser.GameObjects.Text;
  private newsUntil = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly session: ArenaSession,
  ) {
    this.timer = scene.add.text(ARENA_WIDTH / 2, 10, '', { fontSize: '56px', color: '#ffffff', ...OUTLINE });
    this.role = scene.add.text(ARENA_WIDTH / 2, 72, '', { fontSize: '22px', color: '#ffe14d', ...OUTLINE });
    this.scores = scene.add.text(ARENA_WIDTH - 16, 14, '', { fontSize: '18px', color: '#ffffff', align: 'right', ...OUTLINE });
    this.status = scene.add.text(ARENA_WIDTH / 2, ARENA_HEIGHT - 4, '', { fontSize: '22px', color: '#8ef0ff', ...OUTLINE });
    this.news = scene.add.text(ARENA_WIDTH / 2, 104, '', { fontSize: '24px', color: '#ffffff', ...OUTLINE });
    this.status.setOrigin(0.5, 1).setDepth(50);
    this.news.setOrigin(0.5, 0).setDepth(50);
    this.timer.setOrigin(0.5, 0).setDepth(50);
    this.role.setOrigin(0.5, 0).setDepth(50);
    this.scores.setOrigin(1, 0).setDepth(50).setAlpha(0.9);
  }

  /** A short message under the timer. */
  announce(message: string): void {
    this.news.setText(message);
    this.newsUntil = this.scene.time.now + 2500;
  }

  /** Faded while someone is behind the clock, so the top ledges stay readable. */
  seeThrough(on: boolean): void {
    for (const text of [this.timer, this.role, this.news]) text.setAlpha(on ? 0.35 : 1);
  }

  update(): void {
    const { itIds, remainingSec, players, selfId, global } = this.session;
    if (this.scene.time.now > this.newsUntil) this.news.setText('');
    if (remainingSec === undefined) return;
    this.timer.setText(`${Math.floor(remainingSec / 60)}:${String(remainingSec % 60).padStart(2, '0')}`);
    const names = players.filter((p) => itIds.includes(p.id)).map((p) => (p.id === selfId ? 'You' : p.nickname));
    const verb = names.length > 1 ? 'are' : 'is';
    this.role.setText(names.length === 0 ? '' : names.join() === 'You' ? "You're IT!" : `${names.join(' and ')} ${verb} IT`);

    const mine = this.session.effectsOf(selfId);
    const active = [
      mine?.movement && [EFFECTS[mine.movement.type].name, mine.movement.endTick],
      mine?.invisibleUntil && [EFFECTS.invisible.name, mine.invisibleUntil],
      mine?.shieldUntil && [EFFECTS.shield.name, mine.shieldUntil],
      global && [EFFECTS[global.type].name, global.endTick],
    ].filter((entry) => !!entry) as [string, number][];
    this.status.setText(active.map(([name, end]) => `${name} ${this.session.secondsLeft(end)}s`).join('   '));
    this.scores.setText(
      players
        .filter((p) => this.session.isPresent(p.id))
        .sort((a, b) => this.session.score(b.id) - this.session.score(a.id))
        .map((p) => `${p.id === selfId ? '▶ ' : ''}${p.nickname}  ${this.session.score(p.id)}`),
    );
  }
}
