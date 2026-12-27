import {useId, useMemo, useState} from 'react';
import {useCursor} from '../behaviour/cursor';
import {Frame} from '../chrome/Frame';
import {currentTick} from '../clock';
import {MotionModeContext, useMotionMode, type MotionMode} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {defsPrefix, useMissingDefs} from '../material/defs';
import {ditherDonut} from '../material/dither';
import {usePaint} from '../material/paint';
import {ramp as rampOf, SIGNAL} from '../material/ramp';
import {sectorPath, SIGNAL_TONE, TAU, toneOf} from '../material/sector';
import {solidDonut} from '../material/solid';
import {REST_STATE, type Mark, type MarkState, type Material, type PaintContext} from '../material/types';
import type {PaletteName} from '../palettes';
import {decimalsOf} from './RankedChart';

/* ─────────────────────────────────────────────────────────
 * DONUT (demo/prototypes/donut.html)
 *
 * Shares of one total. A segment's angle is its value, clockwise from 12
 * o'clock in the order of the data. All segments use one palette, a tone
 * each, lightest for the largest: the tone repeats what the angle says, so
 * it needs no second set of colours. Gaps separate segments and the list
 * beside the ring names them. The signal colour means selected.
 *
 * The centre shows a share in percent; the readout shows the value.
 * ───────────────────────────────────────────────────────── */

const RING = {size: 240, inner: 64, outer: 104};
/** The largest segment's tone and the smallest's, on the ramp. */
const TONES = {most: 0.76, least: 0.42};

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
  palette?: PaletteName;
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

function Donut<T>({data, x, y, title, caption, unit = '', material = ditherDonut, palette = 'tide', pitch = 2, selected: selectedProp, defaultSelected = null, onSelectedChange}: DonutChartProps<T>) {
  const id = 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useMotionMode() === 'reduced';
  const ramp = useMemo(() => rampOf(palette), [palette]);
  const signal = useMemo(() => rampOf(SIGNAL[palette]), [palette]);
  const ownDefs = useMissingDefs(material, [ramp, signal], pitch);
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
  // Tones step by rank. Equal steps, so two close shares still differ.
  const order = values.map((_, i) => i).sort((a, b) => values[b] - values[a] || a - b);
  const toneAt = (i: number) => TONES.most - ((TONES.most - TONES.least) * order.indexOf(i)) / Math.max(1, values.length - 1);

  const {size, inner, outer} = RING;
  const c = size / 2;
  let turn = 0;
  const marks = data.map((_, i): Mark => {
    const from = turn;
    turn += (now[i] / whole) * TAU;
    const mid = (from + turn) / 2;
    const r = (inner + outer) / 2;
    // The box round the segment's middle: where keyboard focus puts a material's light.
    return {id: `${id}-${i}`, kind: 'sector', index: i, series: String(y), x: c + r * Math.sin(mid) - 4, y: c - r * Math.cos(mid) - 4, width: 8, height: 8, base: c, value: values[i], arc: {cx: c, cy: c, inner, outer, from, to: turn}, tone: toneAt(i)};
  });
  const states = marks.map((_, i): MarkState => ({...REST_STATE, active: active === i, focused: focused && active === i, selected: selected === i, dimmed: active !== null && active !== i}));
  const ctx: Omit<PaintContext, 'dt'> = {id, pitch, ramp, signal, defs: (r) => defsPrefix(material, r, pitch), plot: {x: 0, y: 0, width: size, height: size}, tick: currentTick(), reduced, pointer};
  const painted = usePaint(material, marks, states, ctx, solidDonut);

  const decimals = decimalsOf(values);
  const shown = active ?? selected;
  const inCentre = shown ?? order[0];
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
          {total > 0 ? painted : <circle cx={c} cy={c} r={(inner + outer) / 2} fill="none" stroke="var(--dc-grid)" strokeWidth={outer - inner} shapeRendering="auto" />}
          {total > 0 &&
            marks.map((mark, i) => {
              const d = sectorPath(mark.arc!, 0, inner - 4, outer + 6);
              return d && <path key={mark.id} data-dc-mark d={d} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />;
            })}
          <circle cx={c} cy={c} r={inner - 4} fill="transparent" onPointerEnter={() => point(null)} />
          {total > 0 && (
            <g pointerEvents="none" textAnchor="middle">
              <text x={c} y={c + 4} className="donut-share">
                {percent(inCentre)}
              </text>
              <text x={c} y={c + 22} className="bar-tick">
                {names[inCentre].length > 15 ? `${names[inCentre].slice(0, 14)}…` : names[inCentre]}
              </text>
            </g>
          )}
        </svg>
        <ul className="donut-list" onPointerLeave={() => point(null)}>
          {names.map((name, i) => (
            <li key={i} data-active={active === i || undefined} data-selected={selected === i || undefined} onPointerEnter={() => point(i)} onClick={() => toggle(i)}>
              <i style={{background: selected === i ? toneOf(signal, SIGNAL_TONE) : toneOf(ramp, toneAt(i))}} />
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
