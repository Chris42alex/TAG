import { ledge, ramp, spawn } from './build.ts';
import type { MapDefinition } from './types.ts';

export const ABANDONED_CARNIVAL: MapDefinition = {
  id: 'abandoned-carnival',
  name: 'Abandoned Carnival',
  platforms: [
    ledge(250, 570, 250),
    ledge(780, 570, 250),
    ledge(0, 450, 220),
    ledge(500, 450, 280),
    ledge(1060, 450, 220),
    ramp(180, 330, 420, 330),
    ramp(470, 330, 640, 240),
    ramp(640, 240, 810, 330),
    ledge(860, 330, 240),
    ledge(0, 210, 240),
    ledge(330, 210, 200),
    ledge(750, 210, 200),
    ledge(1040, 210, 240),
    ledge(150, 100, 220),
    ledge(540, 110, 200),
    ledge(910, 100, 220),
  ],
  spawnPoints: [
    spawn(40, 690),
    spawn(1240, 690),
    spawn(100, 450),
    spawn(1180, 450),
    spawn(80, 210),
    spawn(1200, 210),
    spawn(260, 100),
    spawn(1020, 100),
  ],
};
