import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import {
  EFFECTS,
  TICK_RATE,
  type ClientToServerEvents,
  type EffectType,
  type MatchEnd,
  type RoomEntry,
  type RoomState,
  type ServerToClientEvents,
  type Snapshot,
} from '@tag/shared';
import { createGameServer } from '../src/app.ts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

const server = createGameServer({ countdownMs: 50, durationSec: 4, graceMs: 0 });
let url = '';
before(async () => {
  await new Promise<void>((done) => server.httpServer.listen(0, done));
  url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
});
after(() => {
  server.games.stopAll();
  server.io.close();
});

async function player(code?: string) {
  const socket: Client = io(url, { transports: ['websocket'], forceNew: true });
  const seen = {
    id: '',
    code: '',
    room: undefined as RoomState | undefined,
    snapshots: 0,
    last: undefined as Snapshot | undefined,
    bytes: 0,
    end: undefined as MatchEnd | undefined,
  };
  const enter = (e: RoomEntry) => Object.assign(seen, { id: e.playerId, code: e.room.code, room: e.room });
  socket.on('room-created', enter);
  socket.on('room-joined', enter);
  socket.on('room-updated', (room) => (seen.room = room));
  socket.on('game-state', (s) => {
    seen.snapshots++;
    seen.last = s;
    seen.bytes = Math.max(seen.bytes, JSON.stringify(s).length);
  });
  socket.on('game-ended', (end) => (seen.end = end));
  await new Promise<void>((done) => socket.once('connect', () => done()));
  if (code) socket.emit('join-room', { code, nickname: 'P' });
  else socket.emit('create-room', { nickname: 'P' });
  await sleep(30);
  return { socket, seen };
}

async function fullRoom() {
  const host = await player();
  const all = [host];
  for (let i = 1; i < 8; i++) all.push(await player(host.seen.code));
  return { host, all, code: host.seen.code };
}

/** Everyone sends input at the real rate, in changing directions. */
function moveAll(players: Awaited<ReturnType<typeof player>>[]) {
  let seq = 0;
  const timer = setInterval(() => {
    seq++;
    players.forEach((p, i) => {
      if (p.socket.connected) p.socket.emit('player-input', { seq, x: Math.cos(seq / 20 + i), y: Math.sin(seq / 25 + i) });
    });
  }, 1000 / TICK_RATE);
  return () => clearInterval(timer);
}

test('eight players: steady updates, small messages, effects running at the final whistle', async () => {
  const { host, all, code } = await fullRoom();
  host.socket.emit('start-game');
  await sleep(150);
  const stop = moveAll(all);
  await sleep(1000);
  const match = server.games.matchOf(code)!;
  // Every effect at once, on top of each other, with boxes being collected together.
  (Object.keys(EFFECTS) as EffectType[]).forEach((effect, i) => match.activate(effect, all[i % 8]!.seen.id));
  for (const p of all) match.boxes.spawnAt(match.player(p.seen.id)!.position);
  await sleep(3500);
  stop();

  for (const { seen } of all) {
    assert.equal(seen.end?.reason, 'time');
    assert.equal(seen.end!.results.length, 8);
    assert.ok(seen.snapshots >= 45, `only ${seen.snapshots} snapshots in 4 seconds`);
    assert.ok(seen.bytes < 3000, `snapshot of ${seen.bytes} bytes`);
  }
  console.log(`    largest snapshot: ${host.seen.bytes} bytes, ${host.seen.snapshots} received`);
  all.forEach((p) => p.socket.disconnect());
});

test('players dropping one by one, host first, never breaks the room', async () => {
  const { host, all, code } = await fullRoom();
  host.socket.emit('start-game');
  await sleep(150);
  const stop = moveAll(all);
  for (let i = 0; i < 6; i++) {
    all[i]!.socket.disconnect();
    await sleep(80);
    const survivor = all[7]!.seen;
    assert.equal(survivor.room!.players.length, 7 - i);
    assert.equal(survivor.room!.hostId, all[i + 1]!.seen.id);
  }
  assert.equal(server.rooms.find(code)!.phase, 'IN_PROGRESS');
  assert.equal(all[7]!.seen.last!.players.length, 2);
  all[6]!.socket.disconnect();
  await sleep(100);
  assert.equal(all[7]!.seen.end!.reason, 'not-enough-players');
  stop();
  all[7]!.socket.disconnect();
  await sleep(100);
  assert.equal(server.rooms.find(code), undefined);
});

test('repeated matches leave no timers or rooms behind', async () => {
  const timers = () => process.getActiveResourcesInfo().filter((r) => r === 'Timeout').length;
  await sleep(200);
  const rooms = server.rooms.size;
  const before = timers();
  for (let i = 0; i < 10; i++) {
    const host = await player();
    const guest = await player(host.seen.code);
    host.socket.emit('start-game');
    await sleep(150);
    host.socket.disconnect();
    guest.socket.disconnect();
    await sleep(50);
  }
  await sleep(500);
  assert.equal(server.rooms.size, rooms);
  assert.ok(timers() <= before + 1, `${timers()} timers, started with ${before}`);
});
