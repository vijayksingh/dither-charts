import {useId, useMemo, useState} from 'react';
import {useCursor} from '../behaviour/cursor';
import {Frame} from '../chrome/Frame';
import {currentTick} from '../clock';
import {MOTION} from '../engine/motion';
import {MotionModeContext, useMotionMode, type MotionMode} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {defsPrefix, useMissingDefs} from '../material/defs';
import {ditherDonut} from '../material/dither';
import {usePaint} from '../material/paint';
import {ramp as rampOf, SIGNAL} from '../material/ramp';
import {FACE, sectorPath, TAU, toneOf} from '../material/sector';
import {solidDonut} from '../material/solid';
import {REST_STATE, type Mark, type MarkState, type Material, type PaintContext} from '../material/types';
import {textureDefs, textureFill} from '../material/texture';
import type {PaletteName} from '../palettes';
import {decimalsOf} from './RankedChart';

/* ─────────────────────────────────────────────────────────
 * DONUT (demo/prototypes/donut-r2.html, 3 · Raised)
 *
 * Shares of one total. A segment's angle is its value, clockwise from 12
 * o'clock in the order of the data. Each segment is a raised piece in a
 * palette of its own, starting with the chart's: round 1 used one palette in
 * five shades, and the segments all looked the same.
 *
 *   flat      a palette each, no wall
 *   raised    a palette each, on a wall (the default)
 *   stepped   raised, and a larger share reaches further out. The area then
 *             grows faster than the value, so it is for emphasis
 *   textured  raised, in the chart's one palette with a pattern each
 *
 * Colour or pattern names the segments here, so it can't also mean "selected". The
 * segment under the pointer rises, and a selected one slides out of the ring.
 *
 * The centre shows a share in percent; the readout shows the value.
 * ───────────────────────────────────────────────────────── */

const RING = {size: 240, inner: 60, outer: 104, centre: 112, depth: 12, rise: 4, out: 8};
/** Palettes for the segments, ordered so neighbours differ in hue. */
const HUES: PaletteName[] = ['iris', 'tide', 'moss', 'phosphor', 'ember', 'riso'];
/** Rising and sliding out are decoration, so they may settle with a small bounce. */
const MOVE = {grow: MOTION.hoverIn, shrink: MOTION.hoverOut, stagger: false};

export type DonutVariant = 'flat' | 'raised' | 'stepped' | 'textured';
/** How far out a stepped ring's smallest segments still reach, as a share of the ring's thickness. */
const STEP_FLOOR = 0.36;

export interface DonutChartProps<T> {
  /** One datum per segment. Sort it largest first for the easiest reading. */
  data: readonly T[];
  /** Name key. */
  x: keyof T;
  /** Value key. Negative values count as 0. */
  y: keyof T;
  title: string;
  caption?: string;
  unit?: string;
  material?: Material<any, any>;
  /** How segments are told apart, and their shape. */
  variant?: DonutVariant;
  /** The first segment's palette, or the only one when textured. The others follow in an order that keeps neighbours apart. */
  palette?: PaletteName;
  /** One palette per segment, in the order of the data. Overrides `palette`; not used when textured. */
  palettes?: readonly PaletteName[];
  pitch?: number;
  /** Controlled selection by index. */
  selected?: number | null;
  defaultSelected?: number | null;
  onSelectedChange?: (index: number | null) => void;
  motion?: MotionMode;
}

export function DonutChart<T>(props: DonutChartProps<T>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Donut {...props} />
    </MotionModeContext.Provider>
  );
}

