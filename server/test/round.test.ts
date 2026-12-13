import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import {
  RULES,
  type ClientToServerEvents,
  type MatchEnd,
  type MatchStart,
  type RoomEntry,
  type ServerToClientEvents,
} from '@tag/shared';
import { createGameServer } from '../src/app.ts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

const server = createGameServer({ countdownMs: 50, durationSec: 4, graceMs: 0 });
const clients: Client[] = [];
let url = '';
before(async () => {
  await new Promise<void>((done) => server.httpServer.listen(0, done));
  url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
});
after(() => {
  clients.forEach((c) => c.disconnect());
  server.games.stopAll();
  server.io.close();
});

async function connect() {
  const socket: Client = io(url, { transports: ['websocket'], forceNew: true });
  clients.push(socket);
  const seen = {
    entry: undefined as RoomEntry | undefined,
    start: undefined as MatchStart | undefined,
    tagged: [] as { taggerId: string; targetId: string }[],
    it: [] as string[][],
    timer: [] as number[],
    end: undefined as MatchEnd | undefined,
  };
  socket.on('room-created', (e) => (seen.entry = e));
  socket.on('room-joined', (e) => (seen.entry = e));
  socket.on('game-starting', (m) => (seen.start = m));
  socket.on('player-tagged', (t) => seen.tagged.push(t));
  socket.on('it-changed', (c) => seen.it.push(c.itIds));
  socket.on('timer-updated', (t) => seen.timer.push(t.remainingSec));
  socket.on('game-ended', (e) => (seen.end = e));
  await new Promise<void>((done) => socket.once('connect', () => done()));
  return { socket, seen };
}

async function room(size: number) {
  const host = await connect();
  host.socket.emit('create-room', { nickname: 'P1' });
  await sleep(50);
  const code = host.seen.entry!.room.code;
  const all = [host];
  for (let i = 2; i <= size; i++) {
    const guest = await connect();
    guest.socket.emit('join-room', { code, nickname: `P${i}` });
    all.push(guest);
    await sleep(30);
  }
  return { host, all, code };
}

test('a full round: tag, timer, results, then a rematch', async () => {
  const { host, all, code } = await room(2);
  host.socket.emit('start-game');
  await sleep(200);
  const itId = host.seen.start!.itId;
  const targetId = host.seen.start!.players.find((p) => p.id !== itId)!.id;

  // Put the two players side by side: the tag happens at once.
  const match = server.games.matchOf(code)!;
  match.player(targetId)!.position = { ...match.player(itId)!.position };
  await sleep(4500);

  for (const { seen } of all) {
    assert.deepEqual(seen.tagged, [{ taggerId: itId, targetId }]); // overlapping does not tag back
    assert.deepEqual(seen.it, [[targetId]]);
    assert.deepEqual(seen.timer, [4, 3, 2, 1, 0]);
    assert.equal(seen.end!.reason, 'time');
    assert.equal(seen.end!.results[0]!.id, itId);
    assert.equal(seen.end!.results[0]!.score, RULES.pointsPerTag);
    assert.equal(seen.end!.results[0]!.tags, 1);
  }
  assert.equal(server.rooms.find(code)!.phase, 'FINISHED');
  assert.equal(server.games.matchOf(code), undefined);

  host.seen.end = host.seen.start = undefined;
  host.socket.emit('request-rematch');
  await sleep(100);
  assert.ok(host.seen.start);
  assert.equal(server.rooms.find(code)!.phase, 'IN_PROGRESS');
});

test('if IT disconnects, someone else becomes IT and the match continues', async () => {
  const { host, all, code } = await room(3);
  host.socket.emit('start-game');
  await sleep(200);
  const itId = host.seen.start!.itId;
  const it = all.find((c) => c.seen.entry!.playerId === itId)!;
  const stayers = all.filter((c) => c !== it);
  it.socket.disconnect();
  await sleep(100);
  for (const { seen } of stayers) {
    assert.equal(seen.it.length, 1);
    assert.ok(stayers.some((c) => c.seen.entry!.playerId === seen.it[0]![0]));
  }
  assert.equal(server.rooms.find(code)!.phase, 'IN_PROGRESS');
});
