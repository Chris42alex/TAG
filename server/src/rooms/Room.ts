import {
  DEFAULT_ABILITY,
  DEFAULT_ROOM_SETTINGS,
  isAbilityId,
  isAvatarId,
  DEFAULT_AVATAR,
  MIN_PLAYERS,
  PLAYER_COLORS,
  type LobbyPlayer,
  type PlayerResult,
  type RoomPhase,
  type RoomSettings,
  type RoomState,
} from '@tag/shared';
import { applySettings } from './validation.ts';

/** One room's lobby rules. Knows nothing about sockets. */
export class Room {
  phase: RoomPhase = 'WAITING';
  hostId = '';
  /** Results of the match just played, for anyone who was away when it ended. */
  lastResults?: PlayerResult[];
  settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS };
  /** Insertion order is join order, which decides the next host. */
  private readonly players = new Map<string, LobbyPlayer>();

  constructor(readonly code: string) {}

  get size(): number {
    return this.players.size;
  }

  get isEmpty(): boolean {
    return this.players.size === 0;
  }

  /** Returns why this room cannot be joined, or null if it can. */
  joinError(): string | null {
    if (this.isPlaying) return 'That match has already started';
    if (this.players.size >= this.settings.maxPlayers) return 'That room is full';
    return null;
  }

  add(id: string, nickname: string): LobbyPlayer {
    const usedColors = new Set([...this.players.values()].map((p) => p.color));
    const player: LobbyPlayer = {
      id,
      nickname: this.uniqueNickname(nickname),
      color: PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0]!,
      ready: false,
      ability: DEFAULT_ABILITY,
      avatar: DEFAULT_AVATAR,
      connected: true,
    };
    this.players.set(id, player);
    if (this.players.size === 1) this.hostId = id;
    return player;
  }

  remove(id: string): LobbyPlayer | undefined {
    const player = this.players.get(id);
    if (!player) return undefined;
    this.players.delete(id);
    if (this.hostId === id) this.passHost();
    return player;
  }

  setConnected(id: string, connected: boolean): void {
    const player = this.players.get(id);
    if (!player) return;
    player.connected = connected;
    // A host who drops stays host: they may only have switched apps to share the code.
    // Hosting moves on if their place expires.
    if (!connected) player.ready = false;
  }

  /** To whoever has been here longest, preferring someone connected. */
  private passHost(): void {
    const all = [...this.players.values()];
    const host = all.find((p) => p.connected) ?? all[0];
    this.hostId = host?.id ?? '';
    if (host) host.ready = false; // the host starts the match instead of readying up
  }

  setReady(id: string, ready: unknown): string | null {
    const player = this.players.get(id);
    if (!player || typeof ready !== 'boolean') return 'Invalid request';
    if (this.isPlaying) return 'The match has already started';
    if (id === this.hostId) return 'The host does not need to ready up';
    player.ready = ready;
    return null;
  }

  selectAvatar(id: string, avatar: unknown): string | null {
    const player = this.players.get(id);
    if (!player || !isAvatarId(avatar)) return 'Invalid request';
    if (this.isPlaying) return 'You cannot change character during a match';
    player.avatar = avatar;
    return null;
  }

  selectAbility(id: string, ability: unknown): string | null {
    const player = this.players.get(id);
    if (!player || !isAbilityId(ability)) return 'Invalid request';
    if (this.isPlaying) return 'The match has already started';
    player.ability = ability;
    return null;
  }

  startError(id: string): string | null {
    if (id !== this.hostId) return 'Only the host can start the match';
    if (this.isPlaying) return 'The match has already started';
    if ([...this.players.values()].filter((p) => p.connected).length < MIN_PLAYERS) return 'A match needs at least 2 players';
    return null;
  }

  /** While FINISHED the room behaves like a lobby that still remembers it played. */
  get isPlaying(): boolean {
    return this.phase === 'STARTING' || this.phase === 'IN_PROGRESS';
  }

  endMatch(phase: 'WAITING' | 'FINISHED'): void {
    this.phase = phase;
    for (const player of this.players.values()) player.ready = false;
  }

  updateSettings(id: string, changes: unknown): string | null {
    if (id !== this.hostId) return 'Only the host can change settings';
    if (this.isPlaying) return 'Settings are locked during a match';
    const next = applySettings(this.settings, changes);
    if (!next) return 'Invalid settings';
    if (next.maxPlayers < this.players.size) return 'More players than that are already here';
    this.settings = next;
    return null;
  }

  toState(): RoomState {
    return {
      code: this.code,
      phase: this.phase,
      hostId: this.hostId,
      players: [...this.players.values()].map((p) => ({ ...p })),
      settings: { ...this.settings },
    };
  }

  private uniqueNickname(wanted: string): string {
    const taken = new Set([...this.players.values()].map((p) => p.nickname.toLowerCase()));
    let name = wanted;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${wanted} ${n}`;
    return name;
  }
}
