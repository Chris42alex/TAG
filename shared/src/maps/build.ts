import { PLAYER_RADIUS } from '../constants.ts';
import type { Ledge, Point } from './types.ts';

export const LEDGE_HEIGHT = 18;
export const ledge = (x: number, y: number, width: number): Ledge => ({ x, y, width, height: LEDGE_HEIGHT });
/** A sloped ledge from one end of its top edge to the other, left to right. */
export const ramp = (x1: number, y1: number, x2: number, y2: number): Ledge => ({
  ...ledge(x1, y1, x2 - x1),
  rise: y2 - y1,
});
/** Standing on the surface whose top is at `top`. */
export const spawn = (x: number, top: number): Point => ({ x, y: top - PLAYER_RADIUS });
