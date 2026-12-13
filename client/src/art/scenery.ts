import { ARENA_HEIGHT as H, ARENA_WIDTH as W } from '@tag/shared';
import { box, circle, css, darken, fade, glow, lighten, mix, seeded, shape, type Ctx } from './color.ts';
import type { Theme } from './themes.ts';

type Painter = (ctx: Ctx, theme: Theme, random: () => number) => void;

/** A far range of hills or mountains. Paler the further away, which reads as distance. */
function range(ctx: Ctx, base: number, height: number, phase: number, top: number, bottom: number, alpha = 1): void {
  const points: [number, number][] = [[0, H]];
  for (let x = 0; x <= W; x += 8) {
    points.push([x, base + Math.sin(x / 210 + phase) * height + Math.sin(x / 83 + phase * 2.3) * height * 0.35]);
  }
  points.push([W, H]);
  shape(ctx, points, fade(ctx, base - height * 1.4, H, [[0, css(top, alpha)], [1, css(bottom, alpha)]]));
}

/** A row of round tree crowns along a ridge. */
function forest(ctx: Ctx, base: number, color: number, random: () => number): void {
  for (let x = -20; x < W + 40; x += 26 + random() * 22) {
    const radius = 18 + random() * 26;
    const y = base + Math.sin(x / 160) * 16 - random() * 18;
    circle(ctx, x, y, radius, radius * 1.15, css(color));
    circle(ctx, x - radius * 0.3, y - radius * 0.4, radius * 0.5, radius * 0.45, css(lighten(color, 0.12)));
  }
  ctx.fillStyle = css(color);
  ctx.fillRect(0, base + 12, W, H - base);
}

/** A stone column with a capital and fluting, fading into the haze at the bottom. */
function column(ctx: Ctx, x: number, y: number, width: number, color: number, broken: boolean): void {
  const stone = ctx.createLinearGradient(x, 0, x + width, 0);
  stone.addColorStop(0, css(lighten(color, 0.22)));
  stone.addColorStop(0.45, css(color));
  stone.addColorStop(1, css(darken(color, 0.14)));
  box(ctx, x, y, width, H - y, 0, stone);
  ctx.fillStyle = css(darken(color, 0.12), 0.5);
  for (let i = 1; i < 4; i++) ctx.fillRect(x + (width * i) / 4, y + 12, 3, H - y);
  if (broken) {
    shape(ctx, [[x, y], [x + width * 0.2, y - 18], [x + width * 0.45, y - 4], [x + width * 0.7, y - 26], [x + width, y]], stone);
  } else {
    box(ctx, x - 14, y - 14, width + 28, 16, 6, stone);
    box(ctx, x - 22, y - 30, width + 44, 18, 8, stone);
  }
}

