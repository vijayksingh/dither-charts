import {forwardRef, useState, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, read, type Accessor, type Amount, type Label} from '../accessor';
import {ChartRoot, useChartId, useRamps, useSelection, writer, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {currentTick} from '../clock';
import {MOTION} from '../engine/motion';
import {MotionModeContext, useMotionMode} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {defsPrefix, useMissingDefs} from '../material/defs';
import {ditherDonut} from '../material/dither';
import {usePaint} from '../material/paint';
import {rampFor, type Palette} from '../material/ramp';
import {FACE, sectorPath, TAU, toneOf} from '../material/sector';
import {solidDonut} from '../material/solid';
import {textureDefs, textureFill} from '../material/texture';
import {REST_STATE, type Mark, type MarkState, type PaintContext} from '../material/types';
import type {PaletteName} from '../palettes';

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

const PITCH = 2;

export interface DonutChartProps<T> extends Omit<ChartProps<T>, 'selectedPalette'>, SelectionProps<T> {
  /** Each segment's name. Names are the selection's keys, so they should be unique. */
  x: Accessor<T, Label>;
  /** Each segment's value. Negative values count as 0. Sort the data largest first for the easiest reading. */
  y: Accessor<T, Amount>;
  /** How segments are told apart, and their shape. */
  variant?: DonutVariant;
  /** The first segment's palette, or the only one when textured. The others follow in an order that keeps neighbours apart. */
  palette?: Palette;
  /** One palette per segment, in the order of the data. Overrides `palette`; not used when textured. */
  palettes?: readonly Palette[];
}

function Donut<T>({data, x, y, title, caption, unit = '', format, locale = 'en-GB', variant = 'raised', material = ditherDonut, palette = 'tide', palettes, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: DonutChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look_] = useOnLight(appearance);
  const reduced = useMotionMode() === 'reduced';
  const [ramp, signal] = useRamps(onLight, palette);
  const names = data.map((d, i) => String(read(x, d, i)));
  const {active, focused, found: selected, point, toggle, plotProps} = useSelection({data, keys: names, grid: {rows: 1}, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const [pointer, setPointer] = useState<{x: number; y: number} | null>(null);

  const given = data.map((d, i) => amount(y, d, i));
  const values = given.map((v) => Math.max(0, v ?? 0));
  const total = values.reduce((a, v) => a + v, 0);
  const shares = values.map((v) => (total ? v / total : 0));

  // Shares travel; angles are their running sum, so segments never overlap on the way.
  const travelled = useTravel(shares, {config: material.motion.travel});
  const now = shares.map((s, i) => Math.max(0, travelled[i] ?? s));
  const whole = now.reduce((a, v) => a + v, 0) || 1;
  const largest = values.indexOf(Math.max(...values));
  // The segments' palettes: the chart's own, then the rest of the wheel after it.
  const wheel: readonly Palette[] = palettes?.length ? palettes : typeof palette === 'string' && HUES.includes(palette) ? HUES.map((_, i) => HUES[(HUES.indexOf(palette) + i) % HUES.length]) : [palette, ...HUES];
  const hues = data.map((_, i) => {
    // The last segment meets the first, so it never repeats the first one's palette.
    const name = wheel[i % wheel.length];
    return i > 0 && i === data.length - 1 && name === wheel[0] && wheel.length > 2 ? wheel[Math.floor(wheel.length / 2)] : name;
  });
  const textured = variant === 'textured';
  const ramps = hues.map((name) => (textured ? ramp : rampFor(name, onLight)));
  const ownDefs = useMissingDefs(material, [...new Map(ramps.map((r) => [r.name, r])).values()], PITCH);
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
    return {id: `${id}-${i}`, kind: 'sector', index: i, series: 'y', x: c + r * Math.sin(mid) - 4, y: cy - r * Math.cos(mid) - 4, width: 8, height: 8, base: cy, value: values[i], arc: {cx: c, cy, inner, outer: variant === 'stepped' ? inner + (outer - inner) * (STEP_FLOOR + (1 - STEP_FLOOR) * (now[i] / most)) : outer, from, to: turn, dx: out * Math.sin(mid), dy: -out * Math.cos(mid) - rise, depth: depth && depth + rise}, ramp: ramps[i], texture: textured ? textureFill(id, i) : undefined};
  });
  const states = marks.map((_, i): MarkState => ({...REST_STATE, active: active === i, focused: focused && active === i, selected: selected === i, dimmed: active !== null && active !== i}));
  const ctx: Omit<PaintContext, 'dt'> = {id, pitch: PITCH, ramp, signal, defs: (r) => defsPrefix(material, r, PITCH), plot: {x: 0, y: 0, width: size, height: size}, tick: currentTick(), reduced, pointer};
  const painted = usePaint(material, marks, states, ctx, solidDonut);

  const decimals = decimalsOf(values);
  const shown = active ?? selected;
  const inCentre = shown ?? largest;
  const percent = (i: number) => {
    const p = shares[i] * 100;
    return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`;
  };
  const {withUnit} = writer(format, locale, unit);
  // In a column, every value keeps the same decimals.
  const say = (v: number | null) => (v === null ? '–' : format ? format(v) : v.toLocaleString(locale, {minimumFractionDigits: decimals, maximumFractionDigits: decimals}));

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="donut"
      variant={variant}
      material={material.name}
      state={{
        id,
        look: look_,
        title,
        caption,
        format,
        reading: {value: shown === null ? total : given[shown], digits: String(Math.floor(shown === null ? total : Math.max(0, ...values))).length + decimals, decimals, label: shown === null ? `total ${unit}`.trim() : names[shown]},
        keys: 'Use arrow keys to move between segments, Enter to select.',
        live: active === null ? '' : `${names[active]}: ${withUnit(given[active])}, ${percent(active)}${selected === active ? ', selected' : ''}`,
        height: size,
        loading,
        nothing: total > 0 ? null : empty,
        plotProps,
        plot: ({axes, children}) => (
      <div className="dc-donut">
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
          {textured && textureDefs(id, ramp, material.grain ?? PITCH, data.length)}
          {painted}
          {marks.map((mark, i) => {
              const d = sectorPath(mark.arc!, 0, inner - 4, outer + 6);
              return d && <path key={mark.id} data-dc-mark d={d} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />;
            })}
          <circle cx={c} cy={cy} r={inner - 4} fill="transparent" onPointerEnter={() => point(null)} />
            <g pointerEvents="none" textAnchor="middle">
              <text x={c} y={cy + 4} className="dc-share">
                {percent(inCentre)}
              </text>
              <text x={c} y={cy + 22} className="dc-tick">
                {names[inCentre].length > 15 ? `${names[inCentre].slice(0, 14)}…` : names[inCentre]}
              </text>
            </g>
          {children}
        </svg>
        {axes && <ul className="dc-list" onPointerLeave={() => point(null)}>
          {names.map((name, i) => (
            <li key={i} data-active={active === i || undefined} data-selected={selected === i || undefined} onPointerEnter={() => point(i)} onClick={() => toggle(i)}>
              <svg width={12} height={12} aria-hidden>
                <rect width={12} height={12} fill={textured ? textureFill(id, i) : toneOf(ramps[i], FACE)} />
              </svg>
              <span>{name}</span>
              <span>{say(given[i])}</span>
              <span>{percent(i)}</span>
            </li>
          ))}
        </ul>}
      </div>
        ),
      }}
    />
  );
}

/** Each value as a share of the total. */
export const DonutChart = /* @__PURE__ */ forwardRef(function DonutChart<T>(props: DonutChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Donut {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as <T>(props: DonutChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
