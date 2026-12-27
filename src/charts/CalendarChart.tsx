import {forwardRef, useMemo, useState, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, read, type Accessor, type Amount, type Day} from '../accessor';
import {ChartRoot, useChartId, useRamps, useSelection, writer, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {currentTick} from '../clock';
import {datesIn, dayKey, dayOf} from '../dates';
import {MotionModeContext, useMotionMode} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {defsPrefix, useMissingDefs} from '../material/defs';
import {ditherCalendar} from '../material/dither';
import {usePaint} from '../material/paint';
import {tileRamp} from '../material/ramp';
import {solidCalendar} from '../material/solid';
import {REST_STATE, SWATCH, type Mark, type MarkState, type PaintContext} from '../material/types';

/* ─────────────────────────────────────────────────────────
 * CALENDAR CHART (demo/prototypes/heatmap.html, owner's pick)
 *
 * One day = one tile on a shared grid: weeks are columns, Monday to Sunday
 * rows. A day with nothing in it is an absence, not a dark value: each
 * material draws it as an empty place. The value is the tile's tone or its
 * liquid level, as a share of `max` (the scale saturates there: "8+").
 *
 * Selection takes the signal palette at the same value: it changes hue,
 * never the reading. Keys: ↑ ↓ by day (down a week), ← → by week, Home/End, Enter.
 * A legend (less → more) is drawn by the material itself.
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {
  cell: 24,        // px tile: three 8px pixels, so pixel sprites sit on the grid
  gutter: 8,
  axisWidth: 32,   // weekday labels
  headroom: 20,    // month labels
  monthGap: 40,    // px a month label needs before the next one
  labelGap: 8,     // px from a label to the grid
  baseline: 3,     // px to centre a tick label on a row
  legendGap: 14,   // px from the grid to the legend
  legendLabel: 34, // px for "more" right of the swatches
  legendBaseline: 10,
  bottom: 8,
};
const DAYS = 7;
const DAY_MS = 864e5;
/** Legend levels, less → more: empty, then the four quarters. */
const LEVELS = [0, 0.25, 0.5, 0.75, 1];
const PITCH = 2;

export interface CalendarChartProps<T> extends ChartProps<T>, SelectionProps<T> {
  /** Each day: a Date, a timestamp or 'YYYY-MM-DD'. One datum per day. The selection's keys are 'YYYY-MM-DD'. */
  x: Accessor<T, Day>;
  /** Each day's value. */
  y: Accessor<T, Amount>;
  /** The value the scale tops out at. The default is the data's largest. */
  max?: number;
}

function Calendar<T>({data, x, y, title, caption, unit = '', format, locale = 'en-GB', max, material = ditherCalendar, palette = 'tide', selectedPalette, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: CalendarChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look_] = useOnLight(appearance);
  const reduced = useMotionMode() === 'reduced';
  const [plain, plainSignal] = useRamps(onLight, palette, selectedPalette);
  const [ramp, signal] = useMemo(() => [tileRamp(plain, onLight), tileRamp(plainSignal, onLight)], [plain, plainSignal, onLight]);
  const ownDefs = useMissingDefs(material, [ramp, signal], PITCH);
  const dates = data.map((d, i) => dayOf(read(x, d, i)));
  const {active, focused, found: selected, point, toggle, plotProps} = useSelection({data, keys: dates.map(dayKey), grid: {rows: DAYS}, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const [pointer, setPointer] = useState<{x: number; y: number} | null>(null);

  const {cell, gutter, axisWidth, headroom} = LAYOUT;
  const step = cell + gutter;
  const given = data.map((d, i) => amount(y, d, i));
  const values = given.map((v) => v ?? 0);
  const names = datesIn(locale);
  const {withUnit} = writer(format, locale, unit);
  const top = max ?? Math.max(1, ...values);
  // Each day's place: its column counts weeks from the first day's Monday.
  const first = dates[0] ?? new Date();
  const lead = (first.getDay() + 6) % DAYS;
  const slots = dates.map((d) => lead + Math.round((+d - +first) / DAY_MS));
  const weeks = Math.max(1, ...slots.map((s) => Math.floor(s / DAYS) + 1));
  const plot = {x: axisWidth, y: headroom, width: weeks * step - gutter, height: DAYS * step - gutter};
  const at = (s: number) => [plot.x + Math.floor(s / DAYS) * step, plot.y + (s % DAYS) * step] as const;

  // Levels travel on data change: tones sweep through bands, liquid rises.
  const targets = values.map((v) => Math.min(1, Math.max(0, v / top)));
  const levels = useTravel(targets, {config: material.motion.travel});

  const marks = data.map((_, i): Mark => {
    const [mx, my] = at(slots[i]);
    return {id: `${id}-${i}`, kind: 'cell', index: i, series: 'y', x: mx, y: my, width: cell, height: cell, base: my + cell, value: values[i], level: values[i] ? Math.max(0, levels[i] ?? targets[i]) : 0};
  });
  const states = marks.map((_, i): MarkState => ({...REST_STATE, active: active === i, focused: focused && active === i, selected: selected === i}));
  const ctx: Omit<PaintContext, 'dt'> = {id, pitch: PITCH, ramp, signal, defs: (r) => defsPrefix(material, r, PITCH), plot, tick: currentTick(), reduced, pointer};
  const painted = usePaint(material, marks, states, ctx, solidCalendar);

  // Month labels on the first week of each month, if there is room since the last.
  const months: {x: number; label: string}[] = [];
  for (let w = 0, last = -1; w < weeks; w++) {
    const monday = new Date(first.getFullYear(), first.getMonth(), first.getDate() - lead + w * DAYS);
    const mx = plot.x + w * step;
    if (monday.getMonth() !== last && mx - (months[months.length - 1]?.x ?? -Infinity) > LAYOUT.monthGap) months.push({x: mx, label: names.month(monday)});
    last = monday.getMonth();
  }

  const bottom = plot.y + plot.height;
  const legendY = bottom + LAYOUT.legendGap;
  const width = plot.x + plot.width;
  const legendX = width - LAYOUT.legendLabel - (LEVELS.length - 1) * SWATCH.step - SWATCH.size;
  const total = values.reduce((a, v) => a + v, 0);
  const shown = active ?? selected;
  // Every other weekday, from a Monday.
  const weekdays = Array.from({length: DAYS}, (_, r) => (r % 2 ? '' : names.weekday(new Date(2024, 0, 1 + r))));
  const decimals = decimalsOf(given);
  const row = active === null ? null : slots[active] % DAYS;

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="calendar"
      material={material.name}
      state={{
        id,
        look: look_,
        title,
        caption,
        format,
        reading: {value: shown === null ? total : given[shown], decimals, digits: String(Math.floor(shown === null ? total : top)).length + decimals, label: shown === null ? `total ${unit}`.trim() : names.short(dates[shown])},
        keys: 'Use up and down arrow keys to move by day, left and right by week, Enter to select.',
        live: active === null ? '' : `${names.long(dates[active])}: ${withUnit(given[active])}${selected === active ? ', selected' : ''}`,
        height: headroom + DAYS * step + LAYOUT.legendGap + SWATCH.size,
        loading,
        nothing: data.length ? null : empty,
        plotProps,
        plot: ({axes, children}) => (
      <svg
        width={width}
        height={legendY + SWATCH.size + LAYOUT.bottom}
        shapeRendering="crispEdges"
        aria-hidden
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setPointer({x: e.clientX - r.left, y: e.clientY - r.top});
        }}
        onPointerLeave={() => setPointer(null)}
      >
        {ownDefs}
        {axes && months.map((m) => (
          <text key={m.x} x={m.x} y={plot.y - LAYOUT.labelGap} className="dc-tick">
            {m.label}
          </text>
        ))}
        {axes && weekdays.map((name, r) =>
          name ? (
            <text key={r} x={plot.x - LAYOUT.labelGap} y={plot.y + r * step + cell / 2 + LAYOUT.baseline} textAnchor="end" className="dc-tick" fill={row === r ? 'currentColor' : undefined}>
              {name}
            </text>
          ) : null,
        )}
        {painted}
        {marks.map((mark, i) => (
          <rect
            key={mark.id}
            data-dc-mark
            data-active={states[i].active || undefined}
            data-selected={states[i].selected || undefined}
            x={mark.x - gutter / 2}
            y={mark.y - gutter / 2}
            width={step}
            height={step}
            fill="transparent"
            onPointerEnter={() => point(i)}
            onClick={() => toggle(i)}
          />
        ))}
        {children}
        <g data-dc-legend>
          <text x={legendX - LAYOUT.labelGap} y={legendY + LAYOUT.legendBaseline} textAnchor="end" className="dc-tick">
            less
          </text>
          <g transform={`translate(${legendX} ${legendY})`}>{(material.legend ?? solidCalendar.legend!)(LEVELS, {...ctx, dt: 0})}</g>
          <text x={width} y={legendY + LAYOUT.legendBaseline} textAnchor="end" className="dc-tick">
            more
          </text>
        </g>
      </svg>
        ),
      }}
    />
  );
}

/** One tile for each day, with weeks as columns. */
export const CalendarChart = /* @__PURE__ */ forwardRef(function CalendarChart<T>(props: CalendarChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Calendar {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as <T>(props: CalendarChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
