import { ARENA_HEIGHT, ARENA_WIDTH, findMap } from '@tag/shared';
import { paintLedges } from '../art/ledges.ts';
import { paintBackground } from '../art/scenery.ts';
import { themeOf } from '../art/themes.ts';

/** A small picture of an arena, painted by the same code as the arena itself. */
export function mapPreview(mapId: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ARENA_WIDTH / 2;
  canvas.height = ARENA_HEIGHT / 2;
  canvas.className = 'preview';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Picture of ${findMap(mapId).name}`);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(0.5, 0.5);
  paintBackground(ctx, mapId, themeOf(mapId));
  paintLedges(ctx, findMap(mapId), themeOf(mapId));
  return canvas;
}
