import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BOXES,
  DEFAULT_ROOM_SETTINGS,
  EFFECT_CATEGORIES,
  EFFECTS,
  FLOOR_Y,
  HAUNTED_MANSION as map,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  RULES,
  PATH_BOXES,
  stepBody,
  surfaceY,
  TICK_RATE,
  TICK_SECONDS,
  type Body,
  type EffectType,
  type LobbyPlayer,
  type MysteryBox,
  type PlayerEffects,
} from '@tag/shared';
import { EffectManager } from '../src/game/EffectManager.ts';
import { Match, type MatchEvents } from '../src/game/Match.ts';
import { MysteryBoxManager } from '../src/game/MysteryBoxManager.ts';
import { TagManager } from '../src/game/TagManager.ts';

const empty = { id: 'empty', name: 'Empty', platforms: [], spawnPoints: map.spawnPoints };
const still: Body = { x: 640, y: 200, vx: 0, vy: 0 };
const moveRight = (effects: PlayerEffects, body = still) => stepBody(body, { x: 1, y: 0 }, empty, effects).x - body.x;
const normal = PLAYER_SPEED * TICK_SECONDS;
const withMovement = (type: NonNullable<PlayerEffects['movement']>['type']): PlayerEffects => ({
  movement: { type, endTick: 999 },
});

test('speed, slow, freeze and reverse change movement as described', () => {
  assert.ok(Math.abs(moveRight(withMovement('speed')) - normal * BOXES.speedFactor) < 1e-9);
  assert.ok(Math.abs(moveRight(withMovement('slow')) - normal * BOXES.slowFactor) < 1e-9);
  assert.equal(moveRight(withMovement('freeze')), 0);
  assert.ok(Math.abs(moveRight(withMovement('reverse')) + normal) < 1e-9);
});

test('a trap holds you near where you were caught, and stops you jumping', () => {
  const effects: PlayerEffects = { movement: { type: 'trap', endTick: 999, anchor: { x: 640, y: 666 } } };
  let body: Body = { x: 640, y: 666, vx: 0, vy: 0 };
  for (let i = 0; i < 60; i++) body = stepBody(body, { x: 1, y: -1 }, empty, effects);
  assert.ok(Math.abs(body.x - 640 - BOXES.trapRadius) < 1e-6);
  assert.equal(body.y, 666);
});

test('gravity shift adds momentum and makes jumps floatier', () => {
  let body = stepBody(still, { x: 1, y: 0 }, empty, {}, 'gravity');
  assert.ok(body.x - still.x < normal, 'slow to get going');
  assert.ok(body.y - still.y < stepBody(still, { x: 1, y: 0 }, empty).y - still.y, 'falls more slowly');
  for (let i = 0; i < 20; i++) body = stepBody(body, { x: 1, y: 0 }, empty, {}, 'gravity');
  const gliding = stepBody(body, { x: 0, y: 0 }, empty, {}, 'gravity');
  assert.ok(gliding.x > body.x, 'keeps drifting after letting go');
});

test('one movement effect at a time, and everything expires', () => {
  const effects = new EffectManager();
  effects.apply('speed', 'a', 0, still);
  effects.apply('freeze', 'a', 0, still);
  effects.apply('shield', 'a', 0, still);
  effects.apply('invisible', 'a', 0, still);
  effects.apply('blackout', 'a', 0, still);
  assert.equal(effects.of('a')!.movement!.type, 'freeze');
  effects.expire(EFFECTS.freeze.durationSec * TICK_RATE);
  assert.equal(effects.of('a')!.movement, undefined);
  assert.ok(effects.of('a')!.shieldUntil);
  assert.equal(effects.expire(60 * TICK_RATE), 'blackout');
  assert.deepEqual(effects.of('a'), {});
});

test('selection never offers an impossible effect, and can offer all the others', () => {
  const all = EFFECT_CATEGORIES.flatMap((c) => c.effects);
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const sample = (effects: EffectManager, playerCount: number) =>
    new Set(Array.from({ length: 4000 }, () => effects.choose({ playerId: 'a', playerCount })));
  const fresh = new EffectManager(random);
  assert.equal(sample(fresh, 4).size, all.length);
  assert.ok(!sample(fresh, 2).has('double-trouble'));
  fresh.apply('shield', 'a', 0, still);
  fresh.apply('gravity', 'a', 0, still);
  const seen = sample(fresh, 4);
  for (const blocked of ['shield', 'gravity', 'blackout', 'double-trouble'] as EffectType[]) assert.ok(!seen.has(blocked));
});

function firstBox(boxes: MysteryBoxManager): MysteryBox {
  for (;;) {
    const box = boxes.tick([]);
    if (box) return box;
  }
}

test('boxes spawn on time, in free space, up to the limit', () => {
  const settings = { ...DEFAULT_ROOM_SETTINGS, boxIntervalMinSec: 5, boxIntervalMaxSec: 5, maxActiveBoxes: 3 };
  const boxes = new MysteryBoxManager(map, settings);
  for (let i = 0; i < 5 * TICK_RATE - 1; i++) assert.equal(boxes.tick([]), undefined);
  assert.ok(boxes.tick([]));
  for (let i = 0; i < 100 * TICK_RATE; i++) boxes.tick([]);
  assert.equal(boxes.active.length, 3);
  for (let i = 0; i < 300; i++) {
    const box = firstBox(new MysteryBoxManager(map, settings));
    const resting = [...map.platforms, { x: 0, y: FLOOR_Y, width: 1280 }].some(
      (p) => box.y === surfaceY(p, box.x) - PLAYER_RADIUS && box.x >= p.x && box.x <= p.x + p.width,
    );
    assert.ok(resting, `box in mid-air at ${box.x},${box.y}`);
  }
  const off = new MysteryBoxManager(map, { ...settings, mysteryBoxes: false });
  for (let i = 0; i < 100 * TICK_RATE; i++) assert.equal(off.tick([]), undefined);
});

