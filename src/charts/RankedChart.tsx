import {useId, useMemo, useRef, useState} from 'react';
import {useCursor} from '../behaviour/cursor';
import {Frame} from '../chrome/Frame';
import {currentTick} from '../clock';
import {MotionModeContext, useMotionMode, type MotionMode} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {defsPrefix, useMissingDefs} from '../material/defs';
import {ditherRanked} from '../material/dither';
import {usePaint} from '../material/paint';
import {ramp as rampOf, SIGNAL} from '../material/ramp';
import {solidRanked} from '../material/solid';
import {REST_STATE, type Mark, type MarkState, type Material, type PaintContext} from '../material/types';
import type {PaletteName} from '../palettes';
import {linearScale} from '../scales';
import {bezier, DURATION, EASE, MOTION} from '../engine/motion';
import {blockSize, Counted, Halftone, MeltDefs, sunrise, usePicture, Window, WindowGhost, type Picture} from './ranked-looks';
import {useWidth} from '../use-width';

/* ─────────────────────────────────────────────────────────
 * RANKED BARS (demo/prototypes/ranked.html, looks in ranked-looks.tsx)
 *
 * One bar per name, longest first. Rank numbers stay in their lanes; names
 * and bars travel between them when the data changes, so a new order is seen
 * as rows moving. A selected name keeps its signal colour through the move.
 *
 * A NEW ORDER, in two beats
 *      0ms   every bar changes length where it stands, its number counting
 *            along, so the change of value is seen first
 *    220ms   rows set off for their new places, the new first row leading,
 *            one after another
 *            up    in front, a little brighter, on the page's own ground, so
 *                  nothing shows through between its dots
 *            down  behind, faded until it has a lane to itself
 *    ~800ms  the last row lands
 * Moves start and stop gently (ease in and out): they cross the chart, they
 * don't enter it.
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {
  lane: 32,
  bar: 24,         // the box a material draws its bar in
  top: 4,
  rank: 26,        // px for the rank number
  char: 6.1,       // px per letter of a name
  names: {min: 40, max: 132},
  nameGap: 12,
  valueGap: 11,    // from the bar's end to its number: clears the dither bar's side face
  axis: 22,
  maxWidth: 560,
  minPlot: 96,
};

const RESIZE = {grow: {duration: DURATION.medium, ease: EASE.smooth}, shrink: {duration: DURATION.medium, ease: EASE.smooth}, stagger: false};
const REORDER = {duration: 420, ease: /* @__PURE__ */ bezier(0.6, 0, 0.2, 1), after: 220, gap: 22, gaps: 180};
const HOVER = {grow: MOTION.hoverIn, shrink: MOTION.hoverIn, stagger: false};

export type RankedVariant = 'halftone' | 'counted' | 'window' | 'shaded';

export interface RankedChartProps<T> {
  data: readonly T[];
  /** Name key. Names identify rows, so they must be unique. */
  x: keyof T;
  /** Value key. Rows are sorted by it, largest first. */
  y: keyof T;
  title: string;
  caption?: string;
  unit?: string;
  /** How bars are drawn. `counted` suits whole numbers; `shaded` is the plain material. */
  variant?: RankedVariant;
  /** The picture behind the rows of a `window`: brightness 0..1 at (u, v), both 0..1 from the top left. Define it outside the component. */
  picture?: Picture;
  material?: Material<any, any>;
  palette?: PaletteName;
  pitch?: number;
  /** Controlled selection, by name. */
  selected?: string | null;
  defaultSelected?: string | null;
  onSelectedChange?: (name: string | null) => void;
  motion?: MotionMode;
}

export function RankedChart<T>(props: RankedChartProps<T>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Ranked {...props} />
    </MotionModeContext.Provider>
  );
}

