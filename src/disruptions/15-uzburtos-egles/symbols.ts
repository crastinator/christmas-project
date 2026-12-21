import { PALETTE } from '../../render/palette';

export interface CharmSymbol {
  /** Model in the kit: Charm_Fir_<model> with its _Bulbs, _Top and _Rim. */
  model: string;
  color: number;
  /** On the prompt; the variation selector keeps phones from drawing an emoji. */
  glyph: string;
}

/** The four spruces, left to right: told apart by symbol, place and note, not only by colour. */
export const SYMBOLS: readonly CharmSymbol[] = [
  { model: 'Heart', color: PALETTE.charmRed, glyph: '♥︎' },
  { model: 'Star', color: PALETTE.charmGold, glyph: '★︎' },
  { model: 'Snowflake', color: PALETTE.charmBlue, glyph: '❄︎' },
  { model: 'Moon', color: PALETTE.charmViolet, glyph: '☾︎' },
];
