import {useId, useMemo, useState} from 'react';
import {useCursor} from '../behaviour/cursor';
import {currentTick} from '../clock';
import {Frame} from '../chrome/Frame';
import {useTravel} from '../engine/travel';
import {MotionModeContext, useMotionMode, type MotionMode} from '../engine/motion-mode';
import {ditherCalendar} from '../material/dither';
import {useMissingDefs, defsPrefix} from '../material/defs';
import {usePaint} from '../material/paint';
import {ramp as rampOf, SIGNAL} from '../material/ramp';
import {solidCalendar} from '../material/solid';
import {REST_STATE, SWATCH, type Mark, type MarkState, type Material, type PaintContext} from '../material/types';
import type {PaletteName} from '../palettes';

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
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

const short = /* @__PURE__ */ new Intl.DateTimeFormat('en-GB', {weekday: 'short', day: 'numeric', month: 'short'});
const long = /* @__PURE__ */ new Intl.DateTimeFormat('en-GB', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
const month = /* @__PURE__ */ new Intl.DateTimeFormat('en-GB', {month: 'short'});

/** A local calendar day: 'YYYY-MM-DD' is read as that day, not as UTC midnight. */
function dayOf(v: unknown): Date {
  const iso = typeof v === 'string' && /^(\d{4})-(\d\d)-(\d\d)$/.exec(v);
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3]);
  const d = new Date(v as string | number | Date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export interface CalendarChartProps<T> {
  data: readonly T[];
  /** Date key: a Date, a timestamp, or 'YYYY-MM-DD'. One datum per day. */
  x: keyof T;
  /** Value key. */
  y: keyof T;
  title: string;
  caption?: string;
  unit?: string;
  /** The value the scale saturates at; defaults to the data's largest. */
  max?: number;
  material?: Material<any, any>;
  palette?: PaletteName;
  pitch?: number;
  selected?: number | null;
  defaultSelected?: number | null;
  onSelectedChange?: (index: number | null) => void;
  motion?: MotionMode;
}

export function CalendarChart<T>(props: CalendarChartProps<T>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Calendar {...props} />
    </MotionModeContext.Provider>
  );
}

function Calendar<T>({data, x, y, title, caption, unit = '', max, material = ditherCalendar, palette = 'tide', pitch = 2, selected: selectedProp, defaultSelected = null, onSelectedChange}: CalendarChartProps<T>) {
  const id = 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useMotionMode() === 'reduced';
  const ramp = useMemo(() => rampOf(palette), [palette]);
  const signal = useMemo(() => rampOf(SIGNAL[palette]), [palette]);
  const ownDefs = useMissingDefs(material, [ramp, signal], pitch);
  const {active, focused, selected, point, toggle, plotProps} = useCursor({data, selected: selectedProp, defaultSelected, onSelectedChange, grid: {rows: DAYS}});
  const [pointer, setPointer] = useState<{x: number; y: number} | null>(null);

  const {cell, gutter, axisWidth, headroom} = LAYOUT;
  const step = cell + gutter;
  const dates = data.map((d) => dayOf(d[x]));
  const values = data.map((d) => Number(d[y]));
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
    return {id: `${id}-${i}`, kind: 'cell', index: i, series: String(y), x: mx, y: my, width: cell, height: cell, base: my + cell, value: values[i], level: values[i] ? Math.max(0, levels[i] ?? targets[i]) : 0};
  });
  const states = marks.map((_, i): MarkState => ({...REST_STATE, active: active === i, focused: focused && active === i, selected: selected === i}));
  const ctx: Omit<PaintContext, 'dt'> = {id, pitch, ramp, signal, defs: (r) => defsPrefix(material, r, pitch), plot, tick: currentTick(), reduced, pointer};
  const painted = usePaint(material, marks, states, ctx, solidCalendar);

  // Month labels on the first week of each month, if there is room since the last.
  const months: {x: number; label: string}[] = [];
  for (let w = 0, last = -1; w < weeks; w++) {
    const monday = new Date(first.getFullYear(), first.getMonth(), first.getDate() - lead + w * DAYS);
    const mx = plot.x + w * step;
    if (monday.getMonth() !== last && mx - (months[months.length - 1]?.x ?? -Infinity) > LAYOUT.monthGap) months.push({x: mx, label: month.format(monday)});
    last = monday.getMonth();
  }

  const bottom = plot.y + plot.height;
  const legendY = bottom + LAYOUT.legendGap;
  const width = plot.x + plot.width;
  const legendX = width - LAYOUT.legendLabel - (LEVELS.length - 1) * SWATCH.step - SWATCH.size;
  const total = values.reduce((a, v) => a + v, 0);
  const shown = active ?? selected;
  const row = active === null ? null : slots[active] % DAYS;

  return (
    <Frame
      title={title}
      caption={caption}
      material={material.name}
      kind="calendar"
      readout={{value: shown === null ? total : values[shown], digits: shown === null ? String(total).length : String(top).length, label: shown === null ? `total ${unit}`.trim() : short.format(dates[shown])}}
      plotProps={plotProps}
      keys="Use up and down arrow keys to move by day, left and right by week, Enter to select."
      live={active !== null ? `${long.format(dates[active])}: ${`${values[active]} ${unit}`.trim()}${selected === active ? ', selected' : ''}` : ''}
    >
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
        {months.map((m) => (
          <text key={m.x} x={m.x} y={plot.y - LAYOUT.labelGap} className="bar-tick">
            {m.label}
          </text>
        ))}
        {WEEKDAYS.map((name, r) =>
          name ? (
            <text key={r} x={plot.x - LAYOUT.labelGap} y={plot.y + r * step + cell / 2 + LAYOUT.baseline} textAnchor="end" className="bar-tick" fill={row === r ? 'currentColor' : undefined}>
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
        <g data-dc-legend>
          <text x={legendX - LAYOUT.labelGap} y={legendY + LAYOUT.legendBaseline} textAnchor="end" className="bar-tick">
            less
          </text>
          <g transform={`translate(${legendX} ${legendY})`}>{(material.legend ?? solidCalendar.legend!)(LEVELS, {...ctx, dt: 0})}</g>
          <text x={width} y={legendY + LAYOUT.legendBaseline} textAnchor="end" className="bar-tick">
            more
          </text>
        </g>
      </svg>
    </Frame>
  );
}
