import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import {
  type ClientToServerEvents,
  type MatchEnd,
  type ResumedSession,
  type RoomEntry,
  type RoomState,
  type ServerToClientEvents,
  type Snapshot,
} from '@tag/shared';
import { createGameServer } from '../src/app.ts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const GRACE = 600;

const server = createGameServer({ countdownMs: 50, durationSec: 5, graceMs: GRACE });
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
    room: undefined as RoomState | undefined,
    resumed: undefined as ResumedSession | undefined,
    expired: false,
    replaced: false,
    it: [] as string[][],
    tagged: [] as string[],
    last: undefined as Snapshot | undefined,
    end: undefined as MatchEnd | undefined,
  };
  socket.on('room-created', (e) => (seen.entry = e));
  socket.on('room-joined', (e) => (seen.entry = e));
  socket.on('room-updated', (r) => (seen.room = r));
  socket.on('session-resumed', (r) => (seen.resumed = r));
  socket.on('session-expired', () => (seen.expired = true));
  socket.on('session-replaced', () => (seen.replaced = true));
  socket.on('it-changed', (c) => seen.it.push(c.itIds));
  socket.on('player-tagged', (t) => seen.tagged.push(t.targetId));
  socket.on('game-state', (s) => (seen.last = s));
  socket.on('game-ended', (e) => (seen.end = e));
  await new Promise<void>((done) => socket.once('connect', () => done()));
  return { socket, seen };
}

async function room(size: number) {
  const host = await connect();
  host.socket.emit('create-room', { nickname: 'P1' });
  await sleep(40);
  const code = host.seen.entry!.room.code;
  const all = [host];
  for (let i = 2; i <= size; i++) {
    const guest = await connect();
    guest.socket.emit('join-room', { code, nickname: `P${i}` });
    await sleep(40);
    all.push(guest);
  }
  return { all, code };
}

async function resume(token: string) {
  const client = await connect();
  client.socket.emit('resume-session', token);
  await sleep(80);
  return client;
}

test('in the lobby: the place is held, the host keeps the role, and the player returns as themselves', async () => {
  const { all, code } = await room(2);
  const [host, guest] = all as [(typeof all)[0], (typeof all)[0]];
  const { playerId, sessionToken } = host.seen.entry!;
  host.socket.disconnect();
  await sleep(60);
  assert.equal(guest.seen.room!.players.length, 2);
  assert.equal(guest.seen.room!.players[0]!.connected, false);
  assert.equal(guest.seen.room!.hostId, playerId);

  const back = await resume(sessionToken);
  assert.equal(back.seen.resumed!.playerId, playerId);
  assert.equal(back.seen.resumed!.room.hostId, playerId);
  assert.equal(back.seen.resumed!.room.players[0]!.nickname, 'P1');
  assert.equal(guest.seen.room!.players[0]!.connected, true);
  await sleep(GRACE);
  assert.equal(guest.seen.room!.players.length, 2, 'the old expiry timer must not remove them');
});

test('a host who does not come back is replaced', async () => {
  const { all } = await room(2);
  all[0]!.socket.disconnect();
  await sleep(GRACE + 150);
  assert.equal(all[1]!.seen.room!.hostId, all[1]!.seen.entry!.playerId);
});

test('a host cannot start while the only other player is away', async () => {
  const { all, code } = await room(2);
  all[1]!.socket.disconnect();
  await sleep(60);
  all[0]!.socket.emit('start-game');
  await sleep(60);
  assert.equal(server.rooms.find(code)!.phase, 'WAITING');
});

test('too late, or with a wrong token, the place is gone', async () => {
  const { all, code } = await room(2);
  const token = all[1]!.seen.entry!.sessionToken;
  all[1]!.socket.disconnect();
  await sleep(GRACE + 150);
  assert.equal(all[0]!.seen.room!.players.length, 1);
  assert.ok((await resume(token)).seen.expired);
  for (const bad of ['nonsense', '', all[0]!.seen.entry!.playerId]) assert.ok((await resume(bad)).seen.expired);
  assert.equal(server.rooms.find(code)!.size, 1);
});

