import Phaser from 'phaser';
import { ABILITIES, ARENA_HEIGHT, ARENA_WIDTH, EFFECTS, deltaX, findMap, isGrounded, PLAYER_RADIUS, TICK_SECONDS, type MapDefinition, type MoveInput } from '@tag/shared';
import { play, playMusic } from '../../audio/Sound.ts';
import { watchConnection } from '../../networking/ConnectionStatus.ts';
import type { ArenaEvent, ArenaSession } from '../ArenaSession.ts';
import { ItArrow } from '../entities/ItArrow.ts';
import { burst, createBoxSprite } from '../entities/MysteryBox.ts';
import { Player } from '../entities/Player.ts';
import { KeyboardInput } from '../input/KeyboardInput.ts';
import { touchJumping, touchJumpUsed } from '../input/touchJump.ts';
import { VirtualJoystick } from '../input/VirtualJoystick.ts';
import { drawMap } from '../maps/index.ts';
import { FONT, RENDER_SCALE } from '../resolution.ts';
import { effectLabel, EffectSystem } from '../systems/EffectSystem.ts';
import { Hud } from '../ui/Hud.ts';

const STEP_MS = TICK_SECONDS * 1000;

interface Sprite {
  body: Player;
  label: Phaser.GameObjects.Text;
  name: string;
}

/** Draws the arena and its players. The camera never moves, so everything stays visible. */
export class GameScene extends Phaser.Scene {
  private session!: ArenaSession;
  private map!: MapDefinition;
  private keyboard!: KeyboardInput;
  private joystick!: VirtualJoystick;
  private readonly sprites = new Map<string, Sprite>();
  private readonly boxes = new Map<number, Phaser.GameObjects.Container>();
  private countdown!: Phaser.GameObjects.Text;
  private arrows!: ItArrow[];
  private effects!: EffectSystem;
  private hud!: Hud;
  private accumulator = 0;
  /** The countdown number last shown, to sound each one once. */
  private lastCount = 0;

  constructor() {
    super('Game');
  }

  create(): void {
    this.session = this.registry.get('session') as ArenaSession;
    this.sprites.clear();
    this.boxes.clear();
    this.map = findMap(this.session.mapId);
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(ARENA_WIDTH / 2, ARENA_HEIGHT / 2);
    drawMap(this, this.map);
    this.lastCount = 0;

    for (const p of this.session.players) {
      const self = p.id === this.session.selfId;
      const body = new Player(this, p, p.color, p.avatar);
      const name = self ? `${p.nickname} (you)` : p.nickname;
      const label = this.add
        .text(p.x, p.y, name, {
          resolution: RENDER_SCALE, fontFamily: FONT, fontSize: '18px',
          color: '#ffffff',
          align: 'center',
          stroke: '#22264a',
          strokeThickness: 4,
        })
        .setOrigin(0.5, 1);
      body.setDepth(self ? 11 : 10);
      label.setDepth(20);
      this.sprites.set(p.id, { body, label, name });
    }

    this.arrows = [new ItArrow(this), new ItArrow(this)];
    this.effects = new EffectSystem(this);
    this.hud = new Hud(this, this.session);
    this.keyboard = new KeyboardInput(this);
    this.joystick = new VirtualJoystick(this);
    for (const key of ['SHIFT', 'E']) this.input.keyboard!.addKey(key).on('down', () => this.session.useAbility());
    this.countdown = this.add
      .text(ARENA_WIDTH / 2, ARENA_HEIGHT / 2, '', {
        resolution: RENDER_SCALE, fontFamily: FONT, fontSize: '140px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#120d1c',
        strokeThickness: 12,
      })
      .setOrigin(0.5)
      .setDepth(60);

    const status = this.add
      .text(14, 12, '', { resolution: RENDER_SCALE, fontFamily: FONT, fontSize: '14px', color: '#ffffff', stroke: '#2b3a75', strokeThickness: 3 })
      .setOrigin(0, 0)
      .setDepth(50);
    const stop = watchConnection((label) => status.setText(label));
    // Destroying the whole game emits DESTROY, not SHUTDOWN.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
    this.events.once(Phaser.Scenes.Events.DESTROY, stop);
    this.events.once(Phaser.Scenes.Events.DESTROY, () => playMusic());
    // Practice has no countdown, so its music starts straight away.
    if (this.session.countdownLeft() === 0) playMusic(this.session.mapId);
  }

