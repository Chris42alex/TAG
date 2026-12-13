import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ARENA_WIDTH,
  distanceBetween,
  FLOOR_Y,
  PLAYER_RADIUS as r,
  PLAYER_SPEED,
  sanitizeInput,
  stepBody,
  surfaceY,
  TICK_SECONDS,
  type Body,
  type MapDefinition,
  type MoveInput,
} from '@tag/shared';

const LEDGE = { x: 500, y: 570, width: 200, height: 18 };
const map: MapDefinition = { id: 'test', name: 'Test', platforms: [LEDGE], spawnPoints: [] };
const at = (x: number, top: number): Body => ({ x, y: top - r, vx: 0, vy: 0 });
const run = (body: Body, input: MoveInput, ticks: number) => {
  for (let i = 0; i < ticks; i++) body = stepBody(body, input, map);
  return body;
};
const IDLE = { x: 0, y: 0 };
const JUMP = { x: 0, y: -1 };

test('running speed is the same whether or not you hold jump or down', () => {
  for (const y of [0, -1, 0.6]) {
    const next = stepBody(at(100, FLOOR_Y), { x: 1, y }, map);
    assert.ok(Math.abs(next.x - 100 - PLAYER_SPEED * TICK_SECONDS) < 1e-9);
  }
});

test('invalid and oversized input is limited', () => {
  assert.deepEqual(sanitizeInput({ x: NaN, y: 1 }), { x: 0, y: 0 });
  assert.deepEqual(sanitizeInput({ x: 100, y: -100 }), { x: 1, y: -1 });
});

test('a jump goes up, comes back down, and cannot be repeated in mid-air', () => {
  let body = stepBody(at(100, FLOOR_Y), JUMP, map);
  let highest = body.y;
  for (let i = 0; i < 40; i++) {
    body = stepBody(body, i === 5 ? JUMP : IDLE, map);
    highest = Math.min(highest, body.y);
  }
  const rise = FLOOR_Y - r - highest;
  assert.ok(rise > 130 && rise < 200, `rose ${rise}`);
  assert.equal(body.y, FLOOR_Y - r);
});

test('ledges are solid from below and from above', () => {
  let body = stepBody(at(600, FLOOR_Y), JUMP, map);
  let highest = body.y;
  for (let i = 0; i < 40; i++) {
    body = stepBody(body, IDLE, map);
    highest = Math.min(highest, body.y);
  }
  assert.ok(Math.abs(highest - (LEDGE.y + LEDGE.height + r)) < 1e-6, `head stopped at ${highest}`);
  assert.equal(body.y, FLOOR_Y - r);

  const onTop = at(600, LEDGE.y);
  assert.equal(run(onTop, IDLE, 30).y, LEDGE.y - r, 'stays there');
  assert.equal(run(onTop, { x: 0, y: 1 }, 30).y, LEDGE.y - r, 'pressing down does not drop you through');
});

test('you can jump round the end of a ledge and land on top, but not pass through its side', () => {
  // From beside it: rise first, then steer over.
  let body = stepBody(at(470, FLOOR_Y), JUMP, map);
  body = run(body, IDLE, 8);
  body = run(body, { x: 1, y: 0 }, 6);
  body = run(body, IDLE, 30);
  assert.equal(body.y, LEDGE.y - r);

  // Level with the ledge, running at its end stops you there.
  const side = stepBody({ x: LEDGE.x - 14, y: LEDGE.y + 9, vx: 0, vy: 0 }, { x: 1, y: 0 }, map);
  assert.equal(side.x, LEDGE.x - 14);
});

test('walking off the end of a ledge makes you fall', () => {
  const body = run(at(690, LEDGE.y), { x: 1, y: 0 }, 30);
  assert.equal(body.y, FLOOR_Y - r);
});

test('running off one side brings you in at the other', () => {
  const left = run(at(5, FLOOR_Y), { x: -1, y: 0 }, 1);
  assert.equal(left.x, ARENA_WIDTH - 5);
  assert.equal(run(left, { x: 1, y: 0 }, 1).x, 5);
  assert.equal(distanceBetween({ x: 10, y: 100 }, { x: ARENA_WIDTH - 10, y: 100 }), 20);
  assert.ok(run({ x: 100, y: 30, vx: 0, vy: -900 }, IDLE, 1).y >= r);
});

test('slopes are climbed and descended without leaving them, and can be jumped from', () => {
  const slope = { x: 300, y: 600, width: 200, height: 18, rise: -120 };
  const hill: MapDefinition = { ...map, platforms: [slope] };
  const on = (x: number) => ({ x, y: surfaceY(slope, x) - r, vx: 0, vy: 0 });
  for (const [from, direction] of [[320, 1], [480, -1]] as const) {
    let body: Body = on(from);
    for (let i = 0; i < 12; i++) {
      body = stepBody(body, { x: direction, y: 0 }, hill);
      assert.ok(Math.abs(body.y - on(body.x).y) < 1e-6, `left the slope at ${body.x},${body.y}`);
      assert.equal(body.vy, 0);
    }
  }
  assert.ok(stepBody(on(400), JUMP, hill).y < on(400).y - 20);
});

test('walking carries you from the floor or a level ledge up onto a slope', () => {
  const flat = { x: 100, y: 570, width: 200, height: 18 };
  const up = { x: 300, y: 570, width: 160, height: 18, rise: -120 };
  const steps = { x: 700, y: 690, width: 160, height: 18, rise: -120 };
  const hill: MapDefinition = { ...map, platforms: [flat, up, steps] };
  for (const [start, top] of [[at(250, 570), up], [at(660, FLOOR_Y), steps]] as const) {
    let body: Body = start;
    for (let i = 0; i < 16; i++) body = stepBody(body, { x: 1, y: 0 }, hill);
    assert.ok(Math.abs(body.y + r - surfaceY(top, body.x)) < 1e-6 && body.y + r < start.y + r - 40, `at ${body.x},${body.y}`);
  }
});
