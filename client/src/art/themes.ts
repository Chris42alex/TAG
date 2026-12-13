/** Colours per arena, shared by the in-game drawing and the lobby preview. No Phaser here. */
export interface Theme {
  skyTop: number;
  skyBottom: number;
  /** Scenery far behind the arena, two shades. */
  far: number;
  haze: number;
  grass: number;
  grassLight: number;
  soil: number;
  trunk: number;
  leaf: number;
  flower: number;
}

export const THEMES: Record<string, Theme> = {
  'haunted-mansion': {
    skyTop: 0x6f5fb8, skyBottom: 0xc79ad9, far: 0x4c3c8c, haze: 0x6a55ad,
    grass: 0x6fd3b0, grassLight: 0xc4f5dd, soil: 0x6a4a94, trunk: 0x3f2a5e, leaf: 0x8fe3c4, flower: 0xffd66b,
  },
  'abandoned-carnival': {
    skyTop: 0xf58a7b, skyBottom: 0xffd9a0, far: 0xd9687c, haze: 0xf0907f,
    grass: 0xffc94d, grassLight: 0xfff0b0, soil: 0x3f9fb0, trunk: 0x7a3457, leaf: 0x5fc9c0, flower: 0xff6f91,
  },
  'lost-jungle': {
    skyTop: 0x66a3ee, skyBottom: 0x86cdf2, far: 0x6288de, haze: 0x74a4e6,
    grass: 0x74c25a, grassLight: 0xc9ec8a, soil: 0xe4457c, trunk: 0x9c2a62, leaf: 0x6fe087, flower: 0xffd27a,
  },
};
export const themeOf = (mapId: string): Theme => THEMES[mapId] ?? THEMES['lost-jungle']!;
