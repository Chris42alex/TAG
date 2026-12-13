import type { AvatarId } from '@tag/shared';
import { box, circle, css, darken, lighten, shape, type Ctx } from './color.ts';

const INK = 0x22264a;
/** Matches PLAYER_RADIUS. */
const R = 24;

export interface Look {
  /** Where the face sits, relative to the middle of the body. */
  faceY: number;
  /** Ghosts float instead of walking. */
  feet: boolean;
  /** How much the top part sways, in degrees. */
  sway: number;
}

export const LOOKS: Record<AvatarId, Look> = {
  sprout: { faceY: -5, feet: true, sway: 1 },
  fox: { faceY: -3, feet: true, sway: 0.25 },
  frog: { faceY: -13, feet: true, sway: 0 },
  bot: { faceY: -4, feet: true, sway: 0.8 },
  cat: { faceY: -4, feet: true, sway: 0.25 },
  ghost: { faceY: -6, feet: false, sway: 0.5 },
};

/** Fills the current path with a lit, rounded look, then outlines it. */
function solid(ctx: Ctx, color: number, x: number, y: number, r: number): void {
  const gradient = ctx.createRadialGradient(x - r * 0.45, y - r * 0.55, r * 0.1, x, y, r * 1.35);
  gradient.addColorStop(0, css(lighten(color, 0.45)));
  gradient.addColorStop(0.5, css(color));
  gradient.addColorStop(1, css(darken(color, 0.3)));
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = css(INK);
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: number, angle = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  solid(ctx, color, x, y, Math.max(rx, ry));
}

function path(ctx: Ctx, points: [number, number][], color: number): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  solid(ctx, color, points[0]![0], points[0]![1], 16);
}

/** What sits behind the body and can sway: leaf, ears, eye bumps, aerial. Origin: top of the head. */
export function drawTop(ctx: Ctx, avatar: AvatarId, color: number): void {
  if (avatar === 'sprout') {
    box(ctx, -2, -10, 4, 14, 2, css(INK));
    oval(ctx, 8, -11, 10, 5.5, 0x63c95a, -0.35);
    oval(ctx, -6, -9, 6.5, 3.8, 0x9be564, 0.45);
  } else if (avatar === 'fox') {
    for (const side of [-1, 1]) {
      path(ctx, [[side * 21, 11], [side * 20, -15], [side * 4, 2]], color);
      shape(ctx, [[side * 17.5, 5], [side * 18, -8], [side * 9, 2]], css(0xfff4ea));
    }
  } else if (avatar === 'cat') {
    for (const side of [-1, 1]) {
      path(ctx, [[side * 20, 12], [side * 17, -9], [side * 3, 1]], color);
      shape(ctx, [[side * 16, 6], [side * 15, -3], [side * 9, 2]], css(0xff9dbb));
    }
  } else if (avatar === 'frog') {
    for (const side of [-1, 1]) oval(ctx, side * 11, 3, 10.5, 10.5, color);
  } else if (avatar === 'bot') {
    box(ctx, -2, -13, 4, 16, 2, css(INK));
    oval(ctx, 0, -14, 5.5, 5.5, 0xffd14d);
  }
}

export function drawBody(ctx: Ctx, avatar: AvatarId, color: number): void {
  ctx.beginPath();
  if (avatar === 'bot') {
    ctx.roundRect(-21, -22, 42, 43, 12);
  } else if (avatar === 'ghost') {
    ctx.moveTo(-20, 22);
    ctx.lineTo(-20, -4);
    ctx.bezierCurveTo(-20, -30, 20, -30, 20, -4);
    ctx.lineTo(20, 22);
    for (let x = 20; x > -20; x -= 13.34) ctx.quadraticCurveTo(x - 6.67, 12, x - 13.34, 22);
    ctx.closePath();
  } else {
    ctx.ellipse(0, -1, R * 0.9, R * 0.88, 0, 0, Math.PI * 2);
  }
  solid(ctx, color, 0, 0, R);

  if (avatar === 'fox') {
    circle(ctx, 0, 9, 14, 10, css(0xfff4ea, 0.95));
  } else if (avatar === 'bot') {
    box(ctx, -16, -15, 32, 22, 8, css(0xdff6ff, 0.95));
    for (const side of [-1, 1]) oval(ctx, side * 21, -2, 3.5, 7, darken(color, 0.15));
    for (const x of [-6, 0, 6]) circle(ctx, x, 14, 2, 2, css(INK, 0.6));
  } else {
    circle(ctx, 0, 9, R * 0.55, R * 0.4, css(0xffffff, avatar === 'ghost' ? 0.25 : 0.55));
  }
  circle(ctx, -10, -15, 5.5, 3.2, css(0xffffff, 0.75));
}

export function drawEyes(ctx: Ctx, avatar: AvatarId, shut = false): void {
  const apart = avatar === 'frog' ? 11 : 7.5;
  for (const side of [-1, 1]) {
    const x = side * apart;
    if (shut) {
      box(ctx, x - 5, -1.2, 10, 2.6, 1.3, css(INK));
      continue;
    }
    circle(ctx, x, 0, 6, 7.5, css(0xffffff));
    ctx.strokeStyle = css(INK, 0.55);
    ctx.lineWidth = 1;
    ctx.stroke();
    circle(ctx, x + 1, 1, 3.8, 4.4, css(INK));
    circle(ctx, x + 2.4, -1.2, 1.5, 1.5, css(0xffffff));
    circle(ctx, x - 0.3, 3, 0.8, 0.8, css(0xffffff));
  }
}

/** Mouth, cheeks and nose, around the same origin as the eyes. */
export function drawMouth(ctx: Ctx, avatar: AvatarId): void {
  if (avatar !== 'bot') for (const side of [-1, 1]) circle(ctx, side * 15, 8.5, 4, 2.6, css(0xff7aa2, 0.6));
  ctx.strokeStyle = css(INK);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (avatar === 'frog') {
    ctx.arc(0, 9, 10, 0.2 * Math.PI, 0.8 * Math.PI);
  } else if (avatar === 'cat') {
    ctx.arc(-3, 10, 3, 0, Math.PI);
    ctx.moveTo(6, 10);
    ctx.arc(3, 10, 3, 0, Math.PI);
  } else if (avatar === 'ghost') {
    ctx.ellipse(0, 12, 3, 4, 0, 0, Math.PI * 2);
  } else {
    ctx.arc(0, avatar === 'bot' ? 6 : 9, 4, 0.15 * Math.PI, 0.85 * Math.PI);
  }
  ctx.stroke();
  if (avatar === 'fox') circle(ctx, 0, 8, 2.8, 2, css(INK));
}

export function drawFoot(ctx: Ctx): void {
  oval(ctx, 0, 0, 8, 5, 0x3a3f70);
}

/** A whole character standing still, for menus. `size` is the canvas width and height in pixels. */
export function portrait(avatar: AvatarId, color: number, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const look = LOOKS[avatar];
  ctx.scale(size / 68, size / 68);
  ctx.translate(34, 40);
  const at = (x: number, y: number, draw: () => void) => {
    ctx.save();
    ctx.translate(x, y);
    draw();
    ctx.restore();
  };
  if (look.feet) for (const x of [-9, 9]) at(x, R - 4, () => drawFoot(ctx));
  at(0, -R + 3, () => drawTop(ctx, avatar, color));
  drawBody(ctx, avatar, color);
  at(0, look.faceY, () => {
    drawEyes(ctx, avatar);
    drawMouth(ctx, avatar);
  });
  return canvas;
}
