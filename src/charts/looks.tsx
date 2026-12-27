import {memo, useEffect, useLayoutEffect, useState, type ReactNode} from 'react';
import {BAYER} from '../dither';
import {gooFilter} from '../material/gooey/base';
import {pictureStops} from '../material/ramp';
import type {Mark, MarkState, Ramp} from '../material/types';

/* ─────────────────────────────────────────────────────────
 * LOOKS (demo/prototypes/ranked-r2.html): bars, ranked bars and lines
 *
 * The usual dithered bar is a light-to-dark fade whose dots say nothing.
 * In these the drawing does a job:
 *
 *   halftone  printed dots that swell toward the value
 *   counted   one block per unit, a bright one at every tenth
 *   window    marks open onto one picture; more value shows more of it
 *
 * A bar is a row stood on its end. Under a line, dots hang from the line and
 * shrink toward the axis, units are layers, and the area is the window.
 *
 * A material changes the grain, never the idea: pixel prints squares and
 * draws the picture in 4px cells, gooey lets the dots melt together and
 * paints a smooth picture, solid cuts the picture from flat paper.
 * Color rises with the value through a palette's three inks (inks.ts), which
 * end deep on a light page and bright on a dark one.
 *
 * Bars are drawn one at a time, so a ranked chart can stack whole rows while
 * they change places. Dots and blocks are drawn from the row's own corner and
 * redrawn only when its length changes; a move is one transform.
 * ───────────────────────────────────────────────────────── */

export type ChartVariant = 'halftone' | 'counted' | 'window' | 'shaded';

export interface LookRow {
  mark: Mark;
  state: MarkState;
  /** 0..1, how far the row has answered the pointer. */
  lift: number;
}
export interface LookProps {
  id: string;
  plot: {x: number; y: number; width: number; height: number};
  ramp: Ramp;
  signal: Ramp;
  material: string;
}

export const f = (n: number) => +n.toFixed(2);
export const mix = (a: string, b: string, pct: number) => `color-mix(in oklab, ${a}, ${b} ${Math.round(pct)}%)`;
/** Paths collected by fill, so a row of many shapes is a handful of nodes. */
export class Inks {
  private map = new Map<string, string>();
  add(fill: string, d: string) {
    this.map.set(fill, (this.map.get(fill) ?? '') + d);
  }
  nodes() {
    return [...this.map].map(([fill, d]) => <path key={fill} d={d} fill={fill} />);
  }
}

/* ── Halftone ─────────────────────────────────────────── */

export const HALFTONE = {
  pitch: 6,
  pixel: 4,     // the pitch of pixel's squares: fine enough that a 24px bar is six of them across
  from: 0.13,   // the smallest dot's radius, as a share of the pitch
  to: 0.52,     // the largest: just touching
  curve: 1.1,
  tones: 10,
  melt: 0.45,   // gooey: dots melt together past this share of the length; smaller ones stay dots
  swell: 0.05,  // added under the pointer
};

/** A pixel dot's side, for the radius a round one would have: 1, 2 or 3px, so a line of page always shows between two. Column and row order the change from one size to the next, so it has no hard edge. */
export const pixelSide = (r: number, column: number, row: number) => Math.min(HALFTONE.pixel - 1, Math.max(1, Math.floor(r * 1.45 + (BAYER[(row & 7) * 8 + (column & 7)] + 0.5) / 64)));

/** The ink at `g`, 0 at the axis and 1 at the value, in ten steps so dots gather into few paths. */
export const inkAt = (r: Ramp, g: number) => {
  const step = Math.min(HALFTONE.tones, Math.round(g * HALFTONE.tones)) / HALFTONE.tones;
  return step < 0.55 ? mix(r.rise[0], r.rise[1], (step / 0.55) * 100) : mix(r.rise[1], r.rise[2], Math.min(1, (step - 0.55) / 0.4) * 100);
};

