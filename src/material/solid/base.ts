import {DATA_TRAVEL} from '../../engine/travel';
import type {MaterialBase} from '../types';

/**
 * Solid: flat body, one-cell highlight cap as the value edge. The baseline
 * material and the performance reference (ARCHITECTURE.md).
 */
export const SOLID = {
  radius: 3,        // px tile corners
  swatchRadius: 2,  // px legend corners
  ring: 55,         // % ink in the active ring
  upper: 55,        // % light in the third step
};

export const base: MaterialBase = {motion: {travel: DATA_TRAVEL}};