function Donut<T>({data, x, y, title, caption, unit = '', variant = 'raised', material = ditherDonut, palette = 'tide', palettes, pitch = 2, selected: selectedProp, defaultSelected = null, onSelectedChange}: DonutChartProps<T>) {
  const id = 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useMotionMode() === 'reduced';
  const ramp = useMemo(() => rampOf(palette), [palette]);
  const signal = useMemo(() => rampOf(SIGNAL[palette]), [palette]);
  const {active, focused, selected, point, toggle, plotProps} = useCursor({data, selected: selectedProp, defaultSelected, onSelectedChange, grid: {rows: 1}});
  const [pointer, setPointer] = useState<{x: number; y: number} | null>(null);

  const names = data.map((d) => String(d[x]));
  const values = data.map((d) => Math.max(0, Number(d[y]) || 0));
  const total = values.reduce((a, v) => a + v, 0);
  const shares = values.map((v) => (total ? v / total : 0));

  // Shares travel; angles are their running sum, so segments never overlap on the way.
  const travelled = useTravel(shares, {config: material.motion.travel});
  const now = shares.map((s, i) => Math.max(0, travelled[i] ?? s));
  const whole = now.reduce((a, v) => a + v, 0) || 1;
  const largest = values.indexOf(Math.max(...values));
  // The segments' palettes: the chart's own, then the rest of the wheel after it.
  const wheel = palettes?.length ? palettes : HUES.includes(palette) ? HUES.map((_, i) => HUES[(HUES.indexOf(palette) + i) % HUES.length]) : [palette, ...HUES];
  const hues = data.map((_, i) => {
    // The last segment meets the first, so it never repeats the first one's palette.
    const name = wheel[i % wheel.length];
    return i > 0 && i === data.length - 1 && name === wheel[0] && wheel.length > 2 ? wheel[Math.floor(wheel.length / 2)] : name;
  });
  const textured = variant === 'textured';
  const ramps = hues.map((name) => (textured ? ramp : rampOf(name)));
  const ownDefs = useMissingDefs(material, [...new Map(ramps.map((r) => [r.name, r])).values()], pitch);
  // How far each segment has risen (first half) and slid out (second half).
  const moves = useTravel([...data.map((_, i) => (active === i ? RING.rise : 0)), ...data.map((_, i) => (selected === i ? RING.out : 0))], {config: MOVE});

  const {size, inner, outer} = RING;
  const depth = variant === 'flat' ? 0 : RING.depth;
  const most = Math.max(...now, 1e-9);
  const c = size / 2;
  const cy = RING.centre;
  let turn = 0;
  const marks = data.map((_, i): Mark => {
    const from = turn;
    turn += (now[i] / whole) * TAU;
    const mid = (from + turn) / 2;
    const r = (inner + outer) / 2;
    const rise = moves[i] ?? 0;
    const out = data.length > 1 ? (moves[data.length + i] ?? 0) : 0;
    // The box round the segment's middle: where keyboard focus puts a material's light.
    return {id: `${id}-${i}`, kind: 'sector', index: i, series: String(y), x: c + r * Math.sin(mid) - 4, y: cy - r * Math.cos(mid) - 4, width: 8, height: 8, base: cy, value: values[i], arc: {cx: c, cy, inner, outer: variant === 'stepped' ? inner + (outer - inner) * (STEP_FLOOR + (1 - STEP_FLOOR) * (now[i] / most)) : outer, from, to: turn, dx: out * Math.sin(mid), dy: -out * Math.cos(mid) - rise, depth: depth && depth + rise}, ramp: ramps[i], texture: textured ? textureFill(id, i) : undefined};
  });
  const states = marks.map((_, i): MarkState => ({...REST_STATE, active: active === i, focused: focused && active === i, selected: selected === i, dimmed: active !== null && active !== i}));
  const ctx: Omit<PaintContext, 'dt'> = {id, pitch, ramp, signal, defs: (r) => defsPrefix(material, r, pitch), plot: {x: 0, y: 0, width: size, height: size}, tick: currentTick(), reduced, pointer};
  const painted = usePaint(material, marks, states, ctx, solidDonut);

  const decimals = decimalsOf(values);
  const shown = active ?? selected;
  const inCentre = shown ?? largest;
  const percent = (i: number) => {
    const p = shares[i] * 100;
    return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`;
  };
  const say = (v: number) => v.toLocaleString('en-GB', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});

  return (
    <Frame
      title={title}
      caption={caption}
      material={material.name}
      kind="donut"
      readout={{value: shown === null ? total : values[shown], digits: String(Math.floor(shown === null ? total : Math.max(0, ...values))).length + decimals, decimals, label: shown === null ? `total ${unit}`.trim() : names[shown]}}
      plotProps={plotProps}
      keys="Use arrow keys to move between segments, Enter to select."
      live={active !== null ? `${names[active]}: ${`${values[active]} ${unit}`.trim()}, ${percent(active)}${selected === active ? ', selected' : ''}` : ''}
    >
      <div className="donut-body">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          shapeRendering="crispEdges"
          aria-hidden
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setPointer({x: ((e.clientX - r.left) * size) / r.width, y: ((e.clientY - r.top) * size) / r.height});
          }}
          onPointerLeave={() => {
            setPointer(null);
            point(null);
          }}
        >
          {ownDefs}
          {textured && textureDefs(id, ramp, material.grain ?? pitch, data.length)}
          {total > 0 ? painted : <circle cx={c} cy={cy} r={(inner + outer) / 2} fill="none" stroke="var(--dc-grid)" strokeWidth={outer - inner} shapeRendering="auto" />}
          {total > 0 &&
            marks.map((mark, i) => {
              const d = sectorPath(mark.arc!, 0, inner - 4, outer + 6);
              return d && <path key={mark.id} data-dc-mark d={d} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />;
            })}
          <circle cx={c} cy={cy} r={inner - 4} fill="transparent" onPointerEnter={() => point(null)} />
          {total > 0 && (
            <g pointerEvents="none" textAnchor="middle">
              <text x={c} y={cy + 4} className="donut-share">
                {percent(inCentre)}
              </text>
              <text x={c} y={cy + 22} className="bar-tick">
                {names[inCentre].length > 15 ? `${names[inCentre].slice(0, 14)}…` : names[inCentre]}
              </text>
            </g>
          )}
        </svg>
        <ul className="donut-list" onPointerLeave={() => point(null)}>
          {names.map((name, i) => (
            <li key={i} data-active={active === i || undefined} data-selected={selected === i || undefined} onPointerEnter={() => point(i)} onClick={() => toggle(i)}>
              <svg width={12} height={12} aria-hidden>
                <rect width={12} height={12} fill={textured ? textureFill(id, i) : toneOf(ramps[i], FACE)} />
              </svg>
              <span>{name}</span>
              <span>{say(values[i])}</span>
              <span>{percent(i)}</span>
            </li>
          ))}
        </ul>
      </div>
    </Frame>
  );
}