function Ranked<T>({data, x, y, title, caption, unit = '', variant = 'halftone', picture, material = ditherRanked, palette = 'tide', pitch = 2, selected: selectedProp, defaultSelected = null, onSelectedChange}: RankedChartProps<T>) {
  const id = 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useMotionMode() === 'reduced';
  const ramp = useMemo(() => rampOf(palette), [palette]);
  const signal = useMemo(() => rampOf(SIGNAL[palette]), [palette]);
  const ownDefs = useMissingDefs(material, [ramp, signal], pitch);
  const [box, measured] = useWidth<HTMLDivElement>(LAYOUT.maxWidth);
  const [pointer, setPointer] = useState<{x: number; y: number} | null>(null);

  // Rows in rank order. A selection follows its name, whatever rank it moves to.
  const rows = useMemo(() => data.map((d) => ({name: String(d[x]), value: Math.max(0, Number(d[y]) || 0)})).sort((a, b) => b.value - a.value), [data, x, y]);
  const [ownSelected, setOwnSelected] = useState(defaultSelected);
  const selectedName = selectedProp !== undefined ? selectedProp : ownSelected;
  const found = rows.findIndex((r) => r.name === selectedName);
  const {active, focused, selected, point, toggle, plotProps} = useCursor({
    data: rows,
    selected: found < 0 ? null : found,
    onSelectedChange: (i) => {
      const name = i === null ? null : rows[i].name;
      if (selectedProp === undefined) setOwnSelected(name);
      onSelectedChange?.(name);
    },
    grid: {rows: 1},
  });

  const {lane, bar, top} = LAYOUT;
  const longest = Math.max(0, ...rows.map((r) => r.name.length)) * LAYOUT.char;
  const names = Math.min(LAYOUT.names.max, Math.max(LAYOUT.names.min, longest), Math.max(LAYOUT.names.min, measured * 0.34));
  const digits = Math.max(1, ...rows.map((r) => String(r.value).length));
  const plotX = Math.ceil((LAYOUT.rank + names + LAYOUT.nameGap) / 8) * 8;
  const width = Math.min(LAYOUT.maxWidth, measured);
  const plot = {x: plotX, y: top, width: Math.max(LAYOUT.minPlot, width - plotX - LAYOUT.valueGap - digits * LAYOUT.char), height: rows.length * lane};
  const vx = linearScale([0, Math.max(0, ...rows.map((r) => r.value))], [0, plot.width], {count: plot.width < 260 ? 2 : 3});

  // Each name keeps one travel channel for its length and one for its lane. Lengths travel as shares of the
  // scale, so a change of width resizes the bars at once and only a change of data moves them.
  const channels = useRef(new Map<string, number>()).current;
  for (const r of rows) if (!channels.has(r.name)) channels.set(r.name, channels.size);
  const lengths = new Array<number>(channels.size).fill(0);
  const lanes = new Array<number>(channels.size).fill(Math.max(0, rows.length - 1) * lane);
  rows.forEach((r, i) => {
    lengths[channels.get(r.name)!] = r.value / vx.domain[1];
    lanes[channels.get(r.name)!] = i * lane;
  });
  const ranks = new Map(rows.map((r, i) => [channels.get(r.name)!, i]));
  const gap = Math.min(REORDER.gap, REORDER.gaps / Math.max(1, rows.length - 1));
  const length = useTravel(lengths, {config: RESIZE});
  const place = useTravel(lanes, {config: {grow: REORDER, shrink: REORDER, stagger: false, delay: (c) => REORDER.after + (ranks.get(c) ?? 0) * gap}, enter: plot.height});
  // Where each row's current move started, to know how far it is from both ends.
  const moves = useRef(new Map<number, {from: number; to: number}>()).current;
  lanes.forEach((to, c) => {
    if (moves.get(c)?.to !== to) moves.set(c, {from: place[c] ?? to, to});
  });

  const lifts = useTravel(Array.from({length: channels.size}, (_, c) => (active !== null && channels.get(rows[active].name) === c ? 1 : 0)), {config: HOVER});

  const all = rows.map((r, i) => {
    const c = channels.get(r.name)!;
    const mark: Mark = {id: `${id}-${c}`, kind: 'bar', index: i, series: String(y), x: plot.x, y: plot.y + (place[c] ?? i * lane) + (lane - bar) / 2, width: Math.max(0, length[c] ?? lengths[c]) * plot.width, height: bar, base: plot.x, value: r.value, edge: lengths[c] * plot.width};
    const state: MarkState = {...REST_STATE, active: active === i, focused: focused && active === i, selected: selected === i, dimmed: active !== null && active !== i};
    // 0 in its lane, 1 once it is clear of both the lane it left and the one it is going to.
    const at = place[c] ?? i * lane;
    const move = moves.get(c)!;
    const away = Math.min(1, Math.min(Math.abs(at - move.from), Math.abs(at - move.to)) / (lane * 0.5));
    const rising = move.to < move.from;
    return {...r, rank: i, mark, state, away, rising, lift: Math.min(1, Math.max(0, lifts[c] ?? 0) + (rising ? 0.6 * away : 0)), says: Math.abs(mark.width - lengths[c] * plot.width) < 0.5 ? r.value : (mark.width / plot.width) * vx.domain[1]};
  });
  // Drawing order: rows moving down, rows moving up with the new leader last, the selected row, the active one.
  const weight = (r: (typeof all)[number]) => (r.state.active ? 8 : 0) + (r.state.selected ? 4 : 0) + (r.rising && r.away > 0 ? 1.9 - r.rank / rows.length : 0);
  const drawn = [...all].sort((a, b) => weight(a) - weight(b));

  const ctx: Omit<PaintContext, 'dt'> = {id, pitch, ramp, signal, defs: (r) => defsPrefix(material, r, pitch), plot, tick: currentTick(), reduced, pointer};
  const shaded = variant === 'shaded' ? drawn : [];
  const shadedBars = usePaint(material, shaded.map((r) => r.mark), shaded.map((r) => r.state), ctx, solidRanked);
  const look = {id, plot, ramp, signal, material: material.name};
  const domain = vx.domain[1];
  const windowed = variant === 'window';
  const own = usePicture(windowed, picture ?? sunrise, ramp, material.name, plot.width, plot.height);
  const other = usePicture(windowed && selected !== null, picture ?? sunrise, signal, material.name, plot.width, plot.height);
  const draw = (row: (typeof all)[number]) =>
    variant === 'halftone' ? <Halftone {...look} row={row} /> : variant === 'counted' ? <Counted {...look} row={row} domain={domain} /> : windowed ? <Window {...look} row={row} src={row.state.selected ? other : own} /> : null;
  const block = variant === 'counted' ? blockSize(domain, plot.width) : 1;

  const total = rows.reduce((a, r) => a + r.value, 0);
  const decimals = decimalsOf(rows.map((r) => r.value));
  const shown = active ?? selected;
  const fits = Math.floor(names / LAYOUT.char);
  const floor = plot.y + plot.height;

  return (
    <Frame
      title={title}
      caption={caption}
      material={material.name}
      kind="ranked"
      readout={{value: shown === null ? total : rows[shown].value, digits: String(Math.floor(shown === null ? total : (rows[0]?.value ?? 0))).length + decimals, decimals, label: shown === null ? `total ${unit}`.trim() : rows[shown].name}}
      plotProps={plotProps}
      keys="Use up and down arrow keys to move between rows, Enter to select."
      live={active !== null ? `${active + 1} of ${rows.length}, ${rows[active].name}: ${`${rows[active].value} ${unit}`.trim()}${selected === active ? ', selected' : ''}` : ''}
    >
      <div ref={box}>
        <svg
          width={width}
          height={floor + LAYOUT.axis}
          shapeRendering="crispEdges"
          aria-hidden
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setPointer({x: e.clientX - r.left, y: e.clientY - r.top});
          }}
          onPointerLeave={() => setPointer(null)}
        >
          {variant === 'shaded' && ownDefs}
          {vx.ticks.map((t) => (
            <g key={t}>
              <rect x={Math.round(plot.x + vx(t))} y={plot.y - 4} width={1} height={plot.height + 4} fill={t === 0 ? 'var(--dc-rule)' : 'var(--dc-grid)'} />
              <text x={plot.x + vx(t)} y={floor + 14} textAnchor="middle" className="bar-tick">
                {t}
              </text>
            </g>
          ))}
          {rows.map((_, i) => (
            <text key={i} x={0} y={plot.y + i * lane + lane / 2 + 3.5} className="bar-tick ranked-place">
              {String(i + 1).padStart(2, '0')}
            </text>
          ))}
          {variant === 'halftone' && material.name === 'gooey' && <MeltDefs {...look} />}
          {windowed && <WindowGhost {...look} src={own} lane={lane} count={rows.length} />}
          {shadedBars}
          {drawn.map((row) => {
            const {name, mark, state, away, rising, says} = row;
            const mid = mark.y + bar / 2 + 3.5;
            return (
              <g key={mark.id} data-dc-mark data-active={state.active || undefined} data-selected={state.selected || undefined} opacity={rising || !away ? undefined : 1 - 0.7 * away}>
                {rising && away > 0 && variant !== 'shaded' && <rect x={LAYOUT.rank} y={mark.y - 2} width={width - LAYOUT.rank} height={bar + 4} fill="var(--page-ground, Canvas)" opacity={Math.min(1, away * 3)} />}
                <g className="ranked-row" data-dimmed={state.dimmed || undefined}>
                  {draw(row)}
                  <text x={plot.x - LAYOUT.nameGap} y={mid} textAnchor="end" className="bar-day">
                    {name.length > fits ? `${name.slice(0, Math.max(1, fits - 1))}…` : name}
                  </text>
                  <text x={plot.x + mark.width + LAYOUT.valueGap} y={mid} className="bar-day">
                    {says === row.value ? row.value : says.toFixed(decimals)}
                  </text>
                </g>
              </g>
            );
          })}
          {/* Lanes take the pointer, not rows: a target never moves from under it. */}
          {rows.map((_, i) => (
            <rect key={i} x={0} y={plot.y + i * lane} width={width} height={lane} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />
          ))}
        </svg>
      </div>
      {block > 1 && <p className="ranked-note">{`1 block = ${block} ${unit}`.trim()}</p>}
    </Frame>
  );
}

/** Decimal places the values use, two at most. */
export function decimalsOf(values: readonly number[]) {
  return Math.min(2, Math.max(0, ...values.map((v) => (String(v).split('.')[1] ?? '').length)));
}
