import { randomUUID } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type { ClientToServerEvents, LobbyPlayer, RoomEntry, ServerToClientEvents } from '@tag/shared';
import type { Room } from '../rooms/Room.ts';
import type { GameManager } from '../game/GameManager.ts';
import type { RoomManager } from '../rooms/RoomManager.ts';
import type { Sessions } from '../rooms/Sessions.ts';
import { cleanNickname } from '../rooms/validation.ts';

interface SocketData {
  playerId?: string;
}
export type GameServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

export interface Services {
  io: GameServer;
  rooms: RoomManager;
  games: GameManager;
  sessions: Sessions<GameSocket>;
  /** 0 removes a dropped player at once. */
  graceMs: number;
}

export function registerSocketHandlers({ io, rooms, games, sessions, graceMs }: Services, socket: GameSocket): void {
  // Stays the same across reconnections, unlike the socket's own id.
  socket.data.playerId = randomUUID();
  /** Empty once another window has taken this player over. */
  const me = () => socket.data.playerId ?? '';

  /** Tidies up after a player has been removed from `room`. */
  const departed = (room: Room, player: LobbyPlayer) => {
    sessions.revoke(player.id);
    io.to(room.code).emit('player-left', player);
    io.to(room.code).emit('room-updated', room.toState());
    games.playerLeft(room, player.id);
  };

  const remove = (playerId: string) => {
    const left = rooms.leave(playerId);
    if (left) departed(left.room, left.player);
  };

  const leave = () => {
    const room = rooms.roomOf(me());
    if (room) void socket.leave(room.code);
    remove(me());
  };

  const entry = (room: Room): RoomEntry => ({
    room: room.toState(),
    playerId: me(),
    sessionToken: sessions.issue(me(), socket),
  });

  /** Runs a lobby change for the sender's room, then tells everyone in it. */
  const inRoom = (change: (room: NonNullable<ReturnType<RoomManager['roomOf']>>) => string | null) => {
    const room = rooms.roomOf(me());
    if (!room) return void socket.emit('error', 'You are not in a room');
    const error = change(room);
    if (error) socket.emit('error', error);
    // Sent even after an error, so the sender's controls snap back to the real values.
    io.to(room.code).emit('room-updated', room.toState());
  };

  socket.on('ping-check', (clientTime, reply) => {
    if (typeof reply !== 'function') return;
    if (!Number.isFinite(clientTime)) return void socket.emit('error', 'Invalid ping payload');
    reply({ clientTime, serverTime: Date.now() });
  });

  socket.on('create-room', (payload) => {
    const nickname = cleanNickname(payload?.nickname);
    if (!nickname) return void socket.emit('error', 'Enter a nickname');
    leave();
    const { room } = rooms.create(me(), nickname);
    void socket.join(room.code);
    socket.emit('room-created', entry(room));
  });

  socket.on('join-room', (payload) => {
    const nickname = cleanNickname(payload?.nickname);
    if (!nickname) return void socket.emit('error', 'Enter a nickname');
    const current = rooms.roomOf(me());
    if (current && current === rooms.find(payload?.code)) return; // double click
    const result = rooms.join(me(), payload?.code, nickname);
    if ('error' in result) return void socket.emit('error', result.error);
    // Joined the new room; now tidy up the old one, if there was one.
    if (current) {
      const player = current.remove(me());
      rooms.discardIfEmpty(current);
      if (player) departed(current, player);
    }
    const { room, player } = result;
    socket.to(room.code).emit('player-joined', player);
    socket.to(room.code).emit('room-updated', room.toState());
    void socket.join(room.code);
    socket.emit('room-joined', entry(room));
  });

  socket.on('leave-room', leave);
  socket.on('player-ready', (ready) => inRoom((room) => room.setReady(me(), ready)));
  socket.on('update-room-settings', (changes) => inRoom((room) => room.updateSettings(me(), changes)));
  socket.on('select-ability', (ability) => inRoom((room) => room.selectAbility(me(), ability)));
  socket.on('select-avatar', (avatar) => inRoom((room) => room.selectAvatar(me(), avatar)));
  socket.on('use-ability', () => games.useAbility(rooms.roomOf(me()), me()));
  socket.on('start-game', () => inRoom((room) => games.start(room, me())));
  socket.on('request-rematch', () => inRoom((room) => games.start(room, me())));
  // Not through inRoom: this arrives 30 times a second and needs no lobby broadcast.
  socket.on('player-input', (input) => games.input(rooms.roomOf(me()), me(), input));
  socket.on('resume-session', (token) => {
    const playerId = sessions.lookup(token);
    const room = playerId ? rooms.roomOf(playerId) : undefined;
    if (!playerId || !room) return void socket.emit('session-expired');
    if (playerId !== me()) leave();

    // The server may not have noticed the old connection die yet; the newest one wins.
    const old = sessions.connectionOf(playerId);
    if (old && old !== socket) {
      old.data.playerId = undefined;
      old.emit('session-replaced');
      old.disconnect(true);
    }
    socket.data.playerId = playerId;
    sessions.attach(playerId, socket);
    room.setConnected(playerId, true);
    games.setAway(room, playerId, false);
    void socket.join(room.code);
    const match = games.resume(room, playerId);
    socket.emit('session-resumed', {
      room: room.toState(),
      playerId,
      ...(match && { match }),
      ...(room.phase === 'FINISHED' && { results: room.lastResults }),
    });
    socket.to(room.code).emit('room-updated', room.toState());
  });

  socket.on('disconnect', () => {
    const playerId = me();
    const room = rooms.roomOf(playerId);
    if (!room) return;
    if (graceMs <= 0) return remove(playerId);
    room.setConnected(playerId, false);
    games.setAway(room, playerId, true);
    io.to(room.code).emit('room-updated', room.toState());
    sessions.hold(playerId, graceMs, () => remove(playerId));
  });
}
