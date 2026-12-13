import type Phaser from 'phaser';
import { ARENA_HEIGHT, ARENA_WIDTH } from '@tag/shared';
import type { Theme } from '../../art/themes.ts';

const CLOUD = 'cloud';

/** Slow clouds, and something small in the air: leaves, confetti or fireflies. */
export function addAmbience(scene: Phaser.Scene, mapId: string, theme: Theme): void {
  if (!scene.textures.exists(CLOUD)) {
    const g = scene.make.graphics({}, false);
    g.fillStyle(0xffffff);
    g.fillCircle(50, 52, 28).fillCircle(92, 40, 40).fillCircle(138, 54, 26).fillRoundedRect(22, 52, 142, 28, 14);
    g.generateTexture(CLOUD, 190, 84);
    g.destroy();
  }
  for (let i = 0; i < 6; i++) {
    const scale = 0.6 + ((i * 37) % 10) / 12;
    const cloud = scene.add
      .image((i * 260) % ARENA_WIDTH, 60 + ((i * 131) % 330), CLOUD)
      .setScale(scale)
      .setAlpha(0.22 + scale * 0.1)
      .setDepth(-3);
    // Nearer (bigger) clouds move faster. Off one side, back in on the other.
    const speed = 7 + scale * 9;
    const end = ARENA_WIDTH + 140;
    scene.tweens.add({
      targets: cloud,
      x: end,
      duration: ((end - cloud.x) / speed) * 1000,
      onComplete: () => {
        cloud.x = -140;
        scene.tweens.add({ targets: cloud, x: end, duration: ((end + 140) / speed) * 1000, repeat: -1 });
      },
    });
  }

  const fireflies = mapId === 'haunted-mansion';
  const colors = fireflies ? [0xfff3a6] : mapId === 'abandoned-carnival' ? [0xff6f91, 0x5fc9c0, 0xffffff] : [theme.leaf, theme.flower];
  for (let i = 0; i < 16; i++) {
    const x = (i * 173) % ARENA_WIDTH;
    const y = (i * 97) % (ARENA_HEIGHT - 80);
    const color = colors[i % colors.length]!;
    const bit = (fireflies ? scene.add.circle(x, y, 3, color) : scene.add.ellipse(x, y, 9, 5, color)).setDepth(-2);
    const duration = 3000 + (i % 5) * 900;
    if (fireflies) {
      scene.tweens.add({ targets: bit, alpha: 0.1, duration: duration / 3, yoyo: true, repeat: -1 });
      scene.tweens.add({ targets: bit, x: x + 40, y: y - 30, duration, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    } else {
      scene.tweens.add({ targets: bit, x: x + 90, y: y + 160, angle: 360, alpha: { from: 0.9, to: 0 }, duration: duration * 1.6, repeat: -1 });
    }
  }
}
