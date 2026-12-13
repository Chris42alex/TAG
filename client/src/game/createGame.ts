import Phaser from 'phaser';
import type { ArenaSession } from './ArenaSession.ts';
import { gameConfig } from './GameConfig.ts';

/** Everything that needs Phaser sits behind this module, so the menu loads without it. */
export function createGame(session: ArenaSession): Phaser.Game {
  return new Phaser.Game({ ...gameConfig, callbacks: { preBoot: (game) => game.registry.set('session', session) } });
}
