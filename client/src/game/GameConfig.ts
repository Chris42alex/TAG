import Phaser from 'phaser';
import { ARENA_HEIGHT, ARENA_WIDTH } from '@tag/shared';
import { RENDER_SCALE } from './resolution.ts';
import { GameScene } from './scenes/GameScene.ts';

export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  transparent: true,
  // Fixed logical arena, scaled to fit any screen without stretching.
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    // Drawn at the screen's own resolution; the camera zooms so the game still thinks in arena units.
    width: ARENA_WIDTH * RENDER_SCALE,
    height: ARENA_HEIGHT * RENDER_SCALE,
  },
  scene: [GameScene],
};
