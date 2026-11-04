import {palettes, type PaletteName} from '../palettes';
import type {Ramp} from './types';

/** A dither-family palette as material roles. */
export function ramp(name: PaletteName): Ramp {
  const [deep, shadow, body, light, highlight] = palettes[name];
  return {name, deep, shadow, body, light, highlight, stops: palettes[name]};
}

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
