import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  chooseMap,
  FLOOR_Y,
  MAPS,
  PLAYER_RADIUS as r,
  stepBody,
  surfaceY,
  type Body,
  type MapDefinition,
} from '@tag/shared';

/** The floor is surface 0, followed by the ledges. */
const surfaces = (map: MapDefinition) => [{ x: 0, y: FLOOR_Y, width: ARENA_WIDTH, height: 0 }, ...map.platforms];

const surfaceUnder = (map: MapDefinition, body: { x: number; y: number }) =>
  surfaces(map).findIndex(
    (s) => Math.abs(body.y + r - surfaceY(s, body.x)) < 1 && body.x + r / 2 > s.x && body.x - r / 2 < s.x + s.width,
  );

/** Places where something hangs so low over a surface that you cannot get past. */
function pockets(map: MapDefinition): string[] {
  const found: string[] = [];
  for (const above of map.platforms) {
    for (const below of surfaces(map)) {
      for (let x = 0; x < ARENA_WIDTH; x += 4) {
        const covers = (s: { x: number; width: number }) => x >= s.x - r / 2 && x <= s.x + s.width + r / 2;
        if (above === below || !covers(above) || !covers(below)) continue;
        const gap = surfaceY(below, x) - surfaceY(above, x);
        // Level enough to walk from one to the other, or room to stand and run underneath.
        if (gap > 14 && gap < above.height + r * 2 + 12) found.push(`${above.x},${above.y} at x ${x}: ${Math.round(gap)}`);
      }
    }
  }
  return found;
}

/** Plays out running and jumping from along one surface, using the real physics. */
function reachableFrom(map: MapDefinition, from: number): Set<number> {
  const surface = surfaces(map)[from]!;
  const found = new Set<number>();
  for (let x = Math.max(r, surface.x); x <= Math.min(ARENA_WIDTH - r, surface.x + surface.width); x += 20) {
    for (const run of [-1, 0, 1]) {
      for (const [y, wait] of [[0, 0], [-1, 0], [-1, 5], [-1, 9], [-1, 13]] as const) {
        let body: Body = { x, y: surfaceY(surface, x) - r, vx: 0, vy: 0 };
        for (let tick = 0; tick < 90; tick++) {
          body = stepBody(body, { x: tick < wait ? 0 : run, y: tick < 2 ? y : 0 }, map);
          const landed = body.vy === 0 ? surfaceUnder(map, body) : -1;
          if (landed >= 0) found.add(landed);
        }
      }
    }
  }
  return found;
}

function visit(start: number, next: readonly Set<number>[]): Set<number> {
  const seen = new Set([start]);
  for (const current of seen) for (const n of next[current]!) seen.add(n);
  return seen;
}

for (const map of MAPS) {
  test(`${map.name}: fair spawns and every ledge can be reached and left`, () => {
    assert.ok(map.spawnPoints.length >= 8);
    for (const s of map.spawnPoints) assert.ok(surfaceUnder(map, s) >= 0, `spawn ${s.x},${s.y} is in mid-air`);
    for (const p of map.platforms) {
      assert.ok(p.x >= 0 && p.x + p.width <= ARENA_WIDTH && p.y > r * 2 && p.y < ARENA_HEIGHT);
    }
    assert.deepEqual(pockets(map).slice(0, 5), []);
    const links = surfaces(map).map((_, i) => reachableFrom(map, i));
    const up = visit(0, links);
    assert.equal(up.size, links.length, `only ${[...up]} can be reached from the floor`);
    for (let i = 0; i < links.length; i++) assert.ok(visit(i, links).has(0), `stuck on surface ${i}`);
  });
}

test('random picks every map over time, and an id picks that map', () => {
  const picked = new Set(Array.from({ length: 300 }, () => chooseMap('random').id));
  assert.equal(picked.size, MAPS.length);
  assert.equal(chooseMap('lost-jungle').id, 'lost-jungle');
});
