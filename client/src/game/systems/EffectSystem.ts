import Phaser from 'phaser';
import { ARENA_HEIGHT, ARENA_WIDTH, BOXES, EFFECTS, PLAYER_RADIUS, type PlayerEffects, type Point } from '@tag/shared';

const COLORS = { speed: 0x9be564, slow: 0xc08b5c, freeze: 0x8ecae6, trap: 0xef6f9a, reverse: 0xb794f6 } as const;
const DARKNESS = 'blackout';

/** Rings around affected players, and the darkness of a Blackout. */
export class EffectSystem {
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly dark: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene) {
    this.rings = scene.add.graphics().setDepth(9);
    if (!scene.textures.exists(DARKNESS)) drawDarkness(scene);
    // Twice the arena, so it still covers everything when centred on a corner.
    this.dark = scene.add.image(0, 0, DARKNESS).setDepth(45).setAlpha(0);
  }

  clear(): void {
    this.rings.clear();
  }

  ring(at: Point, effects: PlayerEffects | undefined): void {
    const movement = effects?.movement;
    if (movement) {
      this.rings.lineStyle(4, COLORS[movement.type]).strokeCircle(at.x, at.y, PLAYER_RADIUS + 5);
      if (movement.anchor) {
        this.rings.lineStyle(2, COLORS.trap, 0.8).strokeCircle(movement.anchor.x, movement.anchor.y, BOXES.trapRadius);
      }
    }
    if (effects?.shieldUntil) {
      this.rings.fillStyle(0x8ef0ff, 0.25).fillCircle(at.x, at.y, PLAYER_RADIUS + 11);
      this.rings.lineStyle(2, 0x8ef0ff).strokeCircle(at.x, at.y, PLAYER_RADIUS + 11);
    }
  }

  /** Fades in and out; while dark, only the area around you is visible. */
  blackout(on: boolean, around: Point, deltaMs: number): void {
    const step = deltaMs / 400;
    this.dark.setAlpha(Phaser.Math.Clamp(this.dark.alpha + (on ? step : -step), 0, 1));
    this.dark.setPosition(around.x, around.y);
  }
}

export const effectLabel = (effects: PlayerEffects | undefined): string =>
  effects?.movement ? EFFECTS[effects.movement.type].name : '';

function drawDarkness(scene: Phaser.Scene): void {
  const [width, height] = [ARENA_WIDTH * 2, ARENA_HEIGHT * 2];
  const texture = scene.textures.createCanvas(DARKNESS, width, height)!;
  const context = texture.getContext();
  const radius = BOXES.blackoutRadius;
  const fade = context.createRadialGradient(width / 2, height / 2, radius * 0.7, width / 2, height / 2, radius);
  fade.addColorStop(0, 'rgba(5,3,10,0)');
  fade.addColorStop(1, 'rgba(5,3,10,0.98)');
  context.fillStyle = fade;
  context.fillRect(0, 0, width, height);
  texture.refresh();
}
