import {forwardRef, memo, useRef, useState, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, read, type Accessor, type Amount, type KeysOf, type Label} from '../accessor';
import {ChartRoot, useChartId, useRamps, useSelection, writer, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {MOTION, staggerOf} from '../engine/motion';
import {MotionModeContext} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {JellyLight, type Wobble} from '../material/gooey/jelly';
import type {Ramp} from '../material/types';
import {useWidth} from '../use-width';
import {Jelly} from './jelly';
import {f, HALFTONE, inkAt, Inks, mix, pitchOf, stamp} from './looks';

/* ─────────────────────────────────────────────────────────
 * MATRIX
 *
 * Several measures of several things: models down the side, benchmarks across
 * the top. A patch of dots stands for each value, larger and brighter dots
 * for more, with the number under it.
 *
 *   halftone  one patch per value. The best in each column is underlined
 *   counted   one block per try, filled when it passed: `of` says how
 *             many. The header adds them up
 *
 * Press a column's name to rank the rows by it. They move to their new places,
 * so it shows when the best at one thing is not the best at another.
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {head: 36, lane: 46, patch: 24, char: 6.1, names: {min: 40, max: 120}, nameGap: 14, column: {least: 46, most: 120}, gap: 8, bottom: 4};
const MOVE = /* @__PURE__ */ (() => ({grow: MOTION.grow, shrink: MOTION.grow}))();
const COUNTED = {gap: 2, least: 3};

export type MatrixVariant = 'halftone' | 'counted';

export interface MatrixChartProps<T> extends ChartProps<T>, Omit<SelectionProps<T>, 'selected' | 'defaultSelected'> {
  /** Each row's name. Names identify rows from one order to the next, so they must be unique. */
  x: Accessor<T, Label>;
  /** The keys that hold each column's value, from left to right. */
  y: readonly (KeysOf<T, Amount> & string)[];
  /** What to call each column. The default is its key. */
  names?: Partial<Record<string, string>>;
  variant?: MatrixVariant;
  /** How many tries each value is out of, for `counted`. */
  of?: number;
  /** The value of the emptiest patch. */
  min?: number;
  /** The value of the fullest. The default is the data's largest, or `of`. */
  max?: number;
  /** Columns where less is better, such as cost. */
  lower?: readonly string[];
  /** The column rows are ranked by. Pass it with `onSortChange` to control it. */
  sort?: string | null;
  defaultSort?: string | null;
  onSortChange?: (key: string | null) => void;
  /** The selected cell, as `row/column`. */
  selected?: string | null;
  defaultSelected?: string | null;
}

const Patch = /* @__PURE__ */ memo(function Patch({width, share, hue, material, light, touch}: {width: number; share: number; hue: Ramp; material: string; light: string; touch: boolean}) {
  const {patch} = LAYOUT;
  if (material === 'solid') return <rect width={width} height={patch} fill={mix(inkAt(hue, share), 'transparent', 70 - 70 * share)} />;
  if (material === 'gooey') {
    // A larger share is a taller, deeper body.
    const tall = patch * (0.3 + 0.7 * share);
    const shape = ({sway}: Wobble) => {
      const h = tall * (1 + 0.16 * sway);
      const inset = 1.5 * sway;
      const [l, r, t, b] = [inset, width - inset, (patch - h) / 2, (patch + h) / 2];
      const round = Math.min(8, h / 2);
      return `M${f(l + round)} ${f(t)}H${f(r - round)}Q${f(r)} ${f(t)} ${f(r)} ${f(t + round)}V${f(b - round)}Q${f(r)} ${f(b)} ${f(r - round)} ${f(b)}H${f(l + round)}Q${f(l)} ${f(b)} ${f(l)} ${f(b - round)}V${f(t + round)}Q${f(l)} ${f(t)} ${f(l + round)} ${f(t)}Z`;
    };
    return <Jelly shape={shape} touch={touch} fill={inkAt(hue, share)} filter={light} />;
  }
  const p = pitchOf(material);
  const square = material === 'pixel';
  const inks = new Inks();
  const columns = Math.floor(width / p);
  const ink = inkAt(hue, share);
  for (let row = 0; row < patch / p; row++) {
    for (let column = 0; column < columns; column++) {
      const cx = (column + (!square && row % 2 ? 1 : 0.5)) * p;
      if (cx + p * HALFTONE.to > columns * p + 1) continue;
      stamp(material, ink, inks, cx, (row + 0.5) * p, share, column, row);
    }
  }
  return (
    <g shapeRendering={square ? 'crispEdges' : 'auto'}>
      {inks.nodes()}
    </g>
  );
});

/** `passed` of `of` tries, in order: filled, then hollow. */
function Tries({width, passed, of, hue, material, light}: {width: number; passed: number; of: number; hue: Ramp; material: string; light: string}) {
  const each = Math.max(COUNTED.least, Math.floor((width + COUNTED.gap) / of) - COUNTED.gap);
  const box = (i: number) => {
    const on = i < passed;
    const x = i * (each + COUNTED.gap);
    return <rect key={i} x={on ? x : x + 0.5} y={on ? 0 : 0.5} width={on ? each : Math.max(1, each - 1)} height={on ? LAYOUT.patch : LAYOUT.patch - 1} rx={material === 'gooey' ? Math.min(5, each / 2) : 0} fill={on ? inkAt(hue, passed / of) : 'none'} stroke={on ? undefined : 'var(--dc-rule)'} />;
  };
  const all = Array.from({length: of}, (_, i) => i);
  return (
    <g shapeRendering={material === 'gooey' ? 'auto' : 'crispEdges'}>
      <g filter={material === 'gooey' && passed > 0 ? light : undefined}>{all.filter((i) => i < passed).map(box)}</g>
      {all.filter((i) => i >= passed).map(box)}
    </g>
  );
}

function Matrix<T>({data, x, y, names: called, title, caption, unit = '', format, locale = 'en-GB', variant = 'halftone', of = 1, min = 0, max, lower = [], sort: sortProp, defaultSort = null, onSortChange, material, palette = 'tide', selectedPalette, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: MatrixChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look] = useOnLight(appearance);
  const [ramp, signal] = useRamps(onLight, palette, selectedPalette);
  const [box, measured] = useWidth<HTMLDivElement>(536);
  const [ownSort, setOwnSort] = useState(defaultSort);
  const wanted = sortProp !== undefined ? sortProp : ownSort;
  const sort = wanted !== null && y.includes(wanted as (typeof y)[number]) ? wanted : null;
  const sortBy = (key: string | null) => {
    if (sortProp === undefined) setOwnSort(key);
    onSortChange?.(key);
  };
  const nameOf = (key: string) => called?.[key] ?? key;
  const isLower = (key: string) => lower.includes(key);

  const by = y.indexOf(sort as (typeof y)[number]);
  const rows = data
    .map((datum, i) => ({datum, name: String(read(x, datum, i)), values: y.map((key) => amount(key as Accessor<T, Amount>, datum, i))}))
    .sort((a, b) => {
      if (by < 0) return 0;
      const [p, q] = [a.values[by], b.values[by]];
      if (p === null || q === null) return p === q ? 0 : p === null ? 1 : -1;
      return isLower(sort!) ? p - q : q - p;
    });
  // Cells run down each column, so the arrow keys move the way the eye does.
  const cells = y.flatMap((key, c) => rows.map((r, i) => ({key: `${r.name}/${key}`, row: i, column: c, datum: r.datum, value: r.values[c]})));
  const {active, found: selected, point, toggle, plotProps} = useSelection({data: cells.map((c) => c.datum), keys: cells.map((c) => c.key), grid: {rows: Math.max(1, rows.length)}, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const {say, withUnit} = writer(format, locale, unit);

  const {lane, head, patch} = LAYOUT;
  const longest = Math.max(0, ...rows.map((r) => r.name.length)) * LAYOUT.char;
  const names = Math.min(LAYOUT.names.max, Math.max(LAYOUT.names.min, longest), Math.max(LAYOUT.names.min, measured * 0.28));
  const left = Math.ceil(names + LAYOUT.nameGap);
  const step = Math.min(LAYOUT.column.most, Math.max(LAYOUT.column.least, Math.floor((measured - left) / Math.max(1, y.length))));
  const wide = Math.floor((step - LAYOUT.gap) / 12) * 12;
  const width = left + step * y.length;
  const height = head + rows.length * lane + LAYOUT.bottom;

  const channels = useRef(new Map<string, number>()).current;
  for (const r of rows) if (!channels.has(r.name)) channels.set(r.name, channels.size);
  const lanes = new Array<number>(channels.size).fill(0);
  rows.forEach((r, i) => (lanes[channels.get(r.name)!] = i));
  const gap = staggerOf(rows.length);
  const at = useTravel(lanes, {config: {...MOVE, stagger: false, delay: (c) => (lanes[c] ?? 0) * gap}, enter: rows.length});

  const known = cells.map((c) => c.value).filter((v): v is number => v !== null);
  const counted = variant === 'counted';
  const top = max ?? (counted ? of : Math.max(min + 1e-9, ...known));
  const best = y.map((key, c) => {
    if (counted) return null;
    const column = rows.map((r) => r.values[c]).filter((v): v is number => v !== null);
    return column.length ? (isLower(key) ? Math.min(...column) : Math.max(...column)) : null;
  });
  const shareOf = (v: number, key: string) => {
    const s = Math.min(1, Math.max(0, (v - min) / (top - min || 1)));
    return isLower(key) ? 1 - s : s;
  };
  // Rows on their way up are drawn over the ones they pass.
  const drawn = rows.map((r, i) => [r, i] as const).sort(([a, i], [b, j]) => i - (at[channels.get(a.name)!] ?? i) - (j - (at[channels.get(b.name)!] ?? j))).reverse();
  const kind = material?.name ?? 'dither';
  const shown = active ?? selected;
  const cell = shown === null ? null : cells[shown];
  const lead = sort === null ? null : rows[0];
  const wins = rows.map((r) => r.values.filter((v, c) => v !== null && v === best[c]).length);
  const passed = known.reduce((a, v) => a + v, 0);
  const most = wins.indexOf(Math.max(...wins, 0));
  const saysOf = (v: number | null) => (counted && v !== null ? `${say(v)}/${of}` : say(v));
  const decimals = decimalsOf(known);
  const reading = cell ? {value: cell.value, label: `${rows[cell.row].name}, ${nameOf(y[cell.column])}`} : lead ? {value: lead.values[by], label: `${lead.name}, ${nameOf(sort!)}`} : counted ? {value: passed, label: `of ${known.length * of} passed`} : {value: rows.length ? wins[most] : null, label: rows.length ? `of ${y.length} led by ${rows[most].name}` : ''};

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="matrix"
      variant={variant}
      material={kind}
      state={{
        id,
        look,
        title,
        caption,
        format: cell || lead ? format : undefined,
        reading: {...reading, decimals: cell || lead ? decimals : 0, digits: cell || lead ? String(Math.floor(Math.max(0, ...known.map(Math.abs)))).length + decimals : String(counted ? passed : y.length).length},
        keys: 'Use the arrow keys to move between cells, Enter to select. The buttons above rank the rows.',
        live: active === null ? '' : `${rows[cells[active].row].name}, ${nameOf(y[cells[active].column])}: ${counted ? `${say(cells[active].value)} of ${of}` : withUnit(cells[active].value)}${best[cells[active].column] !== null && cells[active].value === best[cells[active].column] ? ', the best' : ''}${selected === active ? ', selected' : ''}`,
        height,
        loading,
        nothing: known.length ? null : empty,
        plotProps,
        plot: ({axes}) => (
          <div ref={box} className="dc-matrix">
            {axes && (
              // Buttons of their own: the plot around them reads the arrow keys and Enter.
              <div className="dc-columns" role="group" aria-label="Rank by" style={{paddingLeft: left, gridTemplateColumns: `repeat(${y.length}, ${step}px)`, height: head, width}} onKeyDown={(e) => e.stopPropagation()}>
                {y.map((key) => (
                  <button key={key} type="button" aria-pressed={sort === key} onClick={() => sortBy(sort === key ? null : key)}>
                    <span>{nameOf(key)}</span>
                  </button>
                ))}
              </div>
            )}
            <svg width={width} height={height - head} aria-hidden>
              {kind === 'gooey' && <defs><JellyLight id={`${id}-jelly`} ramp={ramp} soft={0.45} /><JellyLight id={`${id}-jelly-picked`} ramp={signal} soft={0.45} /></defs>}
              {sort !== null && <rect x={left + by * step - LAYOUT.gap / 2} y={-2} width={wide + LAYOUT.gap} height={rows.length * lane} fill="currentColor" opacity={0.05} />}
              {drawn.map(([r, i]) => {
                const place = at[channels.get(r.name)!] ?? i;
                return (
                  <g key={r.name} transform={`translate(0 ${f(place * lane)})`}>
                    {/* Between lanes a row has the page's own ground, so nothing shows through its dots. */}
                    {Math.abs(place - i) > 0.02 && <rect y={-4} width={width} height={lane - 2} fill="var(--page-ground, Canvas)" />}
                    <g data-active={cell?.row === i || undefined}>
                      <text x={names} y={patch / 2 + 3.5} textAnchor="end" className="dc-label">
                        {r.name.length * LAYOUT.char > names + 1 ? `${r.name.slice(0, Math.max(1, Math.floor(names / LAYOUT.char) - 1))}…` : r.name}
                      </text>
                    </g>
                    {r.values.map((v, c) => {
                      const n = c * rows.length + i;
                      const on = cell !== null && cell.row === i && cell.column === c;
                      const hue = selected === n ? signal : ramp;
                      const top_ = v !== null && v === best[c];
                      return (
                        <g key={y[c]} transform={`translate(${left + c * step} 0)`} className="dc-mark" data-dc-mark data-active={on || undefined} data-selected={selected === n || undefined} data-dimmed={(cell !== null && cell.row !== i && cell.column !== c) || undefined}>
                          {v === null ? <path d={`M0 ${patch / 2}h${wide}`} stroke="var(--dc-rule)" strokeDasharray="2 4" /> : counted ? <Tries width={wide} passed={Math.round(v)} of={of} hue={hue} material={kind} light={`url(#${id}-jelly${selected === n ? '-picked' : ''})`} /> : <Patch width={wide} share={shareOf(v, y[c])} hue={hue} material={kind} light={`url(#${id}-jelly${selected === n ? '-picked' : ''})`} touch={on} />}
                          <text x={0} y={patch + 13} className={top_ ? 'dc-marker-value dc-best' : 'dc-label'}>
                            {v === null ? '–' : saysOf(v)}
                          </text>
                          {top_ && <rect x={0} y={patch + 17} width={Math.max(8, saysOf(v).length * LAYOUT.char)} height={2} fill={hue.rise[2]} />}
                        </g>
                      );
                    })}
                  </g>
                );
              })}
              {/* Lanes take the pointer, not rows: a target never moves from under it. */}
              {cells.map((c, n) => (
                <rect key={c.key} x={left + c.column * step - LAYOUT.gap / 2} y={c.row * lane - 2} width={step} height={lane} fill="transparent" onPointerEnter={() => point(n)} onClick={() => toggle(n)} />
              ))}
            </svg>
          </div>
        ),
      }}
    />
  );
}

/** Several measures of several things, such as models by benchmark. Press a column to rank by it. */
export const MatrixChart = /* @__PURE__ */ forwardRef(function MatrixChart<T>(props: MatrixChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Matrix {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as unknown as <T>(props: MatrixChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
