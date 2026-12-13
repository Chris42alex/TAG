import Phaser from 'phaser';
import { PLAYER_RADIUS, type AvatarId, type MoveInput, type Point } from '@tag/shared';
import { drawBody, drawEyes, drawFoot, drawMouth, drawTop, LOOKS, type Look } from '../../art/avatars.ts';
import type { Ctx } from '../../art/color.ts';
import { RENDER_SCALE } from '../resolution.ts';

/** Drawn a little finer than the screen needs, so squashing and tilting stay smooth. */
const DETAIL = RENDER_SCALE * 1.5;

/** A picture of one part of a character, painted once and shared by everyone who looks the same. */
function part(
  scene: Phaser.Scene,
  key: string,
  x: number,
  y: number,
  [width, height]: [number, number],
  draw: (ctx: Ctx) => void,
): Phaser.GameObjects.Image {
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, Math.ceil(width * DETAIL), Math.ceil(height * DETAIL))!;
    const ctx = texture.getContext();
    ctx.scale(DETAIL, DETAIL);
    ctx.translate(width / 2, height / 2);
    draw(ctx);
    texture.refresh();
  }
  return scene.add.image(x, y, key).setScale(1 / DETAIL);
}

export class Player extends Phaser.GameObjects.Container {
  private readonly body_: Phaser.GameObjects.Container;
  private readonly face: Phaser.GameObjects.Container;
  private readonly eyes: Phaser.GameObjects.Image;
  private readonly top: Phaser.GameObjects.Image;
  private readonly feet: Phaser.GameObjects.Image[];
  private readonly look: Look;
  private readonly eyeKeys: [open: string, shut: string];
  private phase = 0;
  private wasAirborne = false;
  /** Fades from 1 after touching down. */
  private impact = 0;
  private lean = 0;
  private sinceDust = 0;
  /** Staggered so a group of players does not blink in unison. */
  private nextBlink = 1000 + Math.random() * 3000;

  constructor(scene: Phaser.Scene, at: Point, color: number, avatar: AvatarId) {
    super(scene, at.x, at.y);
    const r = PLAYER_RADIUS;
    const look = (this.look = LOOKS[avatar]);
    const id = `${avatar}:${color}`;
    this.feet = look.feet ? [-9, 9].map((x) => part(scene, 'foot', x, r - 4, [22, 16], drawFoot)) : [];
    // The top sways around the point where it joins the head.
    this.top = part(scene, `top:${id}`, 0, -r + 3, [60, 60], (ctx) => drawTop(ctx, avatar, color));
    const skin = part(scene, `body:${id}`, 0, 0, [60, 64], (ctx) => drawBody(ctx, avatar, color));
    this.eyeKeys = [`eyes:${avatar}`, `shut:${avatar}`];
    part(scene, this.eyeKeys[1], 0, 0, [44, 22], (ctx) => drawEyes(ctx, avatar, true)).destroy();
    this.eyes = part(scene, this.eyeKeys[0], 0, 0, [44, 22], (ctx) => drawEyes(ctx, avatar));
    const mouth = part(scene, `mouth:${avatar}`, 0, 0, [44, 36], (ctx) => drawMouth(ctx, avatar));
    this.face = scene.add.container(0, look.faceY, [mouth, this.eyes]);
    this.body_ = scene.add.container(0, 0, [this.top, skin, this.face]);
    this.add([...this.feet, this.body_]);
    scene.add.existing(this);
  }

  /** `motion` is the direction of travel. Runs, stretches in the air, squashes on landing. */
  animate(motion: MoveInput, airborne: boolean, deltaMs: number): void {
    const running = !airborne && Math.abs(motion.x) > 0.1;
    this.phase += deltaMs * (running ? 0.022 : 0.004);
    if (airborne !== this.wasAirborne) {
      if (!airborne) this.impact = 1;
      this.puff(airborne ? 3 : 6);
      this.wasAirborne = airborne;
    }
    this.impact = Math.max(0, this.impact - deltaMs / 180);
    this.sinceDust += deltaMs;
    if (running && this.sinceDust > 160) this.puff(1, -motion.x);

    const stretch = airborne ? (motion.y ? 0.12 : 0.03) : Math.sin(this.phase * 2) * (running ? 0.05 : 0.015);
    const squash = this.impact * 0.28;
    this.body_.setScale(1 - stretch + squash, 1 + stretch - squash);
    this.lean += ((running ? motion.x * 9 : airborne ? motion.x * 5 : 0) - this.lean) * Math.min(1, deltaMs / 80);
    this.body_.setAngle(this.lean);
    this.body_.y = (running ? -Math.abs(Math.sin(this.phase)) * 5 : 0) + squash * PLAYER_RADIUS * 0.6;
    if (!this.look.feet) this.body_.y += Math.sin(this.phase * 0.8) * 3 - 2; // floating
    this.feet.forEach((foot, i) => {
      const step = this.phase + i * Math.PI;
      foot.x = (i === 0 ? -9 : 9) + (running ? Math.cos(step) * 8 * Math.sign(motion.x) : 0);
      foot.y = PLAYER_RADIUS - 4 - (running ? Math.max(0, Math.sin(step)) * 9 : airborne ? (motion.y < 0 ? 5 : 1) : 0);
    });
    // Turn to face the way you run, and keep facing it afterwards.
    if (Math.abs(motion.x) > 0.1) {
      this.face.x = Math.sign(motion.x) * 4;
      this.top.scaleX = (this.look.sway === 1 ? -Math.sign(motion.x) : 1) / DETAIL;
    }
    this.top.setAngle(
      this.look.sway * (Math.sin(this.phase * 1.3) * (running ? 14 : 5) - (airborne ? motion.y * 18 : 0)),
    );
    this.face.y = this.look.faceY + motion.y * 2;
    this.nextBlink -= deltaMs;
    this.eyes.setTexture(this.eyeKeys[this.nextBlink < 0 ? 1 : 0]);
    if (this.nextBlink < -120) this.nextBlink = 2000 + Math.random() * 3000;
  }

  /** Little clouds of dust at the feet. Nothing while hidden, or it would give you away. */
  private puff(count: number, drift = 0): void {
    this.sinceDust = 0;
    if (!this.visible || this.alpha < 1) return;
    for (let i = 0; i < count; i++) {
      const spread = drift || (count > 1 ? (i / (count - 1)) * 2 - 1 : 0);
      const dot = this.scene.add.circle(this.x + spread * 8, this.y + PLAYER_RADIUS - 3, 3 + Math.random() * 3, 0xffffff, 0.7);
      dot.setDepth(this.depth - 1);
      this.scene.tweens.add({
        targets: dot,
        x: dot.x + spread * 22,
        y: dot.y - 4 - Math.random() * 8,
        scale: 0.3,
        alpha: 0,
        duration: 300,
        onComplete: () => dot.destroy(),
      });
    }
  }
}
