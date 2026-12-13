import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RULES, TICK_RATE, type LobbyPlayer, type Point } from '@tag/shared';
import { ScoreManager } from '../src/game/ScoreManager.ts';
import { TagManager } from '../src/game/TagManager.ts';

const at = (entries: Record<string, number>): Map<string, Point> =>
  new Map(Object.entries(entries).map(([id, x]) => [id, { x, y: 100 }]));
const run = (tags: TagManager, positions: Map<string, Point>, ticks: number) =>
  Array.from({ length: ticks }, () => tags.tick(positions));
const lobby = (...ids: string[]): LobbyPlayer[] => ids.map((id) => ({ id, nickname: id, color: 0, ready: false, ability: 'dash', avatar: 'sprout', connected: true }));

test('IT tags the nearest player in range the moment they touch', () => {
  const tags = new TagManager('it');
  assert.deepEqual(tags.tick(at({ it: 100, far: 150, near: 130 })).tagged, [{ taggerId: 'it', targetId: 'near' }]);
  assert.equal(tags.itId, 'near');
});

test('no tag out of range, and no flipping back and forth while still overlapping', () => {
  const tags = new TagManager('a');
  const apart = at({ a: 100, b: 101 + RULES.tagDistance });
  assert.ok(run(tags, apart, 60).every((o) => o.tagged.length === 0));
  run(tags, at({ a: 100, b: 130 }), 1);
  assert.equal(tags.itId, 'b');
  assert.ok(run(tags, at({ a: 100, b: 130 }), 90).every((o) => o.tagged.length === 0));
  // Coming back after parting, even a split second later, tags at once.
  run(tags, apart, 1);
  assert.equal(tags.tick(at({ a: 100, b: 130 })).tagged[0]?.targetId, 'a');
});

test('the new IT can tag someone else immediately', () => {
  const tags = new TagManager('a');
  tags.tick(at({ a: 100, b: 130, c: 400 }));
  assert.equal(tags.tick(at({ a: 100, b: 130, c: 160 })).tagged[0]?.targetId, 'c');
});

test('an escape needs a close chase, then staying clear, and pays once', () => {
  const tags = new TagManager('it');
  const hold = RULES.escapeSec * TICK_RATE;
  const clear = at({ it: 0, p: RULES.clearDistance + 10 });
  assert.ok(run(tags, clear, hold * 2).every((o) => o.escaped.length === 0), 'never chased');
  run(tags, at({ it: 0, p: RULES.chaseDistance - 10 }), 1);
  assert.ok(run(tags, clear, hold - 1).every((o) => o.escaped.length === 0));
  assert.deepEqual(tags.tick(clear).escaped, ['p']);
  assert.ok(run(tags, clear, hold * 2).every((o) => o.escaped.length === 0));
});

test('survival pays per full interval and restarts when you are tagged', () => {
  const scores = new ScoreManager(lobby('a', 'b'));
  const interval = RULES.survivalIntervalSec * TICK_RATE;
  for (let i = 0; i < interval - 1; i++) scores.survived('a');
  scores.tagged('b', 'a');
  scores.survived('a');
  assert.equal(scores.score('a'), 0);
  for (let i = 1; i < interval; i++) scores.survived('a');
  assert.equal(scores.score('a'), RULES.pointsPerSurvival);
  assert.equal(scores.score('b'), RULES.pointsPerTag);
});

test('ranking is by score, then tags, then shared', () => {
  const scores = new ScoreManager(lobby('escaper', 'tagger', 'c', 'd'));
  // 100 from one tag, against 105 from seven escapes.
  scores.tagged('tagger', 'c');
  for (let i = 0; i < 7; i++) scores.escaped('escaper');
  assert.deepEqual(
    scores.results().map((r) => [r.id, r.rank]),
    [['escaper', 1], ['tagger', 2], ['c', 3], ['d', 3]],
  );
});

test('two ITs reaching the same player at once make only one tag', () => {
  const tags = new TagManager('a');
  tags.setTemp('b');
  const positions = at({ a: 100, target: 130, b: 160 });
  const made = run(tags, positions, 30).flatMap((o) => o.tagged);
  assert.equal(made.length, 1);
  assert.equal(made[0]!.targetId, 'target');
});