/** One dot of a field, `g` 0 to 1 for its size and ink, in the material's own shape. A field that is not a bar is drawn dot by dot with this. */
export function stamp(material: string, ink: string, into: {inks: Inks; melted: Inks}, cx: number, cy: number, g: number, column: number, row: number) {
  const square = material === 'pixel';
  const p = square ? HALFTONE.pixel : HALFTONE.pitch;
  const r = p * (HALFTONE.from + (HALFTONE.to - HALFTONE.from) * g ** HALFTONE.curve + (material === 'gooey' ? 0.04 : 0));
  if (square) {
    const side = pixelSide(r, column, row);
    into.inks.add(ink, `M${Math.round(cx - side / 2)} ${Math.round(cy - side / 2)}h${side}v${side}h${-side}z`);
    return;
  }
  const dot = `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
  into.inks.add(ink, dot);
  if (material === 'gooey' && g > HALFTONE.melt) into.melted.add(ink, dot);
}
/** The px between a material's dots. */
export const pitchOf = (material: string) => (material === 'pixel' ? HALFTONE.pixel : HALFTONE.pitch);

/** The filter gooey's dots melt through: once per chart, measured from a row's own corner. */
export const MeltDefs = ({id, long, across = 48}: {id: string; long: number; across?: number}) => <defs>{gooFilter(`${id}-melt`, -8, -8, long + 16, across)}</defs>;

const Dots = /* @__PURE__ */ memo(function Dots({width: w, height, hue, lift, material, melt}: {width: number; height: number; hue: Ramp; lift: number; material: string; melt: string}) {
  const square = material === 'pixel';
  const goo = material === 'gooey';
  const p = square ? HALFTONE.pixel : HALFTONE.pitch;
  const lines = Math.max(1, Math.floor(height / p + 0.01));
  const inks = new Inks();
  const melted = new Inks();
  const top = (height - lines * p) / 2;
  for (let line = 0; line < lines; line++) {
    // Columns are set from the value's end, so the last dot touches the exact value.
    const off = !square && line % 2 ? p / 2 : 0;
    for (let x = w - p / 2 - off; x > 0; x -= p) {
      const g = x / w;
      const r = p * (HALFTONE.from + (HALFTONE.to - HALFTONE.from) * g ** HALFTONE.curve + HALFTONE.swell * lift + (goo ? 0.04 : 0));
      if (x - r < 0) continue;
      const cx = f(x);
      const cy = f(top + (line + 0.5) * p);
      if (square) {
        const side = pixelSide(r, Math.round((w - x) / p), line);
        inks.add(inkAt(hue, g), `M${f(cx - side / 2)} ${f(cy - side / 2)}h${side}v${side}h${-side}z`);
      } else {
        const dot = `M${f(cx - r)} ${cy}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
        inks.add(inkAt(hue, g), dot);
        // The filter drops dots too small to melt, so the plain ones stay under it.
        if (goo && g > HALFTONE.melt) melted.add(inkAt(hue, g), dot);
      }
    }
  }
  return (
    <>
      {inks.nodes()}
      {goo && <g filter={melt}>{melted.nodes()}</g>}
    </>
  );
});

export function Halftone({row: {mark, state, lift}, id, ramp, signal, material}: LookProps & {row: LookRow}) {
  return (
    <g transform={`translate(${mark.x} ${f(mark.y)})`} shapeRendering={material === 'pixel' ? undefined : 'auto'}>
      <Dots width={f(mark.width)} height={mark.height} hue={state.selected ? signal : ramp} lift={f(lift)} material={material} melt={`url(#${id}-melt)`} />
    </g>
  );
}

/* ── Counted ──────────────────────────────────────────── */

const COUNTED = {quiet: 45, height: 20, gap: 1, least: 4.5, upright: 3};
/** `blockSize` for a value axis that runs upward. */
export const uprightBlock = (domain: number, height: number) => blockSize(domain, height, COUNTED.upright);

/** Units one block stands for: 1 when there is room, else the next 1, 2 or 5 that fits. Upright bars have less room, so their blocks may be thinner. */
export function blockSize(domain: number, width: number, least = COUNTED.least) {
  const px = width / domain;
  if (!(px > 0)) return 1;
  for (let power = 1; ; power *= 10) for (const k of [1, 2, 5]) if (px * k * power >= least) return k * power;
}

