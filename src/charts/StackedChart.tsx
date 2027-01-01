import {forwardRef, useState, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, labelEvery, read, type Accessor, type Amount, type KeysOf, type Label} from '../accessor';
import {axisRoom, ChartRoot, PlotScaleProvider, useChartId, useRamps, useSelection, writer, YGrid, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {MOTION, staggerOf} from '../engine/motion';
import {MotionModeContext} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {rampFor, type Palette} from '../material/ramp';
import {texturePattern} from '../material/texture';
import {linearScale} from '../scales';
import {useWidth} from '../use-width';
import {Jelly} from './jelly';
import {f} from './looks';
import {JellyLight} from '../material/gooey/jelly';
import {Legend, seriesPalettes} from './series';

/* ─────────────────────────────────────────────────────────
 * STACKED BARS
 *
 * Several values for each name. Every series has a palette and a pattern of
 * its own, so they can be told apart without color.
 *
 *   stacked  on top of each other: the total is the height
 *   grouped  side by side: every series starts at the axis
 *   share    stacked to the full height: each part of 100%
 *
 * Only the lowest part of a stack can be compared from bar to bar, because
 * the rest start at different heights. So picking a series in the legend
 * moves it down to the axis and the others up on top of it.
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {
  fill: 0.67,
  bar: {least: 6, most: 48},
  step: {least: 14},
  labelHeight: 22,
  headroom: 14,
  right: 12,
  gap: 2, // px of page between two parts
};
/** The two stops a pattern is drawn in: the middle of the series' palette, where its hue is clearest. */
const TONES = [2, 3] as const;
/** Parts change places together, so they never cross: one timing in both directions. */
const MOVE = /* @__PURE__ */ (() => ({grow: MOTION.grow, shrink: MOTION.grow}))();
/** x, width, start and height. */
const CHANNELS = 4;

export type StackedVariant = 'stacked' | 'grouped' | 'share';

export interface StackedChartProps<T> extends Omit<ChartProps<T>, 'selectedPalette'>, SelectionProps<T> {
  /** Each bar's name. Names are the selection's keys, so they should be unique. */
  x: Accessor<T, Label>;
  /** The keys that hold each series' value, from the axis up. */
  y: readonly (KeysOf<T, Amount> & string)[];
  /** What to call each series. The default is its key. */
  names?: Partial<Record<string, string>>;
  /** The first series' palette. The others follow in an order that keeps neighbours apart. */
  palette?: Palette;
  /** One palette per series. Overrides `palette`. */
  palettes?: readonly Palette[];
  variant?: StackedVariant;
  /** The series moved down to the axis. Pass it with `onSeriesChange` to control it. */
  series?: string | null;
  defaultSeries?: string | null;
  onSeriesChange?: (key: string | null) => void;
  /** A short name for the axis. The full one is still read out. */
  tickLabel?: (datum: T, index: number) => string;
  /** The plot's height in px. */
  height?: number;
  /** The least the value axis reaches. Not used by `share`. */
  max?: number;
}

/** One part as jelly. The stack is held at the axis and leans as one: `low` and `high` are how far its two ends are pushed, so each part goes on where the one under it stops. */
function slab(x: number, y: number, w: number, h: number, round: number, low: number, high: number) {
  const r = Math.min(round, h / 2, w / 2);
  const [t, b, m] = [y, y + h, x + (low + high) / 2];
  const [lt, lb] = [x + high, x + low];
  return `M${f(lt + r)} ${f(t)}H${f(lt + w - r)}Q${f(lt + w)} ${f(t)} ${f(lt + w)} ${f(t + r)}Q${f(m + w)} ${f((t + b) / 2)} ${f(lb + w)} ${f(b - r)}Q${f(lb + w)} ${f(b)} ${f(lb + w - r)} ${f(b)}H${f(lb + r)}Q${f(lb)} ${f(b)} ${f(lb)} ${f(b - r)}Q${f(m)} ${f((t + b) / 2)} ${f(lt)} ${f(t + r)}Q${f(lt)} ${f(t)} ${f(lt + r)} ${f(t)}Z`;
}
/** px the stack is pushed at a share of the plot's height. */
const lean = (sway: number, up: number) => sway * 9 * up * up;

function Stacked<T>({data, x, y, names: called, title, caption, unit = '', format, locale = 'en-GB', tickLabel, variant = 'stacked', height = 200, max = 0, material, palette = 'iris', palettes, motion: _motion, appearance, loading = false, empty = 'No data', series: seriesProp, defaultSeries = null, onSeriesChange, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: StackedChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look] = useOnLight(appearance);
  const [, signal] = useRamps(onLight, palette);
  const [box, measured] = useWidth<HTMLDivElement>(536);
  const [ownSeries, setOwnSeries] = useState(defaultSeries);
  const wanted = seriesProp !== undefined ? seriesProp : ownSeries;
  const picked = wanted !== null && y.includes(wanted as (typeof y)[number]) ? wanted : null;
  const pick = (key: string | null) => {
    if (seriesProp === undefined) setOwnSeries(key);
    onSeriesChange?.(key);
  };

  const labels = data.map((d, i) => String(read(x, d, i)));
  const values = data.map((d, i) => y.map((key) => amount(key as Accessor<T, Amount>, d, i)));
  const totals = values.map((row) => row.reduce<number>((a, v) => a + Math.max(0, v ?? 0), 0));
  const {active, found: selected, point, toggle, plotProps} = useSelection({data, keys: labels, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const {say, withUnit} = writer(format, locale, unit);
  const nameOf = (key: string) => called?.[key] ?? key;

  const share = variant === 'share';
  const grouped = variant === 'grouped';
  const count = Math.max(1, data.length);
  const top = share ? 100 : Math.max(max, ...(grouped ? values.flat().map((v) => v ?? 0) : totals));
  const vy = linearScale([0, top], [LAYOUT.headroom + height, LAYOUT.headroom], {count: height < 140 ? 2 : share ? 4 : 3});
  const axis = share ? (v: number) => `${v}%` : say;
  const left = axisRoom(vy, axis);
  const step = Math.max(LAYOUT.step.least, Math.floor((measured - left - LAYOUT.right) / count));
  const wide = Math.min(LAYOUT.bar.most * (grouped ? 1.5 : 1), Math.max(LAYOUT.bar.least, Math.floor((step * (grouped ? 0.8 : LAYOUT.fill)) / 2) * 2));
  const plot = {x: left, y: LAYOUT.headroom, width: count * step, height};
  const base = plot.y + height;

  // The picked series is first, so it stands on the axis.
  const order = y.map((_, s) => s).sort((a, b) => Number(y[b] === picked) - Number(y[a] === picked) || a - b);
  const targets: number[] = [];
  values.forEach((row, i) => {
    const at: number[][] = [];
    let from = 0;
    order.forEach((s, place) => {
      const v = Math.max(0, row[s] ?? 0);
      const tall = (base - vy(share ? (totals[i] ? (v / totals[i]) * 100 : 0) : v)) / height;
      const each = grouped ? wide / y.length : wide;
      // Places across are shares of a step, so a change of width isn't a change of data.
      at[s] = [((step - wide) / 2 + (grouped ? place * each : 0)) / step, each / step, grouped ? 0 : from, tall];
      from += tall;
    });
    targets.push(...at.flat());
  });
  const per = CHANNELS * Math.max(1, y.length);
  const wait = staggerOf(count);
  const now = useTravel(targets, {config: {...MOVE, stagger: false, delay: (channel) => Math.floor(channel / per) * wait}});

  const hues = seriesPalettes(y.length, palette, palettes);
  const ramps = hues.map((hue) => rampFor(hue, onLight));
  const name = material?.name ?? 'dither';
  const fills = ramps.map((ramp, s) => (name === 'solid' ? ramp.body : name === 'gooey' ? `url(#${id}-liquid-${s})` : `url(#${id}-texture-${s})`));
  const round = name === 'gooey' ? 7 : 0;

  const shown = active ?? selected;
  const at = picked === null ? -1 : y.indexOf(picked as (typeof y)[number]);
  const known = values.flat().filter((v): v is number => v !== null);
  const sums = y.map((_, s) => values.reduce((a, row) => a + Math.max(0, row[s] ?? 0), 0));
  const reading = at < 0 ? (shown === null ? totals.reduce((a, v) => a + v, 0) : totals[shown]) : shown === null ? sums[at] : values[shown][at];
  const decimals = decimalsOf(known);
  const ticks = data.map((d, i) => (tickLabel ? tickLabel(d, i) : labels[i]));
  const every = labelEvery(Math.max(1, ...ticks.map((l) => l.length)), step);
  const part = (i: number, s: number) => (share && totals[i] ? `${Math.round((Math.max(0, values[i][s] ?? 0) / totals[i]) * 100)}%` : say(values[i][s]));

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="stacked"
      variant={variant}
      material={name}
      state={{
        id,
        look,
        title,
        caption,
        format,
        reading: {value: reading, decimals, digits: String(Math.floor(totals.reduce((a, v) => a + v, 0))).length + decimals, label: [at < 0 ? '' : nameOf(picked!), shown === null ? `total ${unit}`.trim() : labels[shown]].filter(Boolean).join(', ')},
        keys: 'Use left and right arrow keys to move between bars, Enter to select.',
        live: active === null ? '' : `${labels[active]}: ${withUnit(totals[active])}. ${y.map((key, s) => `${nameOf(key)} ${part(active, s)}`).join(', ')}`,
        height: base + LAYOUT.labelHeight + 40,
        loading,
        nothing: known.length ? null : empty,
        plotProps,
        plot: ({grid, axes, children}) => (
          <div ref={box}>
            <svg width={plot.x + plot.width + LAYOUT.right} height={base + LAYOUT.labelHeight} shapeRendering="crispEdges" aria-hidden>
              <defs>
                {name === 'gooey'
                  ? ramps.map((ramp, s) => (
                      <g key={s}>
                        <linearGradient id={`${id}-liquid-${s}`} x2="0" y2="1">
                          <stop stopColor={ramp.light} />
                          <stop offset="0.7" stopColor={ramp.body} />
                        </linearGradient>
                        <JellyLight id={`${id}-jelly-${s}`} ramp={ramp} />
                      </g>
                    ))
                  : name !== 'solid' && ramps.map((ramp, s) => <g key={s}>{texturePattern(id, ramp, name === 'pixel' ? 4 : 2, s, TONES)}</g>)}
              </defs>
              <YGrid scale={vy} x={left - 4} width={plot.width + 4} grid={grid} axes={axes} say={axis} />
              {data.map((_, i) => {
                const x0 = plot.x + i * step;
                return (
                  <g key={labels[i]} className="dc-mark" data-dimmed={(active !== null && active !== i) || undefined}>
                    {y.map((key, s) => {
                      const c = (i * y.length + s) * CHANNELS;
                      const dx = (now[c] ?? 0) * step;
                      const w = (now[c + 1] ?? 0) * step;
                      const from = now[c + 2] ?? 0;
                      const tall = now[c + 3] ?? 0;
                      const h = tall * height;
                      // The gap is cut from the top of each part, and from the side when they stand in a group.
                      const shownHeight = Math.max(0, h - (grouped ? 0 : Math.min(LAYOUT.gap, h / 2)));
                      if (shownHeight < 0.5) return null;
                      const [x, y_, wide_] = [x0 + dx, base - from * height - h + (h - shownHeight), Math.max(1, w - (grouped ? 1 : 0))];
                      const part_ = {className: 'dc-mark', 'data-dimmed': (picked !== null && picked !== key) || undefined, fill: fills[s]};
                      return name === 'gooey' ? (
                        <Jelly key={key} {...part_} touch={active === i} filter={`url(#${id}-jelly-${s})`} shape={(j) => slab(x, y_, wide_, shownHeight, round, lean(j.sway, from), lean(j.sway, from + tall))} />
                      ) : (
                        <rect key={key} {...part_} x={f(x)} y={f(y_)} width={f(wide_)} height={f(shownHeight)} />
                      );
                    })}
                    {selected === i && <rect x={x0 + (step - wide) / 2} y={base + 2} width={wide} height={3} fill={signal.rise[2]} />}
                  </g>
                );
              })}
              {data.map((_, i) => (
                <g key={labels[i]} data-dc-mark data-active={active === i || undefined} data-selected={selected === i || undefined}>
                  <rect x={plot.x + i * step} y={0} width={step} height={base + LAYOUT.labelHeight} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />
                  {axes && i % every === 0 && (
                    <text x={plot.x + (i + 0.5) * step} y={base + 17} textAnchor="middle" className="dc-label">
                      {ticks[i]}
                    </text>
                  )}
                </g>
              ))}
              <PlotScaleProvider value={{scale: vy, along: 'up', box: plot, signal}}>{children}</PlotScaleProvider>
            </svg>
            <Legend label="Series" picked={picked} onPick={pick} items={y.map((key, s) => ({key, name: nameOf(key), fill: name === 'gooey' ? ramps[s].body : fills[s], value: shown === null ? undefined : part(shown, s)}))} />
          </div>
        ),
      }}
    />
  );
}

/** Several values for each name, stacked, side by side, or as shares of 100%. */
export const StackedChart = /* @__PURE__ */ forwardRef(function StackedChart<T>(props: StackedChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Stacked {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as unknown as <T>(props: StackedChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
