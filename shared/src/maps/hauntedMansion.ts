import { ledge, ramp, spawn } from './build.ts';
import type { MapDefinition } from './types.ts';

export const HAUNTED_MANSION: MapDefinition = {
  id: 'haunted-mansion',
  name: 'Haunted Mansion',
  platforms: [
    ledge(0, 570, 300),
    ledge(480, 570, 320),
    ledge(980, 570, 300),
    ledge(140, 450, 360),
    ledge(780, 450, 360),
    ledge(0, 330, 240),
    ledge(460, 330, 360),
    ledge(1040, 330, 240),
    ramp(240, 330, 400, 210),
    ledge(400, 210, 140),
    ledge(740, 210, 140),
    ramp(880, 210, 1040, 330),
    ledge(0, 100, 260),
    ledge(520, 100, 240),
    ledge(1020, 100, 260),
  ],
  spawnPoints: [
    spawn(80, 570),
    spawn(1200, 570),
    spawn(200, 450),
    spawn(1080, 450),
    spawn(100, 330),
    spawn(1180, 330),
    spawn(120, 100),
    spawn(1160, 100),
  ],
};
