import type {ReactNode} from 'react';
import type {TravelConfig} from '../engine/travel';

/**
 * The material contract (ARCHITECTURE.md, revised after review). Shared types
 * name meaning only; no material's own vocabulary appears here.
 */
export type ShapeKind = 'column' | 'bar' | 'area' | 'stroke' | 'sector' | 'point' | 'cell' | 'ribbon';

/** One mark's geometry in plot pixels. A column grows up from `base`; a bar grows right from `x`. */
export interface Mark {
  id: string;
  kind: ShapeKind;
  index: number;
  series: string;
  x: number;
  y: number;
  width: number;
  height: number;
  base: number;
  value: number;
  /** SVG path for `area` and `stroke` marks; x/y/width/height are then its bounds. */
  path?: string;
  /** The datum points of an `area` or `stroke` mark, left to right, in plot px (travelled values). */
  points?: readonly (readonly [number, number])[];
  /** Exact target y of each point, while `points` travel. */
  edges?: readonly number[];
  /** Where the exact value sits (y px) while geometry travels: the crisp value edge. */
  edge?: number;
  /** A `cell`'s value as a share of the scale's top, 0..1 (travelled). 0 is an empty day. */
  level?: number;
  /** A `sector`'s ring segment: centre, radii in px, and angles in radians clockwise from 12 o'clock (travelled). */
  arc?: {cx: number; cy: number; inner: number; outer: number; from: number; to: number; /** px the segment has moved from its place in the ring. */ dx: number; dy: number; /** px of side wall below its face. */ depth: number};
  /** A mark's own ramp, when color tells marks apart (a donut's segments). Otherwise the chart's. */
  ramp?: Ramp;
  /** A texture that replaces the mark's tone, when texture tells marks apart: any SVG fill (material/texture.tsx). */
  texture?: string;
}

/** What a mark means right now. Each material decides what that looks like. */
export interface MarkState {
  active: boolean;   // pointer or keyboard is on it
  focused: boolean;  // keyboard is on it (the a11y contract; active may also be true)
  pressed: boolean;
  selected: boolean;
  disabled: boolean;
  dimmed: boolean;   // another mark is active or selected
}

/** Legend swatches: each level gets a `size` px slot, `step` px apart, drawn from the origin. */
export const SWATCH = {size: 12, step: 16};

/** An empty place on the page ground: a day with nothing in it is an absence, not a dark value. */
export const WELL = 'color-mix(in oklab, currentColor 5%, transparent)';

/** Five discrete steps for a 0..1 level: 0 is empty, then quarters (1–2, 3–4, 5–6, 7+ of 8). */
export const stepOf = (level: number) => (level <= 0 ? 0 : Math.min(4, Math.ceil(level * 4 - 1e-9)));

export const REST_STATE: MarkState = {active: false, focused: false, pressed: false, selected: false, disabled: false, dimmed: false};

/** Five-stop ramp from a dither-family palette, deepest to brightest. */
export interface Ramp {
  name: string;
  deep: string;
  shadow: string;
  body: string;
  light: string;
  highlight: string;
  /** The stops in order, for patterns. */
  stops: readonly string[];
  /** Three inks from the axis to the value (inks.ts). The last has the most contrast with the page. */
  rise: readonly [string, string, string];
}

export interface PaintContext {
  /** Unique per chart, safe in SVG ids. */
  id: string;
  pitch: number;
  ramp: Ramp;
  /** The selection hue: a contrasting palette. */
  signal: Ramp;
  /** Ids of the shared defs for (material, palette, pitch). */
  defs: (ramp: Ramp) => string;
  plot: {x: number; y: number; width: number; height: number};
  /** The page clock's tick count. */
  tick: number;
  /** Seconds since the last paint, capped; 0 on the first. For frame-clocked materials. */
  dt: number;
  /** The pointer over the plot, in SVG px; null when it is elsewhere. */
  pointer?: {x: number; y: number} | null;
  /** Datum-level attention, for materials that draw one mark across many data (a line's area). */
  cursor?: {active: number | null; selected: number | null; focused: boolean};
  reduced: boolean;
}

export interface MotionPersonality {
  /** How geometry travels on data change: the motion roles (engine/motion.ts). */
  travel: TravelConfig;
  /**
   * What drives the material's own memory: 'tick' steps at 15fps (retro
   * payoffs), 'frame' every animation frame (liquids, springs). Default 'tick'.
   */
  clock?: 'tick' | 'frame';
}

export interface Material<M = unknown, G = unknown> {
  name: string;
  shapes: ReadonlySet<ShapeKind>;
  /** Shared patterns or filters for one ramp at one pitch; `prefix` is their id prefix. */
  defs?(ramp: Ramp, pitch: number, prefix: string): ReactNode;
  /** Per-mark memory. */
  init?(mark: Mark): M;
  /**
   * Advance memory to this frame, in place. Returns true while the mark still
   * has something to animate; false lets the chart release the clock.
   */
  step?(mark: Mark, state: MarkState, memory: M, ctx: PaintContext): boolean;
  paint(mark: Mark, state: MarkState, memory: M, ctx: PaintContext): ReactNode;
  /** Memory for the whole group: things that belong to no single mark (a travelling selection). */
  initGroup?(): G;
  /** Advance group memory in place; true while it still animates. Runs after every mark's step. */
  stepGroup?(marks: readonly Mark[], states: readonly MarkState[], memories: readonly M[], group: G, ctx: PaintContext): boolean;
  /** Wraps every mark's nodes (an array, index-aligned with `marks`): shared surfaces, clips, bridges. */
  paintGroup?(marks: readonly Mark[], states: readonly MarkState[], memories: readonly M[], nodes: ReactNode, ctx: PaintContext, group: G): ReactNode;
  /** A key (less → more) for `levels` in 0..1, one SWATCH per level. Charts fall back to solid's. */
  legend?(levels: readonly number[], ctx: PaintContext): ReactNode;
  motion: MotionPersonality;
  /** px of the material's own grid when it is coarser than the pitch, so a chart's dust and samples sit on it. */
  grain?: number;
}

/**
 * One family of shapes inside a material (ARCHITECTURE.md, per-shape
 * painters): its own per-mark memory, group memory, step, paint, group paint
 * and legend. `compose` dispatches marks to it by `kind`; its group hooks see
 * only its own marks, states, memories and nodes. A painter never reaches
 * into another painter's memory.
 */
export interface Painter<M = unknown, G = unknown> {
  shapes: readonly ShapeKind[];
  init?(mark: Mark): M;
  step?(mark: Mark, state: MarkState, memory: M, ctx: PaintContext): boolean;
  /** Omitted when the painter draws its marks as a group. */
  paint?(mark: Mark, state: MarkState, memory: M, ctx: PaintContext): ReactNode;
  initGroup?(): G;
  stepGroup?(marks: readonly Mark[], states: readonly MarkState[], memories: readonly M[], group: G, ctx: PaintContext): boolean;
  /** `nodes` are this painter's own paint results, index-aligned with `marks`. Without it the nodes are drawn as they are. */
  paintGroup?(marks: readonly Mark[], states: readonly MarkState[], memories: readonly M[], nodes: readonly ReactNode[], ctx: PaintContext, group: G): ReactNode;
  legend?(levels: readonly number[], ctx: PaintContext): ReactNode;
}

/** What every painter of one material shares: its defs and its motion. */
export type MaterialBase = Pick<Material, 'defs' | 'motion' | 'grain'>;
