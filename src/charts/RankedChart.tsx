import {forwardRef, useMemo, useRef, useState, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, read, type Accessor, type Amount, type Label} from '../accessor';
import {ChartRoot, PlotScaleProvider, useChartId, useRamps, useSelection, writer, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {currentTick} from '../clock';
import {bezier, DURATION, EASE, MOTION} from '../engine/motion';
import {MotionModeContext, useMotionMode} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {defsPrefix, useMissingDefs} from '../material/defs';
import {ditherRanked} from '../material/dither';
import {usePaint} from '../material/paint';
import {solidRanked} from '../material/solid';
import {REST_STATE, type Mark, type MarkState, type PaintContext} from '../material/types';
import {linearScale} from '../scales';
import {useWidth} from '../use-width';
import {blockSize, Counted, Halftone, MeltDefs, sunrise, usePicture, Window, WindowGhost, type ChartVariant, type Picture} from './looks';

/* ─────────────────────────────────────────────────────────
 * RANKED BARS (demo/prototypes/ranked.html, looks in looks.tsx)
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

const PITCH = 2;

export interface RankedChartProps<T> extends ChartProps<T>, SelectionProps<T> {
  /** Each row's name. Names identify rows from one order to the next, so they must be unique. */
  x: Accessor<T, Label>;
  /** Each row's value. Rows are sorted by it, largest first, and rows with no value go last. */
  y: Accessor<T, Amount>;
  /** How bars are drawn. `counted` suits whole numbers; `shaded` is the plain material. */
  variant?: ChartVariant;
  /** The picture behind the rows of a `window`: brightness 0..1 at (u, v), both 0..1 from the top left. Define it outside your component. */
  picture?: Picture;
  /** The least the value axis reaches. */
  max?: number;
}

