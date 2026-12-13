import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import {
  HAUNTED_MANSION as map,
  PLAYER_SPEED,
  reconcile,
  SnapshotBuffer,
  stepBody,
  type Body,
  TICK_RATE,
  TICK_SECONDS,
  type ClientToServerEvents,
  type MatchStart,
  type PlayerInput,
  type Point,
  type RoomEntry,
  type ServerToClientEvents,
  type Snapshot,
} from '@tag/shared';
import { createGameServer } from '../src/app.ts';
import { ServerPlayer } from '../src/game/MovementManager.ts';

const empty = { id: 'empty', name: 'Empty', platforms: [], spawnPoints: [] };
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

test('flooding inputs does not move a player any faster', () => {
  const player = new ServerPlayer('p', { x: 100, y: 666 });
  let seq = 0;
  for (let tick = 0; tick < TICK_RATE; tick++) {
    for (let i = 0; i < 20; i++) player.receive({ seq: ++seq, x: 1, y: 0 });
    player.tick(empty);
  }
  assert.ok(player.position.x - 100 <= PLAYER_SPEED + 1e-6);
});

test('huge, stale and malformed inputs are ignored or limited', () => {
  const player = new ServerPlayer('p', { x: 100, y: 666 });
  player.receive({ seq: 1, x: 1e9, y: 0 });
  player.tick(empty);
  assert.ok(Math.abs(player.position.x - (100 + PLAYER_SPEED * TICK_SECONDS)) < 1e-6);
  const after = { ...player.position };
  for (const bad of [null, 'x', { seq: 1, x: 1, y: 0 }, { seq: 2.5, x: 1, y: 0 }, { seq: 3, x: '1', y: 0 }]) {
    player.receive(bad);
  }
  player.tick(empty);
  assert.deepEqual(player.position, after);
});

test('prediction matches the server even when snapshots arrive late', () => {
  const spawn = map.spawnPoints[0]!;
  const server = new ServerPlayer('p', spawn);
  let predicted: Body = { ...spawn, vx: 0, vy: 0 };
  let pending: PlayerInput[] = [];
  const wire: PlayerInput[] = [];
  const replies: { x: number; y: number; vx: number; vy: number; ack: number }[] = [];
  for (let seq = 1; seq <= 300; seq++) {
    const input = { seq, x: seq % 90 < 45 ? 1 : -0.3, y: seq % 60 < 40 ? 0.8 : -1 };
    pending.push(input);
    predicted = stepBody(predicted, input, map);
    wire.push(input);
    if (wire.length > 5) server.receive(wire.shift()); // 5 ticks to the server
    server.tick(map);
    replies.push({ ...server.position, ...server.velocity, ack: server.ack });
    if (replies.length > 5) {
      const reply = replies.shift()!;
      const result = reconcile(reply, reply.ack, pending, map);
      assert.ok(Math.hypot(result.position.x - predicted.x, result.position.y - predicted.y) < 1e-6);
      pending = result.pending;
    }
  }
});

test('other players are interpolated between snapshots', () => {
  const buffer = new SnapshotBuffer();
  buffer.add({ tick: 30, players: [{ id: 'a', x: 0, y: 0, ack: 0, score: 0 }] });
  buffer.add({ tick: 60, players: [{ id: 'a', x: 100, y: 50, ack: 0, score: 0 }] });
  assert.deepEqual(buffer.sample('a', 1500), { x: 50, y: 25 });
  assert.deepEqual(buffer.sample('a', 0), { x: 0, y: 0 });
  assert.deepEqual(buffer.sample('a', 9999), { x: 100, y: 50 });
});

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
const server = createGameServer({ countdownMs: 100, graceMs: 0 });
let url = '';
const clients: Client[] = [];
before(async () => {
  await new Promise<void>((done) => server.httpServer.listen(0, done));
  url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
});
after(() => {
  clients.forEach((c) => c.disconnect());
  server.games.stopAll();
  server.io.close();
});

/** A client that records what it is sent. */
async function connect() {
  const socket: Client = io(url, { transports: ['websocket'], forceNew: true });
  clients.push(socket);
  const seen = {
    entry: undefined as RoomEntry | undefined,
    start: undefined as MatchStart | undefined,
    started: false,
    snapshots: [] as Snapshot[],
    errors: [] as string[],
    ended: [] as string[],
  };
  socket.on('room-created', (e) => (seen.entry = e));
  socket.on('room-joined', (e) => (seen.entry = e));
  socket.on('game-starting', (m) => (seen.start = m));
  socket.on('game-started', () => (seen.started = true));
  socket.on('game-state', (s) => seen.snapshots.push(s));
  socket.on('error', (e) => seen.errors.push(e));
  socket.on('game-ended', (r) => seen.ended.push(r.reason));
  await new Promise<void>((done) => socket.once('connect', () => done()));
  return { socket, seen };
}

async function lobbyOfTwo() {
  const host = await connect();
  host.socket.emit('create-room', { nickname: 'Host' });
  await sleep(50);
  const guest = await connect();
  guest.socket.emit('join-room', { code: host.seen.entry!.room.code, nickname: 'Guest' });
  await sleep(50);
  return { host, guest, code: host.seen.entry!.room.code };
}

test('a match: both see the movement, at the right speed, with the tick rate held', async () => {
  const { host, guest, code } = await lobbyOfTwo();
  guest.socket.emit('start-game');
  await sleep(50);
  assert.deepEqual(guest.seen.errors, ['Only the host can start the match']);

  host.socket.emit('start-game');
  await sleep(300);
  assert.ok(host.seen.started && guest.seen.started);
  assert.deepEqual(host.seen.start, guest.seen.start);

  const late = await connect();
  late.socket.emit('join-room', { code, nickname: 'Late' });

  const id = guest.seen.entry!.playerId;
  const from = guest.seen.start!.players.find((p) => p.id === id)!;
  for (let seq = 1; seq <= 6; seq++) guest.socket.emit('player-input', { seq, x: from.x < 640 ? 1 : -1, y: 0 });
  await sleep(400);
  assert.deepEqual(late.seen.errors, ['That match has already started']);
  for (const seen of [host.seen, guest.seen]) {
    const last = seen.snapshots.at(-1)!.players.find((p) => p.id === id)!;
    assert.equal(last.ack, 6);
    assert.ok(Math.abs(Math.abs(last.x - from.x) - 6 * PLAYER_SPEED * TICK_SECONDS) < 0.1);
  }

  // The tick rate holds despite imprecise timers.
  const first = host.seen.snapshots.at(-1)!.tick;
  await sleep(1000);
  const rate = host.seen.snapshots.at(-1)!.tick - first;
  assert.ok(rate >= TICK_RATE - 4 && rate <= TICK_RATE + 4, `ran ${rate} ticks in a second`);

});

test('a match is cancelled when fewer than two players remain', async () => {
  for (const delayMs of [20, 300]) { // during the countdown, then during play
    const { host, guest, code } = await lobbyOfTwo();
    host.socket.emit('start-game');
    await sleep(delayMs);
    guest.socket.disconnect();
    await sleep(300);
    assert.deepEqual(host.seen.ended, ['not-enough-players']);
    assert.equal(server.rooms.find(code)!.phase, 'WAITING');
  }
});
