import {useEffect, useId, useMemo, useRef, useState, type KeyboardEvent} from 'react';
import {useMotionValueEvent, useSpring} from 'motion/react';
import {createDitherScale, type DitherScale} from '../../src/dither';
import {prefersReducedMotion, TICK_MS, useTicks} from '../../src/clock';
import {useAfterglow, type Afterglow} from '../../src/afterglow';
import {TickNumber} from '../../src/tick-number';

/* ─────────────────────────────────────────────────────────
 * BAR CHART PROTOTYPE · lit dither material (BEHAVIOUR.md C-1…C-6)
 *
 * Material
 *   front    a window onto one fixed light field: higher cells are lit more
 *   top cap  highlight with fine texture; it is also the value edge
 *   side     shadow, a short oblique extrusion
 *
 * Behaviour (smooth by default, retro at payoffs)
 *   data change   heights travel on a spring
 *   arrival       freshly revealed cells start sparse, fill in over 4 ticks
 *   hover/focus   the bar's field lifts at once; on leave it falls back a
 *                 band per tick, leaving a trail across the bars
 *   readout       the value rolls like a score counter
 *   select        Enter, Space or click turns the bar teal (the signal hue)
 * ───────────────────────────────────────────────────────── */

const CHART = {
  pitch: 2,         // CSS px per cell
  barWidth: 24,     // px
  gap: 12,          // px between bars
  depth: 6,         // px oblique extrusion for cap and side
  plotHeight: 200,  // px
  axisWidth: 28,    // px for y labels
  labelHeight: 22,  // px for day labels
  max: 60,          // lessons at the top gridline
  ticks: [0, 20, 40, 60],
};

/* The light field: tone at the floor and at the top of the plot (C-1). */
const FIELD = {
  floor: 0.34,
  ceiling: 0.95,
  freshFrom: 0.25, // fraction of its tone a freshly revealed cell starts at
  fillTicks: 4,    // ticks for revealed cells to fill in
};

const SPRING = {stiffness: 170, damping: 22, mass: 1};

/* Four tones per hue, matching craftingattention's pixel material: shadow, body, light, highlight. */
const HUES = {
  material: ['var(--px-shadow)', 'var(--px-body)', 'var(--px-light)', 'var(--px-highlight)'],
  signal: ['var(--px-signal-shadow)', 'var(--px-signal-body)', 'var(--px-signal-light)', 'var(--px-signal-highlight)'],
} as const;

export interface Day {
  label: string; // "Thu 12"
  short: string; // "T"
  value: number;
}

const ROWS = CHART.plotHeight / CHART.pitch;
const toneAt = (row: number) => FIELD.floor + (FIELD.ceiling - FIELD.floor) * (row / ROWS);

/** Heights spring; rows revealed during growth remember when, for the fill-in. */
function useBarHeight(target: number) {
  const reduced = prefersReducedMotion();
  const spring = useSpring(target, SPRING);
  const [height, setHeight] = useState(target);
  const revealedAt = useRef<number[]>(Array(ROWS).fill(-Infinity));
  const shownRows = useRef(Math.floor(target / CHART.pitch));

  useEffect(() => {
    if (reduced) spring.jump(target);
    else spring.set(target);
  }, [target, reduced, spring]);

  useMotionValueEvent(spring, 'change', (h) => {
    const rows = Math.max(0, Math.min(ROWS, Math.floor(h / CHART.pitch)));
    const now = performance.now();
    for (let r = shownRows.current; r < rows; r++) revealedAt.current[r] = reduced ? -Infinity : now;
    for (let r = rows; r < shownRows.current; r++) revealedAt.current[r] = -Infinity;
    shownRows.current = rows;
    setHeight(h);
  });

  // Fill-in runs on the shared clock, so it steps in whole ticks.
  const [, redraw] = useState(0);
  const filling = revealedAt.current.some((t) => performance.now() - t < FIELD.fillTicks * TICK_MS);
  useTicks(filling, () => {
    redraw((n) => n + 1);
  });

  const fill = (row: number) => {
    const ticks = Math.floor((performance.now() - revealedAt.current[row]) / TICK_MS);
    const p = Math.min(1, ticks / FIELD.fillTicks);
    return FIELD.freshFrom + (1 - FIELD.freshFrom) * p;
  };
  return {height, fill};
}

interface BarProps {
  day: Day;
  index: number;
  x: number;
  base: number;
  selected: boolean;
  active: boolean;
  afterglow: Afterglow;
  scales: {material: DitherScale; signal: DitherScale};
  fineId: string;
  onPoint(index: number | null): void;
  onSelect(index: number): void;
}

