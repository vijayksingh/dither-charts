import {inks} from '../inks';
import {palettes, type PaletteName} from '../palettes';
import type {Ramp} from './types';

/** Five hex colors, darkest to lightest: "#1b1730". */
export type PaletteColors = readonly [string, string, string, string, string];
/** A palette's name, your own five colors, or five for each kind of page. */
export type Palette = PaletteName | PaletteColors | {light: PaletteColors; dark: PaletteColors};

const build = (name: string, stops: readonly string[], rise: Ramp['rise']): Ramp => {
  const [deep, shadow, body, light, highlight] = stops;
  return {name, deep, shadow, body, light, highlight, stops, rise};
};

/** A dither-family palette as material roles, for a dark page. */
export const ramp = (name: PaletteName): Ramp => build(name, palettes[name], inks[name].rise.dark);

/** One string for a palette, whatever form it has. */
export const paletteKey = (p: Palette): string => (typeof p === 'string' ? p : 'light' in p ? `${p.light.join()}|${p.dark.join()}` : p.join());

/** Any palette as material roles, for a light page or a dark one. A custom one is named by its colors, so charts that share it share its patterns. */
export function rampFor(palette: Palette, onLight = false): Ramp {
  if (typeof palette === 'string') return onLight ? build(`${palette}-light`, inks[palette].light, inks[palette].rise.light) : ramp(palette);
  const five = 'light' in palette ? palette[onLight ? 'light' : 'dark'] : palette;
  const [, shadow, body, light, highlight] = five;
  return build(five.join('').replace(/#/g, '') + (onLight ? '-light' : ''), five, onLight ? [light, body, shadow] : [body, light, highlight]);
}

/** The five colors a picture is drawn in, darkest first: the inks between the ramp's own ends. */
export const pictureStops = ({deep, highlight, rise}: Ramp, onLight: boolean): readonly string[] => (onLight ? [deep, rise[2], rise[1], rise[0], highlight] : [deep, rise[0], rise[1], rise[2], highlight]);

/** A ramp for tiles, where tone is the value: quiet for little and the strongest ink for most, on either page. */
export const tileRamp = (r: Ramp, onLight: boolean): Ramp => build(`${r.name}-tile`, onLight ? [r.highlight, r.light, r.rise[1], r.rise[2], r.deep] : [r.deep, r.rise[0], r.rise[1], r.rise[2], r.highlight], r.rise);

/**
 * Each palette's selection hue: a neighbour across the wheel, so a selected
 * mark changes hue, not just lightness.
 */
export const SIGNAL: Record<PaletteName, PaletteName> = {
  tide: 'ember',
  ember: 'tide',
  moss: 'iris',
  iris: 'moss',
  ash: 'ember',
  mission: 'tide',
  arcana: 'iris',
  midnight: 'moss',
  noir: 'ember',
  pocket: 'riso',
  riso: 'moss',
  phosphor: 'tide',
  websafe: 'ember',
};