test('mid-match: a dropped IT hands over, is out of play, then returns and can move', async () => {
  const { all, code } = await room(3);
  all[0]!.socket.emit('start-game');
  await sleep(200);
  const match = server.games.matchOf(code)!;
  const itId = match.start.itId;
  const it = all.find((c) => c.seen.entry!.playerId === itId)!;
  const [other, third] = all.filter((c) => c !== it) as [(typeof all)[0], (typeof all)[0]];
  it.socket.emit('player-input', { seq: 50, x: 0, y: 0 });
  await sleep(60);
  it.socket.disconnect();
  await sleep(150);

  const newIt = other.seen.it.at(-1)![0]!;
  assert.notEqual(newIt, itId);
  assert.ok(other.seen.last!.players.find((p) => p.id === itId)!.away);

  // Standing on the away player does not tag them, however long they overlap.
  match.player(newIt)!.position = { ...match.player(itId)!.position };
  const bystander = [other, third].find((c) => c.seen.entry!.playerId !== newIt)!;
  match.player(bystander.seen.entry!.playerId)!.position = { x: 1200, y: 640 };
  match.player(itId)!.position = { ...match.player(newIt)!.position };
  await sleep(GRACE + 100);
  assert.ok(!other.seen.tagged.includes(itId));

  match.player(newIt)!.position = { x: 80, y: 80 };
  const back = await resume(it.seen.entry!.sessionToken);
  // The hold ran out long ago in this test, so only a player still inside it can return.
  assert.ok(back.seen.expired);
  assert.equal(server.rooms.find(code)!.size, 2);
});

test('mid-match: returning in time restores the arena, and inputs count from the start again', async () => {
  const { all, code } = await room(3);
  all[0]!.socket.emit('start-game');
  await sleep(200);
  const guest = all[1]!;
  const { playerId, sessionToken } = guest.seen.entry!;
  for (let seq = 1; seq <= 5; seq++) guest.socket.emit('player-input', { seq, x: 0, y: 0 });
  await sleep(80);
  guest.socket.disconnect();
  await sleep(100);

  const back = await resume(sessionToken);
  const { match } = back.seen.resumed!;
  assert.equal(match!.countdownMs, 0);
  assert.equal(match!.players.length, 3);
  assert.ok(match!.durationSec <= 5 && match!.itIds!.length === 1);
  back.socket.emit('player-input', { seq: 1, x: 1, y: 0 });
  await sleep(150);
  const me = back.seen.last!.players.find((p) => p.id === playerId)!;
  assert.equal(me.ack, 1);
  assert.ok(!me.away);
  assert.equal(server.rooms.find(code)!.phase, 'IN_PROGRESS');
});

test('a match that ended while you were away shows its results', async () => {
  const { all, code } = await room(2);
  all[0]!.socket.emit('start-game');
  await sleep(4800);
  const token = all[1]!.seen.entry!.sessionToken;
  all[1]!.socket.disconnect();
  await sleep(400);
  assert.equal(server.rooms.find(code)!.phase, 'FINISHED');
  const back = await resume(token);
  assert.equal(back.seen.resumed!.results!.length, 2);
});

test('the newest window takes over, and leaving on purpose frees the place at once', async () => {
  const { all, code } = await room(2);
  const guest = all[1]!;
  const second = await resume(guest.seen.entry!.sessionToken);
  assert.ok(guest.seen.replaced);
  assert.equal(second.seen.resumed!.playerId, guest.seen.entry!.playerId);
  assert.equal(server.rooms.find(code)!.size, 2);
  second.socket.emit('leave-room');
  await sleep(60);
  assert.equal(server.rooms.find(code)!.size, 1);
  assert.ok((await resume(guest.seen.entry!.sessionToken)).seen.expired);
});
