import type Phaser from 'phaser';
import { ARENA_HEIGHT, ARENA_WIDTH, type MapDefinition } from '@tag/shared';
import type { Ctx } from '../../art/color.ts';
import { paintLedges } from '../../art/ledges.ts';
import { paintBackground } from '../../art/scenery.ts';
import { themeOf } from '../../art/themes.ts';
import { RENDER_SCALE } from '../resolution.ts';
import { addAmbience } from './ambience.ts';

/** Paints once, at screen resolution, into a texture that is then just shown each frame. */
function baked(scene: Phaser.Scene, key: string, depth: number, paint: (ctx: Ctx) => void): void {
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, ARENA_WIDTH * RENDER_SCALE, ARENA_HEIGHT * RENDER_SCALE)!;
    const ctx = texture.getContext();
    ctx.scale(RENDER_SCALE, RENDER_SCALE);
    paint(ctx);
    texture.refresh();
  }
  scene.add.image(0, 0, key).setOrigin(0).setDepth(depth).setDisplaySize(ARENA_WIDTH, ARENA_HEIGHT);
}

/** Sky and scenery at the back, drifting weather, then the ledges. */
export function drawMap(scene: Phaser.Scene, map: MapDefinition): void {
  const theme = themeOf(map.id);
  baked(scene, `back:${map.id}`, -4, (ctx) => paintBackground(ctx, map.id, theme));
  addAmbience(scene, map.id, theme);
  baked(scene, `ledges:${map.id}`, -1, (ctx) => paintLedges(ctx, map, theme));
}