function Bar({day, index, x, base, selected, active, afterglow, scales, fineId, onPoint, onSelect}: BarProps) {
  const {pitch, barWidth: w, depth: d} = CHART;
  const {height, fill} = useBarHeight((day.value / CHART.max) * CHART.plotHeight);
  const scale = selected ? scales.signal : scales.material;
  const hue = selected ? HUES.signal : HUES.material;
  const lift = afterglow.glow(index) * 0.22;
  const top = base - height;

  // Front face: rows of the light field, grouped where the fill is the same.
  const rows = Math.floor(height / pitch);
  const strips: {y: number; h: number; fill: string}[] = [];
  for (let r = 0; r < rows; r++) {
    const f = scale.fill(Math.min(1, toneAt(r) * fill(r) + lift));
    const prev = strips[strips.length - 1];
    const y = base - (r + 1) * pitch;
    if (prev && prev.fill === f) {
      prev.y = y;
      prev.h += pitch;
    } else strips.push({y, h: pitch, fill: f});
  }

  const cap = `M${x} ${top}l${d} ${-d}h${w}l${-d} ${d}Z`;
  const side = `M${x + w} ${top}l${d} ${-d}V${base - d}l${-d} ${d}Z`;

  return (
    <g data-dc-mark data-active={active || undefined} data-selected={selected || undefined}>
      {height > 0.5 && (
        <>
          <path d={side} fill={hue[0]} />
          {strips.map((s) => (
            <rect key={s.y} x={x} y={s.y} width={w} height={s.h} fill={s.fill} />
          ))}
          {/* The partial top row under the cap takes the brightest field tone. */}
          <rect x={x} y={top} width={w} height={Math.max(0, base - rows * pitch - top)} fill={scale.fill(Math.min(1, toneAt(rows) + lift))} />
          <path d={cap} fill={hue[3]} />
          <path d={cap} fill={`url(#${fineId})`} />
        </>
      )}
      {/* Hit area: the whole column, so short bars are easy to reach. */}
      <rect
        x={x - CHART.gap / 2}
        y={base - CHART.plotHeight - d}
        width={w + CHART.gap}
        height={CHART.plotHeight + d + CHART.labelHeight}
        fill="transparent"
        onPointerEnter={() => onPoint(index)}
        onPointerLeave={() => onPoint(null)}
        onClick={() => onSelect(index)}
      />
      <text x={x + w / 2} y={base + 15} textAnchor="middle" className="bar-day">
        {day.short}
      </text>
    </g>
  );
}

export function BarChart({days, title, caption}: {days: Day[]; title: string; caption: string}) {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '');
  const scales = useMemo(
    () => ({material: createDitherScale(`m${raw}`, HUES.material, CHART.pitch), signal: createDitherScale(`s${raw}`, HUES.signal, CHART.pitch)}),
    [raw],
  );
  const fineId = `fine${raw}`;
  const afterglow = useAfterglow();
  const [active, setActive] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  // Read by key repeat between renders, so it lives in a ref as well as state.
  const activeRef = useRef<number | null>(null);

  const point = (i: number | null) => {
    const prev = activeRef.current;
    if (prev === i) return;
    if (prev !== null) afterglow.release(prev);
    if (i !== null) afterglow.hold(i);
    activeRef.current = i;
    setActive(i);
  };
  const select = (i: number) => setSelected((s) => (s === i ? null : i));
  // A selection names a day; a new period has different days.
  useEffect(() => setSelected(null), [days]);

  const onKeyDown = (e: KeyboardEvent) => {
    const last = days.length - 1;
    const step = {ArrowRight: 1, ArrowLeft: -1}[e.key];
    const at = activeRef.current;
    if (step) {
      e.preventDefault();
      point(at === null ? (step > 0 ? 0 : last) : Math.max(0, Math.min(last, at + step)));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      point(e.key === 'Home' ? 0 : last);
    } else if ((e.key === 'Enter' || e.key === ' ') && at !== null) {
      e.preventDefault();
      select(at);
    }
  };

  const {barWidth, gap, depth, plotHeight, axisWidth, labelHeight, max} = CHART;
  const width = axisWidth + days.length * barWidth + (days.length - 1) * gap + depth + 4;
  const top = depth + 8;
  const base = top + plotHeight;
  const total = days.reduce((a, d) => a + d.value, 0);
  const shown = active ?? selected;

  return (
    <figure className="bar-chart">
      <header className="bar-head">
        <div>
          <h2 className="bar-title">{title}</h2>
          <p className="bar-caption">{caption}</p>
        </div>
        <div className="bar-readout">
          <TickNumber className="bar-value" value={shown === null ? total : days[shown].value} digits={shown === null ? 3 : 2} />
          <span className="bar-readout-label">{shown === null ? 'total lessons' : days[shown].label}</span>
        </div>
      </header>

      <div
        className="bar-plot"
        tabIndex={0}
        role="group"
        aria-label={`${title}. Use arrow keys to move between days, Enter to select.`}
        onKeyDown={onKeyDown}
        onBlur={() => point(null)}
        onPointerLeave={() => point(null)}
      >
        <svg width={width} height={base + labelHeight} shapeRendering="crispEdges" aria-hidden>
          {scales.material.defs()}
          {scales.signal.defs()}
          <defs>
            {/* Fine texture on lit caps, after PixelSurface's 4x4 mark. */}
            <pattern id={fineId} width={8} height={8} patternUnits="userSpaceOnUse">
              <path d="M0 0h2v2H0ZM4 4h2v2H4Z" fill="var(--px-shadow)" opacity=".3" />
            </pattern>
          </defs>

          {CHART.ticks.map((t) => {
            const y = base - (t / max) * plotHeight;
            return (
              <g key={t}>
                <rect x={axisWidth} y={Math.round(y)} width={width - axisWidth} height={1} fill={t === 0 ? 'var(--dc-rule)' : 'var(--dc-grid)'} />
                <text x={axisWidth - 8} y={y + 3} textAnchor="end" className="bar-tick">
                  {t}
                </text>
              </g>
            );
          })}

          {days.map((day, i) => (
            <Bar
              key={i}
              day={day}
              index={i}
              x={axisWidth + 4 + i * (barWidth + gap)}
              base={base}
              selected={selected === i}
              active={active === i}
              afterglow={afterglow}
              scales={scales}
              fineId={fineId}
              onPoint={point}
              onSelect={select}
            />
          ))}
        </svg>
      </div>
      <p className="visually-hidden" aria-live="polite">
        {active !== null ? `${days[active].label}: ${days[active].value} lessons${selected === active ? ', selected' : ''}` : ''}
      </p>
    </figure>
  );
}