function Ranked<T>({data, x, y, title, caption, unit = '', format, locale = 'en-GB', variant = 'halftone', picture = sunrise, max = 0, material = ditherRanked, palette = 'tide', selectedPalette, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: RankedChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look_] = useOnLight(appearance);
  const reduced = useMotionMode() === 'reduced';
  const [ramp, signal] = useRamps(onLight, palette, selectedPalette);
  const ownDefs = useMissingDefs(material, [ramp, signal], PITCH);
  const [box, measured] = useWidth<HTMLDivElement>(LAYOUT.maxWidth);
  const [pointer, setPointer] = useState<{x: number; y: number} | null>(null);

  // Rows in rank order. A selection follows its name, whatever rank it moves to.
  const rows = useMemo(() => data.map((d, i) => ({datum: d, name: String(read(x, d, i)), value: amount(y, d, i)})).sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || 0), [data, x, y]);
  const keys = rows.map((r) => r.name);
  const {active, focused, found: selected, point, toggle, plotProps} = useSelection({data: rows.map((r) => r.datum), keys, grid: {rows: 1}, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const {say, withUnit} = writer(format, locale, unit);

  const {lane, bar, top} = LAYOUT;
  const longest = Math.max(0, ...rows.map((r) => r.name.length)) * LAYOUT.char;
  const names = Math.min(LAYOUT.names.max, Math.max(LAYOUT.names.min, longest), Math.max(LAYOUT.names.min, measured * 0.34));
  const digits = Math.max(1, ...rows.map((r) => say(r.value).length));
  const plotX = Math.ceil((LAYOUT.rank + names + LAYOUT.nameGap) / 8) * 8;
  const width = Math.min(LAYOUT.maxWidth, measured);
  const plot = {x: plotX, y: top, width: Math.max(LAYOUT.minPlot, width - plotX - LAYOUT.valueGap - digits * LAYOUT.char), height: rows.length * lane};
  const vx = linearScale([0, Math.max(max, ...rows.map((r) => r.value ?? 0))], [0, plot.width], {count: plot.width < 260 ? 2 : 3});

  // Each name keeps one travel channel for its length and one for its lane. Lengths travel as shares of the
  // scale, so a change of width resizes the bars at once and only a change of data moves them.
  const channels = useRef(new Map<string, number>()).current;
  for (const r of rows) if (!channels.has(r.name)) channels.set(r.name, channels.size);
  const lengths = new Array<number>(channels.size).fill(0);
  const lanes = new Array<number>(channels.size).fill(Math.max(0, rows.length - 1) * lane);
  rows.forEach((r, i) => {
    lengths[channels.get(r.name)!] = Math.max(0, r.value ?? 0) / vx.domain[1];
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
    const mark: Mark = {id: `${id}-${c}`, kind: 'bar', index: i, series: 'y', x: plot.x, y: plot.y + (place[c] ?? i * lane) + (lane - bar) / 2, width: Math.max(0, length[c] ?? lengths[c]) * plot.width, height: bar, base: plot.x, value: r.value ?? 0, edge: lengths[c] * plot.width};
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

  const ctx: Omit<PaintContext, 'dt'> = {id, pitch: PITCH, ramp, signal, defs: (r) => defsPrefix(material, r, PITCH), plot, tick: currentTick(), reduced, pointer};
  const shaded = variant === 'shaded' ? drawn : [];
  const shadedBars = usePaint(material, shaded.map((r) => r.mark), shaded.map((r) => r.state), ctx, solidRanked);
  const look = {id, plot, ramp, signal, material: material.name};
  const domain = vx.domain[1];
  const windowed = variant === 'window';
  const own = usePicture(windowed, onLight, picture, ramp, material.name, plot.width, plot.height);
  const other = usePicture(windowed && selected !== null, onLight, picture, signal, material.name, plot.width, plot.height);
  const draw = (row: (typeof all)[number]) =>
    variant === 'halftone' ? <Halftone {...look} row={row} /> : variant === 'counted' ? <Counted {...look} row={row} domain={domain} /> : windowed ? <Window {...look} row={row} src={row.state.selected ? other : own} /> : null;
  const block = variant === 'counted' ? blockSize(domain, plot.width) : 1;

  const known = rows.filter((r) => r.value !== null);
  const total = known.reduce((a, r) => a + r.value!, 0);
  const decimals = decimalsOf(rows.map((r) => r.value));
  const shown = active ?? selected;
  const fits = Math.floor(names / LAYOUT.char + 0.01);
  const floor = plot.y + plot.height;

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="ranked"
      variant={variant}
      material={material.name}
      state={{
        id,
        look: look_,
        title,
        caption,
        format,
        reading: {value: shown === null ? total : rows[shown].value, digits: String(Math.floor(shown === null ? total : (rows[0]?.value ?? 0))).length + decimals, decimals, label: shown === null ? `total ${unit}`.trim() : rows[shown].name},
        keys: 'Use up and down arrow keys to move between rows, Enter to select.',
        live: active === null ? '' : `${active + 1} of ${rows.length}, ${rows[active].name}: ${withUnit(rows[active].value)}${selected === active ? ', selected' : ''}`,
        note: block > 1 ? `1 block = ${block} ${unit}`.trim() : undefined,
        height: Math.max(3, rows.length) * lane + LAYOUT.axis,
        loading,
        nothing: known.length ? null : empty,
        plotProps,
        plot: ({grid, axes, children}) => (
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
              {(grid || t === 0) && <rect x={Math.round(plot.x + vx(t))} y={plot.y - 4} width={1} height={plot.height + 4} fill={t === 0 ? 'var(--dc-rule)' : 'var(--dc-grid)'} />}
              {axes && (
                <text x={plot.x + vx(t)} y={floor + 14} textAnchor="middle" className="dc-tick">
                  {say(t)}
                </text>
              )}
            </g>
          ))}
          {rows.map((_, i) => (
            <text key={i} x={0} y={plot.y + i * lane + lane / 2 + 3.5} className="dc-tick dc-place">
              {String(i + 1).padStart(2, '0')}
            </text>
          ))}
          {variant === 'halftone' && material.name === 'gooey' && <MeltDefs id={id} long={plot.width} />}
          {windowed && <WindowGhost {...look} src={own} lane={lane} count={rows.length} />}
          {shadedBars}
          {drawn.map((row) => {
            const {name, mark, state, away, rising, says} = row;
            const mid = mark.y + bar / 2 + 3.5;
            return (
              <g key={mark.id} data-dc-mark data-active={state.active || undefined} data-selected={state.selected || undefined} opacity={rising || !away ? undefined : 1 - 0.7 * away}>
                {rising && away > 0 && variant !== 'shaded' && <rect x={LAYOUT.rank} y={mark.y - 2} width={width - LAYOUT.rank} height={bar + 4} fill="var(--page-ground, Canvas)" opacity={Math.min(1, away * 3)} />}
                <g className="dc-mark" data-dimmed={state.dimmed || undefined}>
                  {draw(row)}
                  <text x={plot.x - LAYOUT.nameGap} y={mid} textAnchor="end" className="dc-label">
                    {name.length > fits ? `${name.slice(0, Math.max(1, fits - 1))}…` : name}
                  </text>
                  <text x={plot.x + mark.width + LAYOUT.valueGap} y={mid} className="dc-label">
                    {says === null || says === row.value ? say(row.value) : say(Number(says.toFixed(decimals)))}
                  </text>
                </g>
              </g>
            );
          })}
          <PlotScaleProvider value={{scale: vx, along: 'right', box: plot, signal}}>{children}</PlotScaleProvider>
          {/* Lanes take the pointer, not rows: a target never moves from under it. */}
          {rows.map((_, i) => (
            <rect key={i} x={0} y={plot.y + i * lane} width={width} height={lane} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />
          ))}
        </svg>
      </div>
        ),
      }}
    />
  );
}

/** One row for each name, longest first. Rows move to new places when the order changes. */
export const RankedChart = /* @__PURE__ */ forwardRef(function RankedChart<T>(props: RankedChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Ranked {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as <T>(props: RankedChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
