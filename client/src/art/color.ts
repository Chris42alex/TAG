/** A CSS colour from a number like 0x66a3ee, optionally see-through. */
export const css = (color: number, alpha = 1) =>
  `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${alpha})`;

/** Towards `to` by `amount` (0..1). */
export function mix(color: number, to: number, amount: number): number {
  const channel = (shift: number) => {
    const from = (color >> shift) & 255;
    return Math.round(from + (((to >> shift) & 255) - from) * amount);
  };
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

export const lighten = (color: number, amount: number) => mix(color, 0xffffff, amount);
export const darken = (color: number, amount: number) => mix(color, 0x141436, amount);

export type Ctx = CanvasRenderingContext2D;

/** A top-to-bottom gradient. */
export function fade(ctx: Ctx, top: number, bottom: number, stops: [number, string][]): CanvasGradient {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
}

export function glow(ctx: Ctx, x: number, y: number, radius: number, color: number, alpha: number): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, css(color, alpha));
  gradient.addColorStop(1, css(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export function circle(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | number[], fill: string | CanvasGradient): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export function shape(ctx: Ctx, points: [number, number][], fill: string | CanvasGradient): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

/** The same scattering every time. */
export const seeded = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
