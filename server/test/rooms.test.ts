import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { io, type Socket } from 'socket.io-client';
import { MAX_PLAYERS, type ClientToServerEvents, type RoomEntry, type ServerToClientEvents } from '@tag/shared';
import { createGameServer } from '../src/app.ts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const server = createGameServer({ graceMs: 0 });
const clients: Client[] = [];
let url = '';

before(async () => {
  await new Promise<void>((done) => server.httpServer.listen(0, done));
  url = `http://localhost:${(server.httpServer.address() as AddressInfo).port}`;
});
after(() => {
  clients.forEach((c) => c.disconnect());
  server.io.close();
});

async function connect(): Promise<Client> {
  const client: Client = io(url, { transports: ['websocket'], forceNew: true });
  clients.push(client);
  await new Promise<void>((done) => client.once('connect', () => done()));
  return client;
}

/** Waits for the first matching event, failing instead of hanging. */
function next<T = any>(client: Client, event: string, match: (value: T) => boolean = () => true): Promise<T> {
  return new Promise((resolve, reject) => {
    const socket = client as unknown as import('socket.io-client').Socket;
    const timer = setTimeout(() => reject(new Error(`no ${event} event`)), 2000);
    const listener = (value: T) => {
      if (!match(value)) return;
      clearTimeout(timer);
      socket.off(event, listener);
      resolve(value);
    };
    socket.on(event, listener);
  });
}

async function createRoom(nickname = 'Host') {
  const host = await connect();
  const created = next<RoomEntry>(host, 'room-created');
  host.emit('create-room', { nickname });
  return { host, ...(await created) };
}

async function join(code: string, nickname = 'Guest') {
  const client = await connect();
  const joined = next<RoomEntry>(client, 'room-joined');
  client.emit('join-room', { code, nickname });
  return { client, ...(await joined) };
}

test('eight players can join with a code, and the ninth is refused', async () => {
  const { room } = await createRoom();
  assert.match(room.code, /^[A-HJ-NP-Z2-9]{5}$/);
  let last = await join(room.code.toLowerCase(), 'Sam');
  for (let i = 2; i < MAX_PLAYERS; i++) last = await join(room.code, 'Sam');
  assert.equal(last.room.players.length, MAX_PLAYERS);
  assert.equal(new Set(last.room.players.map((p) => p.nickname)).size, MAX_PLAYERS);
  assert.equal(new Set(last.room.players.map((p) => p.color)).size, MAX_PLAYERS);

  const extra = await connect();
  const error = next(extra, 'error');
  extra.emit('join-room', { code: room.code, nickname: 'Late' });
  assert.equal(await error, 'That room is full');
});

test('wrong codes and started matches are refused', async () => {
  const client = await connect();
  let error = next(client, 'error');
  client.emit('join-room', { code: 'ZZZZZ', nickname: 'A' });
  assert.equal(await error, 'No room with that code');

  const { room } = await createRoom();
  server.rooms.find(room.code)!.phase = 'IN_PROGRESS';
  error = next(client, 'error');
  client.emit('join-room', { code: room.code, nickname: 'A' });
  assert.equal(await error, 'That match has already started');
});

test('ready status reaches everyone; only the host can change settings', async () => {
  const { host, room } = await createRoom();
  const guest = await join(room.code);

  let update = next(host, 'room-updated', (r: any) => r.players[1].ready);
  guest.client.emit('player-ready', true);
  await update;

  const error = next(guest.client, 'error');
  guest.client.emit('update-room-settings', { matchDurationSec: 60 });
  assert.equal(await error, 'Only the host can change settings');

  update = next(guest.client, 'room-updated', (r: any) => r.settings.matchDurationSec === 60);
  host.emit('update-room-settings', { matchDurationSec: 60 });
  await update;
});

test('bad payloads are rejected without crashing the server', async () => {
  const { host, room } = await createRoom();
  const raw = host as unknown as import('socket.io-client').Socket;
  const bad: [string, unknown?][] = [
    ['create-room'], ['create-room', { nickname: '   ' }], ['join-room', null], ['join-room', { code: 5, nickname: 'x' }],
    ['player-ready', 'yes'], ['update-room-settings', null], ['update-room-settings', { maxPlayers: 99 }],
    ['update-room-settings', { hostId: 'me' }], ['update-room-settings', { boxIntervalMinSec: 90, boxIntervalMaxSec: 10 }],
  ];
  for (const [event, payload] of bad) {
    const error = next(host, 'error');
    raw.emit(event, payload);
    await error;
  }
  assert.deepEqual(server.rooms.find(room.code)!.toState().settings, room.settings);
});

test('a leaving host hands over, and an empty room is deleted', async () => {
  const { host, room } = await createRoom();
  const second = await join(room.code, 'Second');
  const third = await join(room.code, 'Third');

  let update = next(third.client, 'room-updated', (r: any) => r.players.length === 2);
  host.disconnect();
  assert.equal(((await update) as any).hostId, second.playerId);

  update = next(third.client, 'room-updated', (r: any) => r.players.length === 1);
  second.client.emit('leave-room');
  assert.equal(((await update) as any).hostId, third.playerId);

  third.client.emit('leave-room');
  await new Promise((done) => setTimeout(done, 100));
  assert.equal(server.rooms.find(room.code), undefined);
});

test('moving to another room leaves the first one', async () => {
  const first = await createRoom();
  const second = await createRoom();
  const moved = next<RoomEntry>(first.host, 'room-joined');
  first.host.emit('join-room', { code: second.room.code, nickname: 'Mover' });
  assert.equal((await moved).room.players.length, 2);
  assert.equal(server.rooms.find(first.room.code), undefined);
});
