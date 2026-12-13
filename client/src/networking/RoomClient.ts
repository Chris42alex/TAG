import type {
  AbilityId,
  AvatarId,
  MatchEnd,
  MatchStart,
  ResumedSession,
  RoomEntry,
  RoomSettings,
  RoomState,
} from '@tag/shared';
import { savedAvatar } from '../ui/AvatarPicker.ts';
import { socket } from './SocketClient.ts';

export interface RoomListener {
  /** You are in a room, or the room changed. */
  room(state: RoomState, playerId: string): void;
  /** You are no longer in a room. */
  left(message?: string): void;
  notice(message: string): void;
  /** The connection dropped while you were in a room; your place is being held. */
  reconnecting(): void;
  resumed(session: ResumedSession): void;
  /** Someone new arrived in your room. */
  joined(): void;
  matchStarting(match: MatchStart, playerId: string): void;
  matchEnded(end: MatchEnd, playerId: string): void;
}

/** Per tab, and survives a reload, which phones often do when you switch apps. */
const TOKEN_KEY = 'tag.session';
const OFFLINE = 'Cannot reach the server. Try again in a moment.';

/** Turns socket events into "which room am I in" and sends lobby requests. */
export class RoomClient {
  private playerId: string | null = null;

  constructor(private readonly listener: RoomListener) {
    const enter = ({ room, playerId, sessionToken }: RoomEntry) => {
      socket.emit('select-avatar', savedAvatar()); // the character picked last time
      sessionStorage.setItem(TOKEN_KEY, sessionToken);
      this.playerId = playerId;
      listener.room(room, playerId);
    };
    socket.on('room-created', enter);
    socket.on('room-joined', enter);
    socket.on('room-updated', (room) => {
      // Ignore late updates from a room we have already left.
      if (this.playerId) listener.room(room, this.playerId);
    });
    socket.on('game-starting', (match) => {
      if (this.playerId) listener.matchStarting(match, this.playerId);
    });
    socket.on('game-ended', (end) => {
      if (this.playerId) listener.matchEnded(end, this.playerId);
    });
    socket.on('player-joined', (p) => {
      listener.joined();
      listener.notice(`${p.nickname} joined`);
    });
    socket.on('player-left', (p) => listener.notice(`${p.nickname} left`));
    socket.on('error', (message) => listener.notice(message));
    socket.on('disconnect', (reason) => {
      if (this.playerId) listener.reconnecting();
      // Socket.IO does not retry by itself when the server closes the connection.
      if (reason === 'io server disconnect') window.setTimeout(() => socket.connect(), 1000);
    });
    socket.on('connect', () => this.resume());
    socket.on('session-resumed', (session) => {
      this.playerId = session.playerId;
      listener.resumed(session);
    });
    socket.on('session-expired', () => this.forget('Your place in that room was not held. Join again with the code.'));
    socket.on('session-replaced', () => this.forget('This game was opened in another window.'));
    if (socket.connected) this.resume();
  }

  private resume(): void {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (token) socket.emit('resume-session', token);
  }

  private forget(message?: string): void {
    sessionStorage.removeItem(TOKEN_KEY);
    this.playerId = null;
    this.listener.left(message);
  }

  create(nickname: string): void {
    this.send(() => socket.emit('create-room', { nickname }));
  }

  join(code: string, nickname: string): void {
    this.send(() => socket.emit('join-room', { code, nickname }));
  }

  leave(): void {
    // Offline, there is nothing to send: the server frees the place when the wait runs out.
    if (socket.connected) socket.emit('leave-room');
    this.forget();
  }

  setReady(ready: boolean): void {
    this.send(() => socket.emit('player-ready', ready));
  }

  updateSettings(changes: Partial<RoomSettings>): void {
    this.send(() => socket.emit('update-room-settings', changes));
  }

  selectAvatar(avatar: AvatarId): void {
    this.send(() => socket.emit('select-avatar', avatar));
  }

  selectAbility(ability: AbilityId): void {
    this.send(() => socket.emit('select-ability', ability));
  }

  startGame(): void {
    this.send(() => socket.emit('start-game'));
  }

  rematch(): void {
    this.send(() => socket.emit('request-rematch'));
  }

  /** Socket.IO would queue messages while offline and replay them later; refuse instead. */
  private send(emit: () => void): void {
    if (socket.connected) emit();
    else this.listener.notice(OFFLINE);
  }
}