const Blocks = /* @__PURE__ */ memo(function Blocks({width, height, unit: u, hue, lift, rounded}: {width: number; height: number; unit: number; hue: Ramp; lift: number; rounded: boolean}) {
  const round = rounded ? Math.min(2, (u - COUNTED.gap) / 2) : 0;
  const inks = new Inks();
  const h = Math.min(COUNTED.height, height);
  const y = (height - h) / 2;
  const count = Math.ceil(width / u - 1e-3);
  for (let i = 0; i < count; i++) {
    // A value between two blocks ends in a part of one.
    const w = Math.min(u - COUNTED.gap, width - i * u);
    if (w <= 0.3) continue;
    const ink = inkAt(hue, (i + 1) / count);
    const fill = i === count - 1 ? hue.rise[2] : (i + 1) % 10 === 0 ? ink : mix(ink, 'transparent', COUNTED.quiet - 25 * lift);
    const x = f(i * u);
    const r = Math.min(round, w / 2);
    inks.add(fill, r ? `M${f(x + r)} ${y}h${f(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${f(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z` : `M${x} ${y}h${f(w)}v${h}h${f(-w)}z`);
  }
  return <>{inks.nodes()}</>;
});

export function Counted({row: {mark, state, lift}, plot, ramp, signal, material, domain}: LookProps & {row: LookRow; domain: number}) {
  return (
    <g transform={`translate(${mark.x} ${f(mark.y)})`} shapeRendering="auto">
      <Blocks width={f(mark.width)} height={mark.height} unit={(plot.width / domain) * blockSize(domain, plot.width)} hue={state.selected ? signal : ramp} lift={f(lift)} rounded={material === 'gooey'} />
    </g>
  );
}

/* ── Window ───────────────────────────────────────────── */

/** A picture as brightness, 0..1, at (u, v): both 0..1 from the top left. */
export type Picture = (u: number, v: number) => number;

