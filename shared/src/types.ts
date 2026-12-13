import type { AbilityId } from './abilities.ts';
import type { AvatarId } from './avatars.ts';
import type { GlobalState, PlayerEffects } from './effects.ts';

export interface PingReply {
  /** The timestamp the client sent, echoed back. */
  clientTime: number;
  serverTime: number;
}

export type RoomPhase = 'WAITING' | 'STARTING' | 'IN_PROGRESS' | 'FINISHED';

export interface RoomSettings {
  maxPlayers: number;
  matchDurationSec: number;
  /** A map id, or "random". */
  map: string;
  mysteryBoxes: boolean;
  abilities: boolean;
  boxIntervalMinSec: number;
  boxIntervalMaxSec: number;
  maxActiveBoxes: number;
  /** Where boxes appear: at random, or in front of players as they run (harder). */
  boxPlacement: 'random' | 'path';
}

export interface LobbyPlayer {
  id: string;
  nickname: string;
  color: number;
  ready: boolean;
  ability: AbilityId;
  avatar: AvatarId;
  /** False while their connection is down and their place is being held. */
  connected: boolean;
}

export interface RoomState {
  code: string;
  phase: RoomPhase;
  hostId: string;
  players: LobbyPlayer[];
  settings: RoomSettings;
}

export interface RoomEntry {
  room: RoomState;
  /** Which player in the room is you. */
  playerId: string;
  /** Secret. Sending it back after a dropped connection returns you to your place. */
  sessionToken: string;
}

export interface ResumedSession {
  room: RoomState;
  playerId: string;
  /** Present if a match is counting down or running. */
  match?: MatchStart;
  /** Present if a match finished and its results are still current. */
  results?: PlayerResult[];
}

export interface PlayerInput {
  /** Increases by one each simulation step, so the server can say how far it has got. */
  seq: number;
  x: number;
  y: number;
}

export interface MatchPlayer {
  id: string;
  /** Absent when abilities are turned off. */
  ability?: AbilityId;
  nickname: string;
  color: number;
  avatar: AvatarId;
  x: number;
  y: number;
}

export interface MatchStart {
  mapId: string;
  countdownMs: number;
  players: MatchPlayer[];
  itId: string;
  durationSec: number;
  /** Set when returning to a match already under way. */
  itIds?: string[];
  boxes?: MysteryBox[];
}

export interface PlayerSnapshot {
  id: string;
  x: number;
  y: number;
  /** Highest input seq the server has applied for this player. */
  ack: number;
  score: number;
  /** Velocity, sent when not zero. */
  vx?: number;
  vy?: number;
  effects?: PlayerEffects;
  /** Connection lost: standing still and out of play until they return. */
  away?: boolean;
  /** Server tick when the ability can be used again. */
  abilityReadyTick?: number;
}

export interface MysteryBox {
  id: number;
  x: number;
  y: number;
}

export interface Snapshot {
  tick: number;
  players: PlayerSnapshot[];
  global?: GlobalState;
}

export type MatchEndReason = 'time' | 'not-enough-players';

export interface PlayerResult {
  id: string;
  nickname: string;
  color: number;
  avatar: AvatarId;
  score: number;
  tags: number;
  boxes: number;
  /** Seconds spent not being IT. */
  survivedSec: number;
  /** 1 is best; tied players share a rank. */
  rank: number;
}

export interface MatchEnd {
  reason: MatchEndReason;
  /** Empty when the match was cancelled. */
  results: PlayerResult[];
}
