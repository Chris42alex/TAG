import { ABANDONED_CARNIVAL } from './abandonedCarnival.ts';
import { HAUNTED_MANSION } from './hauntedMansion.ts';
import { LOST_JUNGLE } from './lostJungle.ts';
import type { MapDefinition } from './types.ts';

export const MAPS: readonly MapDefinition[] = [HAUNTED_MANSION, ABANDONED_CARNIVAL, LOST_JUNGLE];
export const findMap = (id: string): MapDefinition => MAPS.find((m) => m.id === id) ?? HAUNTED_MANSION;
/** Resolves the lobby setting, where "random" picks a different arena each match. */
export const chooseMap = (setting: string): MapDefinition =>
  setting === 'random' ? MAPS[Math.floor(Math.random() * MAPS.length)]! : findMap(setting);
