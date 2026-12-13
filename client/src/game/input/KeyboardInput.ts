import Phaser from 'phaser';
import type { MoveInput } from '@tag/shared';

/** A/D or arrows run; W, Up or Space jumps. */
export class KeyboardInput {
  private readonly keys: Record<'W' | 'A' | 'D' | 'UP' | 'LEFT' | 'RIGHT' | 'SPACE', Phaser.Input.Keyboard.Key>;
  /** A tap shorter than one simulation step must still jump. */
  private tapped = false;

  constructor(scene: Phaser.Scene) {
    this.keys = scene.input.keyboard!.addKeys('W,A,D,UP,LEFT,RIGHT,SPACE') as KeyboardInput['keys'];
    for (const key of [this.keys.W, this.keys.UP, this.keys.SPACE]) key.on('down', () => (this.tapped = true));
  }

  read(): MoveInput {
    const k = this.keys;
    const jump = this.tapped || k.W.isDown || k.UP.isDown || k.SPACE.isDown;
    return {
      x: Number(k.D.isDown || k.RIGHT.isDown) - Number(k.A.isDown || k.LEFT.isDown),
      y: jump ? -1 : 0,
    };
  }

  used(): void {
    this.tapped = false;
  }
}