const SCENERY: Record<string, Painter> = {
  // Sunlit ruins in the hills
  'lost-jungle': (ctx, t, random) => {
    glow(ctx, 220, 110, 420, 0xfff6d0, 0.55);
    circle(ctx, 220, 110, 46, 46, css(0xfffbe8, 0.95));
    ctx.fillStyle = css(0xffffff, 0.07);
    for (let i = 0; i < 5; i++) shape(ctx, [[220, 110], [120 + i * 240, H], [230 + i * 240, H]], css(0xffffff, 0.06));
    range(ctx, 360, 70, 1.2, mix(t.far, t.skyBottom, 0.55), t.skyBottom);
    range(ctx, 440, 55, 4, mix(t.far, t.skyBottom, 0.35), mix(t.haze, t.skyBottom, 0.4));
    for (const [x, y, w, broken] of [[330, 300, 92, false], [470, 370, 56, true], [760, 330, 76, false], [890, 280, 104, false], [1030, 390, 52, true]] as const) {
      column(ctx, x, y, w, t.haze, broken);
    }
    box(ctx, -40, 268, 330, 22, 10, css(t.haze));
    for (let x = 12; x < 260; x += 52) column(ctx, x, 292, 22, t.haze, false);
    forest(ctx, 590, mix(0x4f9d8a, t.skyBottom, 0.35), random);
    forest(ctx, 655, mix(0x3d8a6e, t.skyBottom, 0.18), random);
  },
  // A crooked manor under a huge moon
  'haunted-mansion': (ctx, t, random) => {
    for (let i = 0; i < 150; i++) {
      circle(ctx, random() * W, random() * 380, 0.6 + random() * 1.4, 0.6 + random() * 1.4, css(0xffffff, 0.3 + random() * 0.6));
    }
    glow(ctx, 1050, 140, 260, 0xfff1c4, 0.45);
    circle(ctx, 1050, 140, 78, 78, fade(ctx, 62, 218, [[0, css(0xfffdf0)], [1, css(0xf6e3b4)]]));
    for (const [x, y, r] of [[1025, 115, 16], [1078, 160, 22], [1060, 100, 9], [1012, 170, 11]] as const) {
      circle(ctx, x, y, r, r, css(0xd9bf8a, 0.35));
    }
    range(ctx, 420, 60, 2, mix(t.far, t.skyBottom, 0.45), t.skyBottom);
    const wall = fade(ctx, 160, H, [[0, css(t.haze)], [1, css(mix(t.haze, t.skyBottom, 0.35))]]);
    const roof = css(t.far);
    for (const [x, y, w, spire] of [[130, 350, 140, 90], [262, 250, 110, 140], [364, 380, 170, 80], [730, 340, 130, 110], [848, 420, 190, 90]] as const) {
      box(ctx, x, y, w, H - y, 0, wall);
      shape(ctx, [[x - 20, y + 4], [x + w / 2, y - spire], [x + w + 20, y + 4]], roof);
      ctx.fillStyle = roof;
      ctx.fillRect(x + w / 2 - 1.5, y - spire - 26, 3, 30);
      for (let wx = x + 24; wx < x + w - 30; wx += 48) {
        for (let wy = y + 30; wy < 590; wy += 76) {
          if (random() < 0.45) continue;
          glow(ctx, wx + 11, wy + 18, 38, 0xffd97a, 0.35);
          box(ctx, wx, wy, 22, 36, [11, 11, 2, 2], fade(ctx, wy, wy + 36, [[0, css(0xfff0b8)], [1, css(0xffbd5c)]]));
          ctx.fillStyle = css(t.far, 0.8);
          ctx.fillRect(wx + 10, wy, 2, 36);
          ctx.fillRect(wx, wy + 18, 22, 2);
        }
      }
    }
    range(ctx, 610, 28, 5, mix(t.far, t.skyBottom, 0.15), t.far);
    for (let x = 30; x < W; x += 90 + random() * 80) {
      const y = 645 + random() * 16;
      box(ctx, x, y - 26, 22, 40, [11, 11, 0, 0], css(darken(t.far, 0.18)));
    }
  },
  // A fairground at sunset
  'abandoned-carnival': (ctx, t, random) => {
    glow(ctx, 330, 230, 380, 0xfff0bc, 0.7);
    circle(ctx, 330, 230, 88, 88, fade(ctx, 142, 318, [[0, css(0xfff9df)], [1, css(0xffc978)]]));
    range(ctx, 430, 50, 0.4, mix(t.far, t.skyBottom, 0.6), t.skyBottom);
    const [cx, cy, radius] = [960, 330, 200];
    ctx.strokeStyle = css(t.haze);
    ctx.lineCap = 'round';
    for (const [r, width] of [[radius, 12], [radius - 34, 5]] as const) {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(870, 660);
    ctx.lineTo(cx, cy);
    ctx.lineTo(1050, 660);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const [x, y] = [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius];
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
      ctx.stroke();
      const car = i % 2 ? t.haze : 0x3f9fb0;
      box(ctx, x - 22, y - 4, 44, 36, [6, 6, 18, 18], css(mix(car, t.skyBottom, 0.2)));
      glow(ctx, x, y - 8, 16, 0xfff3b0, 0.9);
      circle(ctx, x, y - 8, 3.5, 3.5, css(0xfffbe0));
    }
    circle(ctx, cx, cy, 24, 24, css(t.haze));
    for (const [x, y, w] of [[50, 400, 280], [380, 450, 220], [640, 500, 170]] as const) {
      const cloth = mix(t.haze, t.skyBottom, 0.1);
      box(ctx, x + 18, y, w - 36, H - y, 0, css(cloth));
      shape(ctx, [[x, y], [x + w / 2, y - 130], [x + w, y]], css(cloth));
      for (let i = 0; i < 6; i += 2) {
        const [a, b] = [x + (w * i) / 6, x + (w * (i + 1)) / 6];
        shape(ctx, [[a, y], [x + w / 2, y - 130], [b, y]], css(0xfff1dc, 0.45));
        box(ctx, x + 18 + ((w - 36) * i) / 6, y, (w - 36) / 6, H - y, 0, css(0xfff1dc, 0.22));
      }
      for (let i = 0; i < 7; i++) circle(ctx, x + (w * (i + 0.5)) / 7, y, w / 14, 12, css(i % 2 ? cloth : lighten(cloth, 0.45)));
      shape(ctx, [[x + w / 2, y - 130], [x + w / 2, y - 166], [x + w / 2 + 30, y - 154], [x + w / 2, y - 144]], css(0x7a3457));
    }
    for (const [y, sag] of [[250, 50], [190, 70]] as const) {
      for (let x = 0; x <= W; x += 40) {
        const drop = y + Math.sin(((x % 320) / 320) * Math.PI) * sag;
        shape(ctx, [[x, drop], [x + 18, drop + 2], [x + 9, drop + 22]], css([0xff6f91, 0x5fc9c0, 0xffe27a][(x / 40) % 3]!, 0.55));
      }
    }
    range(ctx, 650, 16, 2, mix(t.far, t.skyBottom, 0.2), t.far);
    for (let i = 0; i < 60; i++) glow(ctx, random() * W, 500 + random() * 190, 5, 0xfff3b0, 0.8);
  },
};

/** Everything behind the ledges, painted in arena coordinates. */
export function paintBackground(ctx: Ctx, mapId: string, theme: Theme): void {
  ctx.fillStyle = fade(ctx, 0, H, [[0, css(theme.skyTop)], [0.75, css(theme.skyBottom)], [1, css(lighten(theme.skyBottom, 0.15))]]);
  ctx.fillRect(0, 0, W, H);
  SCENERY[mapId]?.(ctx, theme, seeded(mapId.length * 613));
  // A touch of haze near the ground and shade in the corners keeps the players standing out.
  ctx.fillStyle = fade(ctx, 420, H, [[0, css(theme.skyBottom, 0)], [1, css(theme.skyBottom, 0.3)]]);
  ctx.fillRect(0, 420, W, H - 420);
  const edge = ctx.createRadialGradient(W / 2, H / 2, H * 0.55, W / 2, H / 2, W * 0.65);
  edge.addColorStop(0, css(0x1d2050, 0));
  edge.addColorStop(1, css(0x1d2050, 0.28));
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, W, H);
}
