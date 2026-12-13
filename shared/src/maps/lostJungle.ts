import { ledge, ramp, spawn } from './build.ts';
import type { MapDefinition } from './types.ts';

export const LOST_JUNGLE: MapDefinition = {
  id: 'lost-jungle',
  name: 'Lost Jungle',
  platforms: [
    ledge(120, 570, 320),
    ledge(840, 570, 300),
    ledge(0, 450, 220),
    ledge(520, 450, 240),
    ramp(760, 450, 920, 330),
    ledge(920, 330, 240),
    ledge(240, 330, 260),
    ledge(0, 210, 180),
    ledge(440, 210, 360),
    ledge(1060, 210, 220),
    ledge(180, 90, 220),
    ledge(600, 90, 200),
    ramp(890, 90, 1020, 165),
  ],
  spawnPoints: [
    spawn(40, 690),
    spawn(1220, 690),
    spawn(60, 450),
    spawn(1100, 330),
    spawn(80, 210),
    spawn(1200, 210),
    spawn(270, 90),
    spawn(720, 90),
  ],
};
