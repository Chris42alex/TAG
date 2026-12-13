import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import {
  ABILITIES,
  ABILITY_TUNING,
  DEFAULT_ROOM_SETTINGS,
  HAUNTED_MANSION as map,
  stepBody,
  type AbilityId,
  type LobbyPlayer,
  type PlayerSnapshot,
} from '@tag/shared';
import { Match, type MatchEvents } from '../src/game/Match.ts';
import { Room } from '../src/rooms/Room.ts';

const matches: Match[] = [];
after(() => matches.forEach((m) => m.stop()));
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function start(ability: AbilityId, abilities = true) {
  const lobby: LobbyPlayer[] = ['a', 'b'].map((id) => ({ id, nickname: id, color: 0, ready: false, ability, avatar: 'sprout', connected: true }));
  const used: string[] = [];
  let latest: PlayerSnapshot | undefined;
  const events: MatchEvents = {
    started() {},
    tagged() {},
    itChanged() {},
    boxSpawned() {},
    boxExpired() {},
    boxCollected() {},
    effect() {},
    shieldUsed() {},
    abilityUsed: (id, kind) => used.push(`${id}:${kind}`),
    timer() {},
    finished() {},
    snapshot: (s) => (latest = s.players.find((p) => p.id === 'a')),
  };
  const boxes = { ...DEFAULT_ROOM_SETTINGS, mysteryBoxes: false };
  const match = new Match(lobby, map, { countdownMs: 0, durationSec: 60, boxes, abilities }, events);
  matches.push(match);
  match.begin();
  await sleep(100);
  return { match, used, player: match.player('a')!, snapshot: () => latest! };
}

test('dash jumps forward, then has to cool down', async () => {
  const { match, used, player } = await start('dash');
  player.position = { x: 100, y: 660 };
  player.heading = { x: 1, y: 0 };
  match.useAbility('a');
  assert.ok(Math.abs(player.position.x - (100 + ABILITY_TUNING.dashDistance)) < 1e-6);
  match.useAbility('a');
  assert.ok(Math.abs(player.position.x - (100 + ABILITY_TUNING.dashDistance)) < 1e-6);
  assert.deepEqual(used, ['a:dash']);
});

test('dash carries you across the edge of the arena', async () => {
  const { match, player } = await start('dash');
  player.position = { x: 60, y: 666 };
  player.heading = { x: -1, y: 0 };
  match.useAbility('a');
  assert.ok(Math.abs(player.position.x - (1280 + 60 - ABILITY_TUNING.dashDistance)) < 1e-6);
});

test('a dash that cannot happen does not waste the cooldown', async () => {
  const { match, used, player } = await start('dash');
  match.useAbility('a'); // has not moved yet
  player.heading = { x: 1, y: 0 };
  match.activate('freeze', 'a');
  match.useAbility('a');
  assert.deepEqual(used, []);
});

test('sprint speeds you up and reports its cooldown', async () => {
  const { match, player, snapshot } = await start('sprint');
  match.useAbility('a');
  await sleep(150);
  const state = snapshot();
  assert.ok(state.effects?.sprintUntil);
  assert.ok(state.abilityReadyTick! > ABILITIES.sprint.cooldownSec * 30);
  const body = { ...player.position, vx: 0, vy: 0 };
  assert.ok(Math.abs(stepBody(body, { x: 1, y: 0 }, { ...map, platforms: [] }, state.effects).vx - 300 * 1.4) < 1e-9);
});

test('short invisibility hides you; unknown players and disabled abilities do nothing', async () => {
  const vanish = await start('vanish');
  vanish.match.useAbility('nobody');
  vanish.match.useAbility('a');
  assert.ok(vanish.match.effects.of('a')?.invisibleUntil);
  assert.deepEqual(vanish.used, ['a:vanish']);

  const off = await start('vanish', false);
  off.match.useAbility('a');
  assert.deepEqual(off.used, []);
  assert.equal(off.match.start.players[0]!.ability, undefined);
});

test('the lobby only accepts real abilities, and not during a match', () => {
  const room = new Room('ABCDE');
  room.add('a', 'A');
  assert.equal(room.selectAbility('a', 'vanish'), null);
  for (const bad of ['fly', 'toString', 5, undefined]) assert.equal(room.selectAbility('a', bad), 'Invalid request');
  assert.equal(room.toState().players[0]!.ability, 'vanish');
  room.phase = 'IN_PROGRESS';
  assert.equal(room.selectAbility('a', 'dash'), 'The match has already started');
});
