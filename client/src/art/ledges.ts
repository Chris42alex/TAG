import { ARENA_HEIGHT, ARENA_WIDTH, FLOOR_Y, surfaceY, type Ledge, type MapDefinition } from '@tag/shared';
import { box, circle, css, darken, fade, lighten, seeded, shape, type Ctx } from './color.ts';
import type { Theme } from './themes.ts';

/** Grass on top over layered earth. The top edge is exactly where you stand. */
function ledge(ctx: Ctx, surface: Ledge, t: Theme, random: () => number): void {
  const { x, width, height } = surface;
  const right = x + width;
  const [a, b] = [surfaceY(surface, x), surfaceY(surface, right)];
  /** A strip that follows the slope, between two depths below the top edge. */
  const strip = (from: number, to: number): [number, number][] => [[x, a + from], [right, b + from], [right, b + to], [x, a + to]];
  const deep = Math.abs(b - a) + height;

  ctx.save();
  ctx.shadowColor = css(0x14163a, 0.4);
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 9;
  shape(ctx, strip(0, height), css(t.soil));
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  for (const [px, py] of strip(0, height + 4)) ctx.lineTo(px, py);
  ctx.clip();
  shape(ctx, strip(0, height), fade(ctx, Math.min(a, b), Math.min(a, b) + deep, [[0, css(lighten(t.soil, 0.12))], [1, css(darken(t.soil, 0.25))]]));
  // Stones set in the earth
  for (let px = x + 8; px < right - 6; px += 13 + random() * 17) {
    const [py, r] = [surfaceY(surface, px) + 11 + random() * 4, 2 + random() * 3.5];
    circle(ctx, px, py, r * 1.3, r, css(darken(t.soil, 0.3), 0.55));
    circle(ctx, px - 0.6, py - 0.9, r, r * 0.65, css(lighten(t.soil, 0.25), 0.65));
  }
  ctx.restore();

  shape(ctx, strip(height - 3, height), css(darken(t.soil, 0.4)));
  shape(ctx, strip(0, 8), css(t.grass));
  for (let px = x + 5; px < right - 3; px += 7) {
    const top = surfaceY(surface, px);
    circle(ctx, px, top + 7.5, 4.5, random() * 3 + 2.5, css(t.grass));
    ctx.strokeStyle = css(random() < 0.5 ? t.grassLight : t.grass);
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px, top + 2);
    ctx.quadraticCurveTo(px + 1, top - 2, px + random() * 5 - 2, top - 3 - random() * 3);
    ctx.stroke();
  }
  shape(ctx, strip(0, 3), css(t.grassLight));
}

/** Flowers, trees, bushes and grass tufts. Only decoration: you run in front of them. */
function decorate(ctx: Ctx, surface: Ledge, t: Theme, random: () => number): void {
  if (surface.rise) return;
  const leaves = (x: number, y: number, r: number) => {
    const gradient = ctx.createRadialGradient(x - r * 0.4, y - r * 0.5, r * 0.1, x, y, r * 1.2);
    gradient.addColorStop(0, css(lighten(t.leaf, 0.35)));
    gradient.addColorStop(0.6, css(t.leaf));
    gradient.addColorStop(1, css(darken(t.leaf, 0.3)));
    circle(ctx, x, y, r, r, gradient);
  };
  for (let x = surface.x + 30 + random() * 50; x < surface.x + surface.width - 30; x += 100 + random() * 120) {
    const y = surface.y + 2;
    const kind = random();
    if (kind < 0.4) {
      ctx.strokeStyle = css(t.trunk);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - 5, y - 18, x, y - 34);
      ctx.stroke();
      circle(ctx, x + 10, y - 13, 10, 4.5, css(t.leaf));
      for (let i = 0; i < 6; i++) {
        const angle = i * 1.047;
        circle(ctx, x + Math.cos(angle) * 9, y - 36 + Math.sin(angle) * 9, 7.5, 7.5, css(i % 2 ? t.flower : lighten(t.flower, 0.2)));
      }
      circle(ctx, x, y - 36, 6, 6, css(0xfffdf2));
      circle(ctx, x + 1, y - 35, 3, 3, css(0xffb347));
    } else if (kind < 0.68) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 50, y - 60, 100, 60);
      ctx.clip();
      leaves(x - 16, y - 4, 16);
      leaves(x + 16, y - 2, 14);
      leaves(x, y - 10, 21);
      ctx.restore();
    } else if (kind < 0.82 && surface.y > 170) {
      const bark = ctx.createLinearGradient(x - 8, 0, x + 8, 0);
      bark.addColorStop(0, css(lighten(t.trunk, 0.2)));
      bark.addColorStop(1, css(darken(t.trunk, 0.25)));
      shape(ctx, [[x - 10, y], [x - 6, y - 76], [x + 6, y - 76], [x + 10, y]], bark);
      ctx.strokeStyle = css(t.trunk);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x, y - 34);
      ctx.lineTo(x - 26, y - 58);
      ctx.stroke();
      leaves(x - 32, y - 64, 17);
      leaves(x - 18, y - 92, 24);
      leaves(x + 18, y - 90, 26);
      leaves(x, y - 112, 28);
    } else {
      for (const [dx, h] of [[-11, 14], [-4, 22], [3, 26], [10, 17]] as const) {
        shape(ctx, [[x + dx / 3 - 3, y], [x + dx, y - h], [x + dx / 3 + 3, y]], css(dx < 0 ? t.leaf : lighten(t.leaf, 0.2)));
      }
      box(ctx, x - 9, y - 3, 18, 3, 1.5, css(darken(t.leaf, 0.2)));
    }
  }
}

/** The floor, every ledge and what grows on them, on a see-through background. */
export function paintLedges(ctx: Ctx, map: MapDefinition, theme: Theme): void {
  const random = seeded(map.id.length * 7919);
  const floor = { x: -20, y: FLOOR_Y, width: ARENA_WIDTH + 40, height: ARENA_HEIGHT - FLOOR_Y + 8 };
  for (const surface of [...map.platforms, floor]) decorate(ctx, surface, theme, random);
  for (const surface of [...map.platforms, floor]) ledge(ctx, surface, theme, random);
}
