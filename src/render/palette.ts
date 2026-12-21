/**
 * The one palette of the game (PLAN §10). Blender scripts in art/blender/ read this file, so the
 * models and the code always share the same colours.
 */
export const PALETTE = {
  snow: 0xf4f7fb,
  snowAlt: 0xe8eef6,
  plaza: 0xd6dfea,
  road: 0xb7a58c,
  shadowBlue: 0x9db4d3,
  pine: 0x2f5d50,
  pineDark: 0x224739,
  pineLight: 0x4a7f62,
  berry: 0xc8323c,
  berryDark: 0x8e2a30,
  warm: 0xffc874,
  gold: 0xe9b949,
  brass: 0xc9a24a,
  bronze: 0xb0703a,
  silver: 0xc8d2dc,
  wood: 0x8a5a3b,
  woodDark: 0x5e3b26,
  woodLight: 0xb07a4f,
  plaster: 0xe6d5bc,
  roofBlue: 0x3f5f8a,
  roofGreen: 0x2f6b4a,
  iron: 0x2b2f38,
  night: 0x1b2440,
  stone: 0x5d6678,
  stoneLight: 0x7a8396,
  ice: 0xbcd8ee,
  iceDeep: 0x7fa9cc,
  iceCrack: 0x496b8f,
  paper: 0xf1e6c8,
  ink: 0x3a4a78,
  flame: 0xff8a3c,
  reed: 0xa08c5a,
  skin: 0xf2c9a5,
  elfGreen: 0x3f7d4e,
  elfGreenDark: 0x2c5a39,
  straw: 0xe2c46a,
  presentGreen: 0x3f8f5a,
  reindeer: 0x8b5e3c,
  reindeerLight: 0xd9b48a,
  antler: 0xe8dcc0,
  coal: 0x22201e,
  carrot: 0xe07a2e,
  shard: 0xfff4d6,
  grinch: 0x6b8f3a,
  grinchDark: 0x4a6a24,
  /** Globe 3: cold teal-violet rock, rope, bridge ice, the abyss and its mist. */
  rockCold: 0x4a5472,
  rockColdLight: 0x6a7795,
  rockViolet: 0x4b4468,
  rope: 0xb5976a,
  iceBridge: 0xa8d2ea,
  abyss: 0x080c1c,
  mist: 0x7d8cb8,
  /** Globe 4: dark rock of the Ice Mountain, green-tinted ice, the Kūčių table's linen and wax. */
  caveRock: 0x363c4d,
  caveRockLight: 0x4d566b,
  caveIce: 0x9fdcc8,
  linen: 0xf2ede0,
  wax: 0xf4e3bc,
  ember: 0xff5a1f,
  grinchEye: 0xc6ff4a,
  grinchCloak: 0x3a2f2a,
  /** The finale: the grown Grinch's muzzle, and his brows and beard gone grey. */
  grinchLight: 0x8fa85c,
  grinchFrost: 0xb4bfa0,
  /** Santa's cheeks after a flight. */
  cheek: 0xe39a80,
  /** Trukdis #11: a spruce turned to ice, its lit and its deep facets. */
  iceSpell: 0x93d6f5,
  iceSpellDeep: 0x4696cc,
  /** Trukdis #15: the glass of the four enchanted spruces and the spell that shuts the way. */
  charmRed: 0xff3b3b,
  charmGold: 0xffc21f,
  charmBlue: 0x38a8ff,
  charmViolet: 0xb455ff,
  charmGreen: 0x5dff7a,
} as const;

export type PaletteName = keyof typeof PALETTE;

/** Sky and ground light inside a globe; hemisphere intensity before the Grinch darkens it. */
export interface GlobeLighting {
  sky: number;
  ground: number;
  moon: number;
  hemi: number;
}

export const LIGHTING: GlobeLighting = {
  sky: PALETTE.shadowBlue,
  ground: PALETTE.night,
  moon: 0xdfe8ff,
  hemi: 1.6,
};

/** Globe 4: the dark mountain at night; the lantern, the ember and the candle bring the light. */
export const CAVE_LIGHTING: GlobeLighting = {
  sky: 0x6f8fa3,
  ground: 0x1c2620,
  moon: 0x9fc9c0,
  hemi: 1.15,
};

/** Globe 3: colder and dimmer over the abyss. */
export const BRIDGES_LIGHTING: GlobeLighting = {
  sky: 0x9bc7df,
  ground: 0x322755,
  moon: 0xb9edf8,
  hemi: 1.25,
};
