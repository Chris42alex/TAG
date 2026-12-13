import { COUNTDOWN_MS, type MatchStart, chooseMap, MIN_PLAYERS, type MatchEnd } from '@tag/shared';
import type { Room } from '../rooms/Room.ts';
import type { GameServer } from '../socket/SocketHandlers.ts';
import { Match } from './Match.ts';

/** Owns the running matches, at most one per room. */
export class GameManager {
  private readonly matches = new Map<string, Match>();

  constructor(
    private readonly io: GameServer,
    private readonly countdownMs: number = COUNTDOWN_MS,
    /** Overrides the room's duration; used by tests. */
    private readonly durationSec?: number,
  ) {}

  matchOf(code: string): Match | undefined {
    return this.matches.get(code);
  }

  /** Returns why the match cannot start, or null once it has begun counting down. */
  start(room: Room, requesterId: string): string | null {
    const error = room.startError(requesterId);
    if (error) return error;
    room.phase = 'STARTING';
    const { code, players, settings } = room.toState();
    const options = { countdownMs: this.countdownMs, durationSec: this.durationSec ?? settings.matchDurationSec, boxes: settings, abilities: settings.abilities };
    const match = new Match(players, chooseMap(settings.map), options, {
      started: () => {
        room.phase = 'IN_PROGRESS';
        this.io.to(code).emit('game-started');
        this.io.to(code).emit('room-updated', room.toState());
      },
      // volatile: a late snapshot is useless, so drop it rather than queue it
      snapshot: (snapshot) => this.io.to(code).volatile.emit('game-state', snapshot),
      tagged: (taggerId, targetId) => this.io.to(code).emit('player-tagged', { taggerId, targetId }),
      itChanged: (itIds) => this.io.to(code).emit('it-changed', { itIds }),
      boxSpawned: (box) => this.io.to(code).emit('mystery-box-spawned', box),
      boxExpired: (boxId) => this.io.to(code).emit('mystery-box-expired', boxId),
      boxCollected: (boxId, playerId) => this.io.to(code).emit('mystery-box-collected', { boxId, playerId }),
      effect: (effect, playerId) => this.io.to(code).emit('effect-activated', { effect, playerId }),
      shieldUsed: (playerId) => this.io.to(code).emit('shield-used', { playerId }),
      abilityUsed: (playerId, ability) => this.io.to(code).emit('ability-activated', { playerId, ability }),
      timer: (remainingSec) => this.io.to(code).emit('timer-updated', { remainingSec }),
      finished: (results) => this.end(room, { reason: 'time', results }),
    });
    this.matches.set(code, match);
    this.io.to(code).emit('game-starting', match.start);
    this.io.to(code).emit('room-updated', room.toState());
    match.begin();
    return null;
  }

  input(room: Room | undefined, playerId: string, input: unknown): void {
    if (room) this.matches.get(room.code)?.input(playerId, input);
  }

  useAbility(room: Room | undefined, playerId: string): void {
    if (room) this.matches.get(room.code)?.useAbility(playerId);
  }

  setAway(room: Room, playerId: string, away: boolean): void {
    this.matches.get(room.code)?.setAway(playerId, away);
  }

  resume(room: Room, playerId: string): MatchStart | undefined {
    return this.matches.get(room.code)?.resume(playerId);
  }

  /** Call after the player has been removed from the room. */
  playerLeft(room: Room, playerId: string): void {
    const match = this.matches.get(room.code);
    if (!match) return;
    match.remove(playerId);
    if (room.size === 0) this.discard(room.code);
    else if (room.size < MIN_PLAYERS) this.end(room, { reason: 'not-enough-players', results: [] });
  }

  private end(room: Room, end: MatchEnd): void {
    if (!this.matches.has(room.code)) return;
    this.discard(room.code);
    room.lastResults = end.reason === 'time' ? end.results : undefined;
    room.endMatch(end.reason === 'time' ? 'FINISHED' : 'WAITING');
    this.io.to(room.code).emit('game-ended', end);
    this.io.to(room.code).emit('room-updated', room.toState());
  }

  stopAll(): void {
    for (const code of [...this.matches.keys()]) this.discard(code);
  }

  private discard(code: string): void {
    this.matches.get(code)?.stop();
    this.matches.delete(code);
  }
}