const hash = (x: number, y: number) => {
  let h = Math.imul((x * 374761393 + y * 668265263) ^ 0x5bd1e995, 1274126177);
  h ^= h >>> 13;
  h = Math.imul(h, 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise, 0..1. */
const noise = (x: number, y: number) => {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const s = (t: number) => t * t * (3 - 2 * t);
  const a = s(x - i);
  const b = s(y - j);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
};

/** The default picture: a low sun over three ridges, composed for the corner that ranked rows leave open. */
export const sunrise: Picture = (u, v) => {
  const d = Math.hypot((u - 0.36) * 1.7, v - 0.25);
  let t = 0.3 + 0.42 * Math.exp(-d * 3.2) + 0.1 * noise(u * 5, v * 22) * (1 - v);
  if (d < 0.125) t = 1;
  const far = 0.52 - 0.13 * noise(u * 4 + 3, 1) - 0.05 * noise(u * 13, 5);
  const mid = 0.69 - 0.16 * noise(u * 3 + 9, 7) - 0.05 * noise(u * 17, 2);
  const near = 0.89 - 0.13 * noise(u * 4 + 1, 3) - 0.06 * noise(u * 26, 8);
  if (v > far) t = 0.64 - 0.8 * (v - far);
  if (v > mid) t = 0.45 - 0.6 * (v - mid);
  if (v > near) t = 0.26 - 0.4 * (v - near);
  return t;
};

/** A larger sun low over broad ridges, for marks that stand on the axis and leave the top open. */
export const lowSunrise: Picture = (u, v) => {
  const d = Math.hypot((u - 0.31) * 2.2, v - 0.5);
  let t = 0.34 + 0.44 * Math.exp(-d * 2.6) + 0.08 * noise(u * 5, v * 18) * (1 - v);
  if (d < 0.19) t = 1;
  const far = 0.66 - 0.12 * noise(u * 5 + 3, 1) - 0.04 * noise(u * 14, 5);
  const mid = 0.82 - 0.16 * noise(u * 4 + 9, 7) - 0.04 * noise(u * 19, 2);
  const near = 1 - 0.14 * noise(u * 5 + 1, 3) - 0.05 * noise(u * 28, 8);
  if (v > far) t = 0.66 - 0.9 * (v - far);
  if (v > mid) t = 0.46 - 0.7 * (v - mid);
  if (v > near) t = 0.24 - 0.4 * (v - near);
  return t;
};

const WINDOW = {height: 28, ghost: 0.13, edge: 2};
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/** The picture in one ramp, drawn once per size. Empty on the server, until the first layout, and while no window needs it. */
export function usePicture(on: boolean, onLight: boolean, picture: Picture, ramp: Ramp, material: string, width: number, height: number) {
  const [src, setSrc] = useState('');
  useBeforePaint(() => {
    if (!on) return;
    const cell = material === 'pixel' ? HALFTONE.pixel : material === 'dither' ? 2 : 1;
    const w = Math.ceil(width / cell);
    const h = Math.ceil(height / cell);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx || !w || !h) return;
    const stops = pictureStops(ramp, onLight).map(rgb);
    const image = ctx.createImageData(w, h);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4) {
        const t = Math.min(0.9999, Math.max(0, picture((x + 0.5) / w, (y + 0.5) / h))) * (stops.length - 1);
        const lo = Math.floor(t);
        const part = t - lo;
        // Dither and pixel order dots, solid cuts flat shapes, anything else blends.
        const share = material === 'dither' || material === 'pixel' ? (part > (BAYER[(y & 7) * 8 + (x & 7)] + 0.5) / 64 ? 1 : 0) : material === 'solid' ? Math.round(part * 2) / 2 : part;
        for (let c = 0; c < 3; c++) image.data[i + c] = stops[lo][c] + (stops[lo + 1][c] - stops[lo][c]) * share;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    setSrc(canvas.toDataURL());
  }, [on, onLight, picture, ramp, material, width, height]);
  return src;
}

type Frame = LookProps['plot'];
/** Where the picture sits. Whole cells: the last column and row run past the plot instead of shrinking every cell. */
function placeOf(plot: Frame, material: string) {
  const cell = material === 'pixel' ? HALFTONE.pixel : material === 'dither' ? 2 : 1;
  return {x: plot.x, y: plot.y, width: Math.ceil(plot.width / cell) * cell, height: Math.ceil(plot.height / cell) * cell, preserveAspectRatio: 'none', style: {imageRendering: 'pixelated' as const}};
}

/** The rest of the picture, barely there: what a larger value would show. */
export function WindowGhost({id, plot, material, src, lane, count}: LookProps & {src: string; lane: number; count: number}) {
  return (
    <g>
      <clipPath id={`${id}-slats`}>
        {Array.from({length: count}, (_, i) => (
          <rect key={i} x={plot.x} y={plot.y + i * lane + (lane - WINDOW.height) / 2} width={plot.width} height={WINDOW.height} />
        ))}
      </clipPath>
      <image {...placeOf(plot, material)} href={src || undefined} clipPath={`url(#${id}-slats)`} opacity={WINDOW.ghost} />
    </g>
  );
}

/** One slat. The picture stays put, so a row that moves uncovers a different part of it. */
export function Window({row: {mark, lift}, id, plot, ramp, material, src}: LookProps & {row: LookRow; src: string}): ReactNode {
  const round = material === 'gooey' ? 4 : 0;
  const y = f(mark.y + (mark.height - WINDOW.height) / 2);
  const slat = <rect x={mark.x} y={y} width={f(mark.width)} height={WINDOW.height} rx={round} />;
  return (
    <g>
      <clipPath id={`${mark.id}-slat`}>{slat}</clipPath>
      <image {...placeOf(plot, material)} href={src || undefined} clipPath={`url(#${mark.id}-slat)`} />
      {lift > 0.02 && <g fill={ramp.highlight} opacity={0.14 * lift}>{slat}</g>}
      {!round && mark.width > WINDOW.edge && <rect x={mark.x + mark.width - WINDOW.edge} y={y} width={WINDOW.edge} height={WINDOW.height} fill="currentColor" />}
    </g>
  );
}

/* ── Upright bars ─────────────────────────────────────── */

/** The unlit rest of the picture behind upright bars or a line: `columns` limits it to the bars' own lanes. */
export function PlotGhost({id, plot, material, src, columns}: LookProps & {src: string; columns?: readonly {x: number; width: number}[]}) {
  return (
    <g>
      <clipPath id={`${id}-lanes`}>{columns ? columns.map((c) => <rect key={c.x} x={c.x} y={plot.y} width={c.width} height={plot.height} />) : <rect {...plot} />}</clipPath>
      <image {...placeOf(plot, material)} href={src || undefined} clipPath={`url(#${id}-lanes)`} opacity={WINDOW.ghost} />
    </g>
  );
}

/** One bar in any look but `shaded`. Halftone and counted are the ranked bar turned to stand on the axis. */
export function Upright({variant, row: {mark, state, lift}, id, plot, ramp, signal, material, domain, src}: LookProps & {variant: ChartVariant; row: LookRow; domain: number; src: string}) {
  const hue = state.selected ? signal : ramp;
  if (variant === 'window') {
    const round = material === 'gooey' ? 4 : 0;
    const body = <rect x={mark.x} y={f(mark.y)} width={mark.width} height={f(mark.height)} rx={round} />;
    return (
      <g>
        <clipPath id={`${mark.id}-slat`}>{body}</clipPath>
        <image {...placeOf(plot, material)} href={src || undefined} clipPath={`url(#${mark.id}-slat)`} />
        {lift > 0.02 && <g fill={ramp.highlight} opacity={0.14 * lift}>{body}</g>}
        {!round && mark.height > WINDOW.edge && <rect x={mark.x} y={f(mark.y)} width={mark.width} height={WINDOW.edge} fill="currentColor" />}
      </g>
    );
  }
  return (
    <g transform={`translate(${mark.x} ${mark.base}) rotate(-90)`} shapeRendering={variant === 'halftone' && material === 'pixel' ? undefined : 'auto'}>
      {variant === 'halftone' ? (
        <Dots width={f(mark.height)} height={mark.width} hue={hue} lift={f(lift)} material={material} melt={`url(#${id}-melt)`} />
      ) : (
        <Blocks width={f(mark.height)} height={mark.width} unit={(plot.height / domain) * uprightBlock(domain, plot.height)} hue={hue} lift={f(lift)} rounded={material === 'gooey'} />
      )}
    </g>
  );
}

/* ── Lines ────────────────────────────────────────────── */

export interface AreaProps extends LookProps {
  variant: ChartVariant;
  /** The line's points, left to right, and its area's path. */
  points: readonly (readonly [number, number])[];
  area: string;
  line: string;
  base: number;
  step: number;
  /** Indices into `points`; out of range when the day is in another run. */
  active: number | null;
  selected: number | null;
  domain: number;
  src: string;
  other: string;
}

/** The dots under a line. Round dots hang from it; pixel's squares keep to their grid. */
const Hanging = /* @__PURE__ */ memo(function Hanging({points, base, step, hue, signal, material, active, selected, melt}: Pick<AreaProps, 'points' | 'base' | 'step' | 'signal' | 'material' | 'active' | 'selected'> & {hue: Ramp; melt: string}) {
  const square = material === 'pixel';
  const goo = material === 'gooey';
  const p = square ? HALFTONE.pixel : HALFTONE.pitch;
  const inks = new Inks();
  const melted = new Inks();
  const x0 = points[0]?.[0] ?? 0;
  const x1 = points[points.length - 1]?.[0] ?? 0;
  for (let x = x0 + p / 2, column = 0; x < x1; x += p, column++) {
    const at = (x - x0) / step;
    const i = Math.min(points.length - 2, Math.floor(at));
    const top = points[i][1] + (points[i + 1][1] - points[i][1]) * (at - i);
    const tall = base - top;
    if (tall < 1) continue;
    const day = Math.round(at);
    const ink = day === selected ? signal : hue;
    const first = square ? base - Math.floor(tall / p) * p + p / 2 : top + p / 2 + (column % 2 ? p / 2 : 0);
    for (let y = first; y < base; y += p) {
      const g = Math.min(1, (base - y + p / 2) / tall);
      const r = p * (HALFTONE.from + (HALFTONE.to - HALFTONE.from) * g ** HALFTONE.curve + (day === active ? HALFTONE.swell : 0) + (goo ? 0.04 : 0));
      if (y + r > base) continue;
      const cx = f(x);
      const cy = f(y);
      if (square) {
        const side = pixelSide(r, column, Math.round((base - y) / p));
        inks.add(inkAt(ink, g), `M${cx - side / 2} ${cy - side / 2}h${side}v${side}h${-side}z`);
        continue;
      }
      const dot = `M${f(cx - r)} ${cy}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
      inks.add(inkAt(ink, g), dot);
      if (goo && g > HALFTONE.melt) melted.add(inkAt(ink, g), dot);
    }
  }
  return (
    <>
      {inks.nodes()}
      {goo && <g filter={melt}>{melted.nodes()}</g>}
    </>
  );
});

/** A line in any look but `shaded`. The line itself is always drawn: it is the value. */
export function Area({variant, id, plot, ramp, signal, material, points, area, line, base, step, active, selected, domain, src, other}: AreaProps) {
  if (points.length < 2) return null;
  const slice = (day: number | null, fill: string, opacity?: number) => day !== null && points[day] && <rect x={points[day][0] - step / 2} y={plot.y} width={step} height={plot.height} fill={fill} opacity={opacity} />;
  const clip = `url(#${id}-area)`;
  const edge = <path d={line} fill="none" stroke={variant === 'window' ? 'currentColor' : ramp.rise[2]} strokeWidth={variant === 'halftone' ? 1.5 : 2} strokeLinejoin="round" />;
  if (variant === 'halftone') {
    return (
      <g shapeRendering={material === 'pixel' ? 'crispEdges' : 'auto'}>
        {material === 'gooey' && <defs>{gooFilter(`${id}-melt`, plot.x - 8, plot.y - 8, plot.width + 16, plot.height + 16)}</defs>}
        <Hanging points={points} base={base} step={step} hue={ramp} signal={signal} material={material} active={active} selected={selected} melt={`url(#${id}-melt)`} />
        <g shapeRendering="auto">{edge}</g>
      </g>
    );
  }
  let body: ReactNode;
  if (variant === 'window') {
    body = (
      <>
        <image {...placeOf(plot, material)} href={src || undefined} />
        {selected !== null && (
          <>
            <clipPath id={`${id}-day`}>{slice(selected, '#000')}</clipPath>
            <image {...placeOf(plot, material)} href={other || undefined} clipPath={`url(#${id}-day)`} />
          </>
        )}
      </>
    );
  } else {
    // One layer for each unit, bottom up, cut to shape by the area.
    const u = (plot.height / domain) * uprightBlock(domain, plot.height);
    // Ink runs from the axis to the line's highest point.
    const crest = Math.max(0.01, ...points.map((p) => (base - p[1]) / plot.height));
    const layers = (hue: Ramp, x: number, w: number) => {
      const inks = new Inks();
      for (let i = 0; i * u < plot.height - 0.01; i++) {
        const ink = inkAt(hue, (i * u) / plot.height / crest);
        const fill = (i + 1) % 10 === 0 ? ink : mix(ink, 'transparent', COUNTED.quiet);
        inks.add(fill, `M${x} ${f(base - i * u)}h${w}v${f(-(u - COUNTED.gap))}h${-w}z`);
      }
      return inks.nodes();
    };
    body = (
      <>
        {layers(ramp, plot.x, plot.width)}
        {slice(selected, 'var(--page-ground, Canvas)')}
        {selected !== null && points[selected] && layers(signal, points[selected][0] - step / 2, step)}
      </>
    );
  }
  return (
    <g shapeRendering="auto">
      <clipPath id={`${id}-area`}>
        <path d={area} />
      </clipPath>
      <g clipPath={clip}>
        {body}
        {slice(active, ramp.highlight, 0.16)}
      </g>
      {edge}
    </g>
  );
}
