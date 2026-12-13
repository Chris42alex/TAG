export type AbilityId = 'dash' | 'sprint' | 'vanish';

/**
 * To add an ability: add its id and an entry here, then handle it in `Match.useAbility`.
 * The lobby, cooldown, button and announcements pick it up from this list.
 */
export const ABILITIES: Record<AbilityId, { name: string; description: string; cooldownSec: number }> = {
  dash: { name: 'Dash', description: 'Burst sideways the way you are facing.', cooldownSec: 40 },
  sprint: { name: 'Sprint', description: 'Run faster for 4 seconds.', cooldownSec: 40 },
  vanish: { name: 'Short Invisibility', description: 'Disappear for 3 seconds.', cooldownSec: 40 },
};

export const ABILITY_TUNING = {
  dashDistance: 180,
  sprintFactor: 1.4,
  sprintSec: 4,
  vanishSec: 3,
} as const;

export const DEFAULT_ABILITY: AbilityId = 'dash';
export const isAbilityId = (value: unknown): value is AbilityId =>
  typeof value === 'string' && Object.hasOwn(ABILITIES, value);
