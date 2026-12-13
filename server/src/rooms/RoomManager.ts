import type { LobbyPlayer } from '@tag/shared';
import { Room } from './Room.ts';
import { generateRoomCode } from './RoomCodeGenerator.ts';

export type JoinResult = { room: Room; player: LobbyPlayer } | { error: string };

/** All active rooms, held in memory, and which room each connection is in. */
export class RoomManager {
  private readonly rooms = new Map<string, Room>();
  private readonly membership = new Map<string, Room>();

  get size(): number {
    return this.rooms.size;
  }

  roomOf(playerId: string): Room | undefined {
    return this.membership.get(playerId);
  }

  find(code: unknown): Room | undefined {
    return typeof code === 'string' ? this.rooms.get(code.trim().toUpperCase()) : undefined;
  }

  create(playerId: string, nickname: string): { room: Room; player: LobbyPlayer } {
    const room = new Room(generateRoomCode((code) => this.rooms.has(code)));
    this.rooms.set(room.code, room);
    this.membership.set(playerId, room);
    return { room, player: room.add(playerId, nickname) };
  }

  join(playerId: string, code: unknown, nickname: string): JoinResult {
    const room = this.find(code);
    if (!room) return { error: 'No room with that code' };
    const error = room.joinError();
    if (error) return { error };
    this.membership.set(playerId, room);
    return { room, player: room.add(playerId, nickname) };
  }

  discardIfEmpty(room: Room): void {
    if (room.isEmpty) this.rooms.delete(room.code);
  }

  /** Removes the player, deleting the room if it is now empty. */
  leave(playerId: string): { room: Room; player: LobbyPlayer } | undefined {
    const room = this.membership.get(playerId);
    this.membership.delete(playerId);
    const player = room?.remove(playerId);
    if (!room || !player) return undefined;
    if (room.isEmpty) this.rooms.delete(room.code);
    return { room, player };
  }
}