  override update(_time: number, delta: number): void {
    const keys = this.keyboard.read();
    const stick = this.joystick.read();
    const input: MoveInput = { x: keys.x || stick.x, y: touchJumping() ? -1 : keys.y };

    // Cap the catch-up so returning to a background tab does not jump the player.
    this.accumulator += Math.min(delta, 100);
    while (this.accumulator >= STEP_MS) {
      this.session.step(input);
      this.accumulator -= STEP_MS;
      this.keyboard.used();
      touchJumpUsed();
    }

    const left = this.session.countdownLeft();
    const count = Math.ceil(left / 1000);
    this.countdown.setText(left > 0 ? String(count) : '');
    if (count !== this.lastCount) {
      if (count > 0) play('count');
      else if (this.lastCount > 0) {
        play('go');
        playMusic(this.session.mapId);
      }
      this.lastCount = count;
    }

    const { selfId, global } = this.session;
    this.syncBoxes();
    this.effects.clear();
    for (const [id, { body, label, name }] of this.sprites) {
      const self = id === selfId;
      const effects = this.session.effectsOf(id);
      const hidden = !!effects?.invisibleUntil;
      // Others cannot see an invisible player at all; you see yourself faintly.
      const visible = this.session.isPresent(id) && (self || !hidden);
      const away = this.session.isAway(id);
      body.setVisible(visible).setAlpha(away ? 0.3 : hidden ? 0.4 : 1);
      label.setVisible(visible);
      const at = self ? this.session.selfPosition(this.accumulator / STEP_MS) : this.session.otherPosition(id);
      // Characters are animated by how they are actually moving.
      const dx = at ? deltaX(body.x, at.x) : 0;
      const dy = at ? at.y - body.y : 0;
      const motion = { x: Math.abs(dx) > 0.3 ? Math.sign(dx) : 0, y: Math.abs(dy) > 1 ? Math.sign(dy) : 0 };
      if (at) body.setPosition(at.x, at.y);
      const effect = away ? 'Reconnecting…' : effectLabel(effects) || (effects?.sprintUntil ? 'Sprint' : '');
      label.setText(effect ? `${effect}\n${name}` : name);
      // Kept inside the arena, so names stay readable beside a wall.
      const half = label.width / 2 + 8;
      label.setPosition(Phaser.Math.Clamp(body.x, half, ARENA_WIDTH - half), body.y - PLAYER_RADIUS - 6);
      const airborne = left === 0 && !away && !isGrounded({ x: body.x, y: body.y, vx: 0, vy: 0 }, this.map);
      // On a slope you move up and down while still on the ground.
      body.animate(airborne ? motion : { x: motion.x, y: 0 }, airborne, delta);
      if (visible) this.effects.ring(body, effects);
    }

    // An arrow stays even over an invisible IT: the PRD requires it to remain visible.
    this.arrows.forEach((arrow, i) => {
      const id = this.session.itIds[i] ?? '';
      arrow.point(this.session.isPresent(id) ? this.sprites.get(id)?.body : undefined);
    });
    this.effects.blackout(global?.type === 'blackout', this.sprites.get(selfId)!.body, delta);
    for (const event of this.session.takeEvents()) this.react(event);
    this.hud.update();
    this.hud.seeThrough(
      [...this.sprites.values()].some(
        ({ body }) => body.visible && body.y < 190 && Math.abs(body.x - ARENA_WIDTH / 2) < 150,
      ),
    );
  }

  private syncBoxes(): void {
    for (const box of this.session.boxes.values()) {
      if (this.boxes.has(box.id)) continue;
      this.boxes.set(box.id, createBoxSprite(this, box));
      play('spawn');
    }
    for (const [id, sprite] of this.boxes) {
      if (this.session.boxes.has(id)) continue;
      this.tweens.killTweensOf(sprite);
      sprite.destroy();
      this.boxes.delete(id);
    }
  }

  /** One-off animations and messages. */
  private react(event: ArenaEvent): void {
    const sprite = this.sprites.get(event.playerId);
    if (!sprite) return;
    const who = event.playerId === this.session.selfId ? 'You' : sprite.name;
    if (event.kind === 'effect') play(event.effect === 'blackout' ? 'blackout' : 'effect');
    else play(event.kind === 'collected' ? 'collect' : event.kind === 'shield-used' ? 'shield' : event.kind);
    if (event.kind === 'tag') {
      this.tweens.add({ targets: sprite.body, scale: 1.6, duration: 140, yoyo: true });
      this.shout(sprite.body, 'TAG!');
    } else if (event.kind === 'collected') {
      burst(this, event, 0xffc53d);
    } else if (event.kind === 'ability') {
      const color = { dash: 0xffffff, sprint: 0x9be564, vanish: 0xb794f6 }[event.ability];
      burst(this, sprite.body, color);
      // Where a dash lands, and a second ring so it reads even in a crowd.
      this.time.delayedCall(120, () => burst(this, sprite.body, color));
      if (event.playerId === this.session.selfId) this.hud.announce(`${ABILITIES[event.ability].name}!`);
    } else if (event.kind === 'shield-used') {
      burst(this, sprite.body, 0x8ef0ff);
      this.hud.announce(`${who}: shield blocked a tag`);
    } else {
      this.hud.announce(`${who}: ${EFFECTS[event.effect].name}`);
      if (event.effect === 'teleport') {
        burst(this, sprite.body, 0xb794f6);
        this.tweens.add({ targets: sprite.body, scale: { from: 0, to: 1 }, duration: 350, ease: 'Back.Out' });
      }
    }
  }

  private shout(at: { x: number; y: number }, words: string): void {
    const shout = this.add
      .text(at.x, at.y - 30, words, {
        resolution: RENDER_SCALE, fontFamily: FONT, fontSize: '34px',
        fontStyle: 'bold',
        color: '#ffe14d',
        stroke: '#120d1c',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(40);
    this.tweens.add({ targets: shout, y: shout.y - 60, alpha: 0, duration: 800, onComplete: () => shout.destroy() });
  }
}
