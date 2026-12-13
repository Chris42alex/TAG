import Phaser from 'phaser';
import { ARENA_WIDTH, type MoveInput } from '@tag/shared';

const RADIUS = 80;
const DEAD_ZONE = 0.15;

/** Touch only. Appears where the thumb lands on the left half of the arena: sideways to run. */
export class VirtualJoystick {
  private readonly base: Phaser.GameObjects.Arc;
  private readonly knob: Phaser.GameObjects.Arc;
  private pointerId: number | null = null;
  private value: MoveInput = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene) {
    this.base = scene.add.circle(0, 0, RADIUS, 0xffffff, 0.12).setStrokeStyle(3, 0xffffff, 0.4);
    this.knob = scene.add.circle(0, 0, 34, 0xffffff, 0.4);
    this.base.setDepth(100).setVisible(false);
    this.knob.setDepth(101).setVisible(false);

    scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch || this.pointerId !== null || p.worldX > ARENA_WIDTH / 2) return;
      this.pointerId = p.id;
      this.base.setPosition(p.worldX, p.worldY).setVisible(true);
      this.knob.setPosition(p.worldX, p.worldY).setVisible(true);
    });
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id !== this.pointerId) return;
      const dx = p.worldX - this.base.x;
      const dy = p.worldY - this.base.y;
      const distance = Math.hypot(dx, dy);
      const scale = distance > RADIUS ? RADIUS / distance : 1;
      this.knob.setPosition(this.base.x + dx * scale, this.base.y + dy * scale);
      const x = (dx * scale) / RADIUS;
      const y = 0; // only running: jumping has its own button
      this.value = Math.hypot(x, y) < DEAD_ZONE ? { x: 0, y: 0 } : { x, y };
    });
    const release = (p: Phaser.Input.Pointer) => {
      if (p.id === this.pointerId) this.reset();
    };
    scene.input.on('pointerup', release);
    scene.input.on('pointerupoutside', release);
    scene.game.events.on(Phaser.Core.Events.BLUR, this.reset, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.game.events.off(Phaser.Core.Events.BLUR, this.reset, this);
    });
  }

  read(): MoveInput {
    return this.value;
  }

  private reset(): void {
    this.pointerId = null;
    this.value = { x: 0, y: 0 };
    this.base.setVisible(false);
    this.knob.setVisible(false);
  }
}
