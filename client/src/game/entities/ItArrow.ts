import Phaser from 'phaser';
import { PLAYER_RADIUS, type Point } from '@tag/shared';

/** Gap for the name label, which sits between the head and the marker. */
const LIFT = PLAYER_RADIUS + 46;
const OUTLINE: [number, number][] = [[-17, -14], [-13, -18], [13, -18], [17, -14], [3, 6], [0, 8], [-3, 6]];

/** The bouncing white triangle that marks who is IT. */
export class ItArrow {
  private readonly shape: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene) {
    const points = OUTLINE.map(([x, y]) => new Phaser.Math.Vector2(x, y));
    this.shape = scene.add.graphics().setDepth(30).setVisible(false);
    this.shape.lineStyle(7, 0x22264a, 0.55).strokePoints(points, true, true);
    this.shape.fillStyle(0xffffff).fillPoints(points, true, true);
  }

  point(at: Point | undefined): void {
    this.shape.setVisible(!!at);
    if (!at) return;
    const bob = Math.sin(this.scene.time.now / 160) * 4;
    // Near the top of the arena there is no room above, so it flips underneath and points up.
    const below = at.y - LIFT - 22 < 0;
    this.shape.setScale(1, below ? -1 : 1);
    this.shape.setPosition(at.x, below ? at.y + PLAYER_RADIUS + 22 - bob : at.y - LIFT + bob);
  }
}