test('a box is collected once, by the nearest player', () => {
  const boxes = new MysteryBoxManager(map, DEFAULT_ROOM_SETTINGS);
  boxes.spawnAt({ x: 100, y: 100 });
  const players = new Map([['far', { x: 130, y: 100 }], ['near', { x: 105, y: 100 }]]);
  assert.deepEqual(boxes.collect(players), [{ boxId: 1, playerId: 'near' }]);
  assert.deepEqual(boxes.collect(players), []);
});

test('a shield blocks one touch, and the next one tags', () => {
  const tags = new TagManager('it');
  const positions = new Map([['it', { x: 100, y: 100 }], ['p', { x: 120, y: 100 }]]);
  let shielded = true;
  const outcomes = [];
  const apart = new Map([['it', { x: 100, y: 100 }], ['p', { x: 400, y: 100 }]]);
  for (let i = 0; i < 4; i++) {
    // Touching, still touching, apart, touching again.
    const outcome = tags.tick(i === 2 ? apart : positions, () => shielded);
    if (outcome.blocked.length) shielded = false;
    outcomes.push(...outcome.blocked.map(() => 'blocked'), ...outcome.tagged.map(() => 'tagged'));
  }
  assert.deepEqual(outcomes, ['blocked', 'tagged']);
});

test('double trouble: a second IT tags, ITs cannot tag each other, and it ends', () => {
  const tags = new TagManager('a');
  tags.setTemp('b');
  const positions = new Map([['a', { x: 100, y: 100 }], ['b', { x: 500, y: 100 }], ['c', { x: 520, y: 100 }]]);
  tags.tick(positions);
  assert.deepEqual(tags.itIds, ['a', 'c'], 'the temporary role moved from b to c');
  tags.setTemp(undefined);
  assert.deepEqual(tags.itIds, ['a']);
});

test('inside a match, a box pays points and every effect can be triggered', async () => {
  const lobby: LobbyPlayer[] = ['a', 'b', 'c'].map((id) => ({ id, nickname: id, color: 0, ready: false, ability: 'dash', avatar: 'sprout', connected: true }));
  const seen: string[] = [];
  let score = 0;
  let collector = '';
  const events: MatchEvents = {
    started() {},
    tagged() {},
    itChanged: (ids) => seen.push(`it:${ids.length}`),
    boxSpawned() {},
    boxExpired() {},
    boxCollected: (_box, playerId) => (collector = playerId),
    effect: (effect) => seen.push(effect),
    shieldUsed() {},
    abilityUsed() {},
    timer() {},
    finished() {},
    snapshot: (s) => (score = s.players.find((p) => p.id === collector)?.score ?? score),
  };
  const match = new Match(lobby, map, { countdownMs: 0, durationSec: 60, boxes: DEFAULT_ROOM_SETTINGS, abilities: true }, events);
  match.begin();
  await new Promise((done) => setTimeout(done, 100));
  const id = match.start.players.find((p) => p.id !== match.start.itId)!.id;
  match.boxes.spawnAt(match.player(id)!.position);
  await new Promise((done) => setTimeout(done, 200));
  assert.equal(collector, id);
  assert.equal(score, BOXES.points);

  for (const effect of Object.keys(EFFECTS) as EffectType[]) match.activate(effect, id);
  match.stop();
  for (const effect of Object.keys(EFFECTS)) assert.ok(seen.includes(effect), `${effect} was not announced`);
  assert.ok(seen.includes('it:2'), 'double trouble made a second IT');
});

test('path placement: a box appears ahead of a runner, and goes away if dodged', () => {
  const settings = { ...DEFAULT_ROOM_SETTINGS, boxPlacement: 'path' as const };
  const boxes = new MysteryBoxManager(map, settings, () => 0);
  const running = new Map([['r', { x: 100, y: FLOOR_Y - PLAYER_RADIUS, vx: PLAYER_SPEED, vy: 0 }]]);
  const standing = new Map([['r', { ...running.get('r')!, vx: 0 }]]);
  const wait = PATH_BOXES.minSec * TICK_RATE;
  for (let i = 0; i < wait * 2; i++) assert.deepEqual(boxes.tickPath(standing).spawned, [], 'not while standing still');
  let spawned;
  for (let i = 0; i <= PATH_BOXES.runTicks && !spawned; i++) spawned = boxes.tickPath(running).spawned[0];
  assert.ok(spawned && spawned.x > 200 && spawned.y === FLOOR_Y - PLAYER_RADIUS, 'just ahead, at running height');
  assert.deepEqual(boxes.collect(running), [], 'not handed over the moment it appears');
  const expired = Array.from({ length: PATH_BOXES.lifeSec * TICK_RATE }, () => boxes.tickPath(standing).expired).flat();
  assert.deepEqual(expired, [spawned.id]);
  assert.equal(boxes.active.length, 0);
  assert.equal(boxes.tick([]), undefined, 'no random boxes in this mode');
});
