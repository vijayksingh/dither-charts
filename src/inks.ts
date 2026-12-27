import type {PaletteName} from './palettes';

/* ─────────────────────────────────────────────────────────
 * INKS (demo/prototypes/inks-r1.html, B · two inks)
 *
 * What a palette looks like on a light page and on a dark one. Colors are
 * Radix Colors steps, copied, never mixed by eye.
 *
 *   light   the five stops for a light page. The palettes in palettes.ts were
 *           made for a dark one: on paper their shadows go black and their
 *           highlights vanish
 *   rise    three inks from the axis to the value, for each page. The hue
 *           turns as the value rises and ends on the ink with most contrast,
 *           deep on paper and bright on black. Nothing is mixed with grey
 * ───────────────────────────────────────────────────────── */

type Five = readonly [string, string, string, string, string];
export type Three = readonly [string, string, string];
export interface Inks {
  light: Five;
  rise: {light: Three; dark: Three};
}

const violet: Five = ['#2f265f', '#6550b9', '#6e56cf', '#aa99ec', '#e1d9ff'];
const blue: Five = ['#113264', '#0d74ce', '#0090ff', '#5eb1ef', '#c2e5ff'];
const tomato: Five = ['#5c271f', '#d13415', '#e54d2e', '#ec8e7b', '#ffcdc2'];
const grass: Five = ['#203c25', '#2a7e3b', '#46a758', '#65ba74', '#c9e8ca'];
const crimson: Five = ['#621639', '#cb1d63', '#e93d82', '#e093b2', '#facedd'];
const amber: Five = ['#4f3422', '#ab6400', '#e2a336', '#ffc53d', '#fbe577'];
const orange: Five = ['#582d1d', '#cc4e00', '#f76b15', '#ec9455', '#ffd19a'];
const indigo: Five = ['#1f2d5c', '#3a5bc7', '#3e63dd', '#8da4ef', '#d2deff'];

export const inks: Record<PaletteName, Inks> = {
  iris: {light: violet, rise: {light: ['#e93d82', '#ab4aba', '#6e56cf'], dark: ['#6e56cf', '#ab4aba', '#ff8dcc']}},
  tide: {light: blue, rise: {light: ['#12a594', '#00a2c7', '#3e63dd'], dark: ['#3e63dd', '#0090ff', '#4ccce6']}},
  ember: {light: tomato, rise: {light: ['#ffba18', '#f76b15', '#e5484d'], dark: ['#e5484d', '#f76b15', '#ffca16']}},
  moss: {light: grass, rise: {light: ['#8db654', '#46a758', '#208368'], dark: ['#29a383', '#71d083', '#bde56c']}},
  riso: {light: crimson, rise: {light: ['#f76b15', '#e93d82', '#6e56cf'], dark: ['#6e56cf', '#e93d82', '#ffa057']}},
  phosphor: {light: amber, rise: {light: ['#ffc53d', '#ffba18', '#f76b15'], dark: ['#f76b15', '#ffba18', '#f5e147']}},
  mission: {light: orange, rise: {light: ['#ffba18', '#f76b15', '#3a5bc7'], dark: ['#3e63dd', '#f76b15', '#ffca16']}},
  arcana: {light: amber, rise: {light: ['#e2a336', '#ab6400', '#4f3422'], dark: ['#ab6400', '#e2a336', '#ffe7b3']}},
  midnight: {light: crimson, rise: {light: ['#f76b15', '#e93d82', '#953ea3'], dark: ['#953ea3', '#e93d82', '#ffa057']}},
  pocket: {light: grass, rise: {light: ['#8db654', '#5c7c2f', '#37401c'], dark: ['#5c7c2f', '#8db654', '#bde56c']}},
  websafe: {light: indigo, rise: {light: ['#00a2c7', '#3e63dd', '#6550b9'], dark: ['#6e56cf', '#0090ff', '#4ccce6']}},
  ash: {light: ['#21201c', '#63635e', '#8d8d86', '#bcbbb5', '#e9e8e6'], rise: {light: ['#bcbbb5', '#8d8d86', '#21201c'], dark: ['#62605b', '#b5b3ad', '#eeeeec']}},
  noir: {light: ['#21201c', '#63635e', '#82827c', '#bcbbb5', '#e9e8e6'], rise: {light: ['#8d8d86', '#63635e', '#21201c'], dark: ['#494844', '#7b7974', '#eeeeec']}},
};
