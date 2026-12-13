import type { AvatarId } from './avatars.ts';
import type {
  LobbyPlayer,
  MatchEnd,
  MatchStart,
  MysteryBox,
  PingReply,
  PlayerInput,
  ResumedSession,
  RoomEntry,
  RoomSettings,
  RoomState,
  Snapshot,
} from './types.ts';
import type { AbilityId } from './abilities.ts';
import type { EffectType } from './effects.ts';

/** The network contract. Gameplay events are added here phase by phase. */
export interface ClientToServerEvents {
  'ping-check': (clientTime: number, reply: (result: PingReply) => void) => void;
  'create-room': (payload: { nickname: string }) => void;
  'join-room': (payload: { code: string; nickname: string }) => void;
  'leave-room': () => void;
  'resume-session': (sessionToken: string) => void;
  'player-ready': (ready: boolean) => void;
  'update-room-settings': (changes: Partial<RoomSettings>) => void;
  'select-ability': (ability: AbilityId) => void;
  'select-avatar': (avatar: AvatarId) => void;
  'start-game': () => void;
  'use-ability': () => void;
  /** Host only: another match straight from the results screen. */
  'request-rematch': () => void;
  'player-input': (input: PlayerInput) => void;
}

export interface ServerToClientEvents {
  'room-created': (entry: RoomEntry) => void;
  'room-joined': (entry: RoomEntry) => void;
  'room-updated': (room: RoomState) => void;
  'session-resumed': (session: ResumedSession) => void;
  /** Your place was not held, for example because you were away too long. */
  'session-expired': () => void;
  /** Another window took over your place. */
  'session-replaced': () => void;
  'player-joined': (player: LobbyPlayer) => void;
  'player-left': (player: LobbyPlayer) => void;
  'game-starting': (match: MatchStart) => void;
  'game-started': () => void;
  'game-state': (snapshot: Snapshot) => void;
  'player-tagged': (tag: { taggerId: string; targetId: string }) => void;
  /** Everyone who is IT: usually one, two during Double Trouble. The first is the lasting one. */
  'it-changed': (change: { itIds: string[] }) => void;
  'mystery-box-spawned': (box: MysteryBox) => void;
  'mystery-box-expired': (boxId: number) => void;
  'mystery-box-collected': (collected: { boxId: number; playerId: string }) => void;
  'effect-activated': (activated: { effect: EffectType; playerId: string }) => void;
  'shield-used': (used: { playerId: string }) => void;
  'ability-activated': (used: { playerId: string; ability: AbilityId }) => void;
  'timer-updated': (timer: { remainingSec: number }) => void;
  'game-ended': (end: MatchEnd) => void;
  error: (message: string) => void;
}
