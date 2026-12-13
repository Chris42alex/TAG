import Phaser from 'phaser';
import { BOXES, type Point } from '@tag/shared';
import { FONT, RENDER_SCALE } from '../resolution.ts';

/** A spinning swirl with a "?" that pops in and bobs until someone takes it. */
export function createBoxSprite(scene: Phaser.Scene, at: Point): Phaser.GameObjects.Container {
  const r = BOXES.size / 2;
  const swirl = scene.add.graphics();
  for (let i = 0; i < 5; i++) {
    const start = (i / 5) * Math.PI * 2;
    swirl.lineStyle(4, 0x4b7bec).beginPath().arc(0, 0, r + 4, start, start + 0.9).strokePath();
    swirl.lineStyle(2, 0xffffff, 0.9).beginPath().arc(0, 0, r + 9, start + 0.4, start + 1.1).strokePath();
  }
  const core = scene.add.circle(0, 0, r - 2, 0xffc94d).setStrokeStyle(3, 0xe4457c);
  const mark = scene.add
    .text(0, 0, '?', { resolution: RENDER_SCALE, fontFamily: FONT, fontSize: '24px', fontStyle: 'bold', color: '#22264a' })
    .setOrigin(0.5);
  const box = scene.add.container(at.x, at.y, [swirl, core, mark]).setDepth(5).setScale(0);
  scene.tweens.add({ targets: swirl, angle: 360, duration: 2400, repeat: -1 });
  scene.tweens.add({ targets: box, scale: 1, duration: 350, ease: 'Back.Out' });
  scene.tweens.add({ targets: box, y: at.y - 6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  return box;
}

export function burst(scene: Phaser.Scene, at: Point, color: number): void {
  const ring = scene.add.circle(at.x, at.y, BOXES.size / 2).setStrokeStyle(5, color).setDepth(35);
  scene.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
}
