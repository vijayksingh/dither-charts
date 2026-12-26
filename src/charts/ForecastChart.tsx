import {useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode} from 'react';
import {useCursor} from '../behaviour/cursor';
import {Frame, YGrid} from '../chrome/Frame';
import {currentTick, onFrame} from '../clock';
import {addDays, dayMonth, dayMonthLong, dayOf, monthName} from '../dates';
import {DUST, paintDust, rgbOf} from '../dust';
import {MotionModeContext, useMotionMode, type MotionMode} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {chanceAt, firstDayBy, forecastFrom, lerpAt, MIN_HISTORY, Z80, type Forecast} from '../forecast';
import {ditherLine} from '../material/dither';
import {defsPrefix, useMissingDefs} from '../material/defs';
import {usePaint} from '../material/paint';
import {ramp as rampOf, SIGNAL} from '../material/ramp';
import {solidLine} from '../material/solid';
import {REST_STATE, type Mark, type Material, type PaintContext} from '../material/types';
import type {PaletteName} from '../palettes';
import {linearScale} from '../scales';

/* ─────────────────────────────────────────────────────────
 * FORECAST CHART (demo/prototypes/forecast.html, owner's pick)
 *
 *   known     every day up to the chosen one, painted by the material
 *   unknown   dust (dust.ts): dense where a value is likely, thin where it
 *             isn't. No band edge is drawn, because a guess has no edge
 *   limit     dust past it takes the signal palette
 *
 * Two sliders. The day: drag it back and the forecast is recomputed from the
 * days before it, while a thin line shows what then happened. The limit: drag
 * it to see the date move. Both follow the pointer with no overshoot; the dust
 * billows behind them and settles. Reduced motion jumps, with no billow.
 *
 * Hover or arrow keys read any day; Enter or a click forecasts from it.
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {
  axisWidth: 40,
  headroom: 8,
  foot: 56,       // px under the plot: month labels, then the day's tab
  sample: 4,      // px between the known area's points
  labelGap: 44,   // px a date label needs before the next one
  hudWidth: 180,  // px the reading needs before it flips to the left
  minWidth: 240,
};
/** Seconds for a dragged value to close two thirds of its distance. */
const FOLLOW = 0.045;
const MAX_LIMIT = 0.975; // of the scale's top, so the limit's tag stays on the plot

export interface ForecastChartProps<T> {
  /** One datum per day, in order, with no gaps. At least two weeks of days. */
  data: readonly T[];
  /** Date key: a Date, a timestamp, or 'YYYY-MM-DD'. */
  x: keyof T;
  /** Value key. */
  y: keyof T;
  title: string;
  unit?: string;
  /** Days to forecast past the last datum. */
  horizon?: number;
  /** A value the forecast may reach. Leave it out for a forecast without one. With `limit` and no `onLimitChange` the line is fixed. */
  limit?: number;
  defaultLimit?: number;
  onLimitChange?: (limit: number) => void;
  /** What the limit is, on its tag: "500 GB limit". */
  limitLabel?: string;
  /** The index of the day to forecast from; defaults to the last. */
  from?: number;
  defaultFrom?: number;
  onFromChange?: (index: number) => void;
  /** The plot's height in px. */
  height?: number;
  material?: Material<any, any>;
  palette?: PaletteName;
  pitch?: number;
  motion?: MotionMode;
}

export function ForecastChart<T>(props: ForecastChartProps<T>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      {props.data.length < 2 ? <TooFewDays {...props} /> : <ForecastPlot {...props} />}
    </MotionModeContext.Provider>
  );
}

/** One day has no change to learn from, so there is nothing to forecast or draw. */
function TooFewDays<T>({data, y, title, unit = '', height = 280, material = ditherLine}: ForecastChartProps<T>) {
  const value = data.length ? Number(data[0][y]) : 0;
  return (
    <Frame title={title} material={material.name} kind="forecast" readout={{value, digits: String(Math.round(value)).length, label: unit}} plotProps={{}} keys="" live="">
      <p className="forecast-empty" style={{height}}>
        A forecast needs at least two days.
      </p>
    </Frame>
  );
}

/** The canvas must land in the same frame as the SVG beside it; the server has no canvas. */
const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Is this text colour dark, so the page behind it is light? Any CSS colour, read back as pixels. */
const inkIsDark = /* @__PURE__ */ (() => {
  const known = new Map<string, boolean>();
  return (color: string) => {
    let dark = known.get(color);
    if (dark === undefined) {
      const c = document.createElement('canvas').getContext('2d');
      if (!c) return false;
      c.fillStyle = color;
      c.fillRect(0, 0, 1, 1);
      const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
      known.set(color, (dark = 0.299 * r + 0.587 * g + 0.114 * b < 128));
    }
    return dark;
  };
})();

function ForecastPlot<T>({data, x, y, title, unit = '', horizon = 75, limit: limitProp, defaultLimit, onLimitChange, limitLabel = 'limit', from: fromProp, defaultFrom, onFromChange, height = 280, material = ditherLine, palette = 'tide', pitch = 2}: ForecastChartProps<T>) {
  const id = 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useMotionMode() === 'reduced';
  const ramp = useMemo(() => rampOf(palette), [palette]);
  const signal = useMemo(() => rampOf(SIGNAL[palette]), [palette]);
  const ownDefs = useMissingDefs(material, [ramp, signal], pitch);

  /* ── Data and its scale ───────────────────────────────── */
  const last = Math.max(0, data.length - 1);
  const first = Math.min(MIN_HISTORY, last);
  const end = last + Math.max(1, Math.round(horizon));
  const values = useMemo(() => data.map((d) => Number(d[y])), [data, y]);
  const start = useMemo(() => dayOf(data[0]?.[x] ?? new Date()), [data, x]);
  const forecast = useMemo(() => {
    const made = new Map<number, Forecast>();
    const weekend = (i: number) => (start.getDay() + i) % 7 % 6 === 0;
    return (day: number) => {
      let f = made.get(day);
      if (!f) made.set(day, (f = forecastFrom(values, day, end, weekend)));
      return f;
    };
  }, [values, start, end]);

  const grain = material.grain ?? pitch;
  const {axisWidth, headroom, foot} = LAYOUT;
  const plotHeight = Math.max(8, Math.round(height / 8)) * 8;
  const base = headroom + plotHeight;
  // The scale holds still while either slider moves: it is set by the data and the limit the chart opened with.
  const [openLimit, setOpenLimit] = useState(limitProp ?? defaultLimit);
  const scale = useMemo(() => {
    const f = forecast(last);
    return linearScale([0, Math.max(...values, f.mean[end] + Z80 * f.sd[end], (openLimit ?? 0) * 1.3)], [base, headroom], {count: 4});
  }, [forecast, values, last, end, openLimit, base, headroom]);
  const top = scale.domain[1];
  // An app may raise a controlled limit past the scale: make room for it.
  if (limitProp !== undefined && limitProp > top * MAX_LIMIT * 1.001) setOpenLimit(limitProp);
  const limitStep = (scale.ticks[1] - scale.ticks[0]) / 20;
  const decimals = Math.max(0, -Math.floor(Math.log10(limitStep) + 1e-9));

  /* ── The two controls ─────────────────────────────────── */
  const [ownFrom, setOwnFrom] = useState<number | null>(defaultFrom ?? null);
  const day = clamp(Math.round(fromProp ?? ownFrom ?? last), first, last);
  const dayMoves = (fromProp === undefined || !!onFromChange) && first < last;
  const setDay = (next: number) => {
    if (!dayMoves) return;
    const d = clamp(Math.round(next), first, last);
    if (d === day) return;
    if (fromProp === undefined) setOwnFrom(d === last ? null : d);
    onFromChange?.(d);
  };
  const [ownLimit, setOwnLimit] = useState(defaultLimit);
  const limit = limitProp ?? ownLimit;
  const limitMoves = limitProp === undefined || !!onLimitChange;
  const setLimit = (next: number) => {
    const l = clamp(Number((Math.round(next / limitStep) * limitStep).toPrecision(12)), limitStep, top * MAX_LIMIT);
    if (l === limit) return;
    if (limitProp === undefined) setOwnLimit(l);
    onLimitChange?.(l);
  };

  const all = useMemo(() => Array.from({length: end + 1}, (_, i) => i), [end]);
  const {active, focused, point, plotProps} = useCursor({data: all, selected: null, onSelectedChange: (i) => i !== null && setDay(i)});
  const [dragging, setDragging] = useState<'day' | 'limit' | null>(null);

  /* ── Size ─────────────────────────────────────────────── */
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [measured, setMeasured] = useState(640);
  useBeforePaint(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setMeasured(el.clientWidth);
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const plotWidth = Math.floor((Math.max(LAYOUT.minWidth, measured) - axisWidth) / 8) * 8;
  const width = axisWidth + plotWidth;
  const cols = Math.ceil(plotWidth / grain);
  const rows = Math.ceil(plotHeight / grain);
  const px = (i: number) => axisWidth + (i / end) * plotWidth;
  const indexAt = (x_: number) => ((x_ - axisWidth) / plotWidth) * end;

  /* ── Motion: what is on screen, easing toward the controls ─ */
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const shown = useRef({day, limit: limit ?? 0, reveal: 0, stir: 1, clock: 0, lag: new Float32Array(0)}).current;
  if (shown.lag.length !== cols) shown.lag = new Float32Array(cols).fill(shown.day);
  if (reduced) {
    Object.assign(shown, {day, limit: limit ?? 0, reveal: 1, stir: 0});
    shown.lag.fill(day);
  }
  useEffect(() => {
    if (reduced) return;
    const stop = onFrame((dt) => {
      const near = 1 - Math.exp(-dt / FOLLOW);
      const wasDay = shown.day;
      const wasLimit = shown.limit;
      shown.day += (day - shown.day) * near;
      if (Math.abs(day - shown.day) < 0.01) shown.day = day;
      const goal = limit ?? 0;
      shown.limit += (goal - shown.limit) * near;
      if (Math.abs(goal - shown.limit) < top * 1e-4) shown.limit = goal;
      shown.reveal = Math.min(1, shown.reveal + dt / DUST.arrive);
      shown.clock += dt;
      // Stirred by how far a control moved as a share of the plot, so it feels the same at any scale.
      const moved = (Math.abs(shown.day - wasDay) / end) * 13.5 + (Math.abs(shown.limit - wasLimit) / top) * 3.2;
      shown.stir = Math.min(1, (shown.stir + moved) * Math.exp(-dt / DUST.settle));
      if (shown.stir < 0.004) shown.stir = 0;
      let trailing = false;
      for (let c = 0; c < shown.lag.length; c++) {
        const far = Math.max(0, ((c + 0.5) / shown.lag.length) * end - shown.day) / end;
        shown.lag[c] += (shown.day - shown.lag[c]) * (1 - Math.exp(-dt / (0.03 + far * DUST.trail)));
        if (Math.abs(shown.day - shown.lag[c]) < 0.02) shown.lag[c] = shown.day;
        else trailing = true;
      }
      redraw();
      if (!shown.stir && !trailing && shown.reveal === 1 && shown.day === day && shown.limit === goal) stop();
    });
    return stop;
  }, [day, limit, end, top, cols, reduced, shown]);

  // The canvas holds painted colours, not CSS ones, so a theme switch has to repaint it.
  useEffect(() => {
    if (typeof MutationObserver === 'undefined' || typeof matchMedia !== 'function') return;
    const watch = new MutationObserver(redraw);
    for (const el of [document.documentElement, document.body]) watch.observe(el, {attributes: true, attributeFilter: ['class', 'style', 'data-theme']});
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', redraw);
    return () => {
      watch.disconnect();
      scheme.removeEventListener('change', redraw);
    };
  }, []);

  /* ── Known: the material's own area, ending at the day ─── */
  const targets = values.map((v) => scale(v));
  const ys = useTravel(targets, {config: material.motion.travel, enter: base, rising: (a, b) => b < a});
  const known = (i: number) => Math.min(base, lerpAt(ys.length === targets.length ? ys : targets, i));
  const at = Math.min(shown.day, last);
  const tip = px(at);
  // A material with a grid of its own is sampled at its cells' centres; the others end exactly on the day.
  const coarse = grain > pitch;
  const count = Math.max(1, Math.round((tip - axisWidth) / (coarse ? grain : LAYOUT.sample)));
  const pts = Array.from({length: coarse ? count : count + 1}, (_, k) => {
    const sx = coarse ? axisWidth + (k + 0.5) * grain : axisWidth + ((tip - axisWidth) * k) / count;
    return [sx, known(clamp(indexAt(sx), 0, at))] as const;
  });
  const edge = coarse ? axisWidth + count * grain : tip;
  const line = pts.map(([sx, sy], i) => `${i ? 'L' : 'M'}${sx} ${sy}`).join('');
  const area = `${line}L${pts[pts.length - 1][0]} ${base}L${pts[0][0]} ${base}Z`;
  const crest = Math.min(...pts.map((p) => p[1]));
  const bounds = {x: axisWidth, y: crest, width: edge - axisWidth, height: base - crest, base, index: 0, series: String(y), value: 0, points: pts};
  const marks: Mark[] = [
    {...bounds, id: `${id}-area`, kind: 'area', path: area},
    {...bounds, id: `${id}-stroke`, kind: 'stroke', path: line},
  ];
  // The cursor counts days; the material counts the area's points.
  const near = active === null || active > day ? null : clamp(Math.round(((px(active) - pts[0][0]) / Math.max(1, edge - axisWidth)) * count), 0, pts.length - 1);
  const ctx: Omit<PaintContext, 'dt'> = {
    id,
    pitch,
    ramp,
    signal,
    defs: (r) => defsPrefix(material, r, pitch),
    plot: {x: axisWidth, y: headroom, width: plotWidth, height: plotHeight},
    tick: currentTick(),
    reduced,
    pointer: near === null || focused ? null : {x: pts[near][0], y: pts[near][1]},
    cursor: {active: near, selected: null, focused},
  };
  const painted = usePaint(material, marks, marks.map(() => REST_STATE), ctx, solidLine);

  /* ── Unknown: dust ────────────────────────────────────── */
  useBeforePaint(() => {
    const el = canvas.current;
    const g = el?.getContext('2d');
    if (!el || !g || !cols || !rows) return;
    const image = g.createImageData(cols, rows);
    // Dense dust stands out from the page: brighter on a dark one, deeper on a light one.
    const light = inkIsDark(getComputedStyle(el).color);
    const tones = (r: typeof ramp) => [rgbOf(r.body), rgbOf(light ? r.shadow : r.light)] as const;
    paintDust({
      image,
      dayAt: (c) => indexAt(axisWidth + (c + 0.5) * grain),
      rowAt: (v) => (scale(v) - headroom) / grain,
      from: Math.round((edge - axisWidth) / grain),
      day: at,
      end,
      offset: (known(at) - lerpAt(targets, at)) / grain,
      forecast,
      first,
      last,
      limitRow: limit === undefined ? -1 : (scale(shown.limit) - headroom) / grain,
      tones: tones(ramp),
      past: tones(signal),
      reveal: shown.reveal,
      stir: shown.stir,
      clock: shown.clock,
      lag: shown.lag,
    });
    g.putImageData(image, 0, 0);
  });

  /* ── Words ────────────────────────────────────────────── */
  const named = (text: string) => `${text}${unit && ` ${unit}`}`;
  // A known value or a limit is exact; a guess is rounded to what it can claim.
  const say = (v: number) => named(v.toLocaleString('en-GB', {maximumFractionDigits: decimals}));
  const guess = (v: number) => Number(Math.max(0, v).toPrecision(3)).toLocaleString('en-GB');
  const span = (lo: number, hi: number) => named(`${guess(lo)}–${guess(hi)}`);
  const date = (i: number) => addDays(start, i);
  const f = forecast(day);
  const rangeOf = (i: number) => [f.mean[i] - Z80 * f.sd[i], f.mean[i] + Z80 * f.sd[i]] as const;
  let answer: string;
  let detail: string;
  if (limit === undefined) {
    answer = `Around ${named(guess(f.mean[end]))} by ${dayMonthLong.format(date(end))}`;
    detail = `Most likely ${span(...rangeOf(end))}`;
  } else if (values[day] >= limit) {
    answer = `Already at ${say(limit)}`;
    detail = `${say(values[day])} on ${dayMonth.format(date(day))}`;
  } else {
    const [early, mid, late] = [0.1, 0.5, 0.9].map((p) => firstDayBy(f, day, limit, p));
    answer = mid ? `Reaches ${say(limit)} around ${dayMonthLong.format(date(mid))}` : `Probably under ${say(limit)} until ${dayMonthLong.format(date(end))}`;
    detail = !early
      ? 'Less than a 1 in 10 chance'
      : !mid
        ? `A 1 in 10 chance by ${dayMonth.format(date(early))}`
        : late
        ? `Most likely between ${dayMonth.format(date(early))} and ${dayMonth.format(date(late))}`
        : `Could be as early as ${dayMonth.format(date(early))}, or after ${dayMonth.format(date(end))}`;
  }
  const chance = (i: number) => {
    const p = Math.round(chanceAt(f, i, limit!) * 100);
    return `${p < 1 ? 'under 1' : p > 99 ? 'over 99' : p}% chance it’s past`;
  };
  const reading = (i: number): string[] => {
    if (i <= day) return [dayMonth.format(date(i)), say(values[i])];
    const range = [dayMonth.format(date(i)), span(...rangeOf(i))];
    if (i <= last) return [...range, `it was ${say(values[i])}`];
    return limit === undefined ? range : [...range, chance(i)];
  };

  /* ── Input ────────────────────────────────────────────── */
  const local = (e: PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top] as const;
  };
  const read = (e: PointerEvent) => {
    if (dragging) return;
    const [lx, ly] = local(e);
    const i = Math.round(indexAt(lx));
    const next = i >= 0 && i <= end && ly >= 0 && ly <= base ? i : null;
    if (next !== active) point(next);
  };
  // A mouse has already pointed at the day it clicks. A tap points here, so it reads; the tab moves the forecast.
  const press = (e: MouseEvent<SVGSVGElement>) => {
    const i = Math.round(indexAt(e.clientX - box.current!.getBoundingClientRect().left));
    if (i < 0 || i > end) return;
    if ((e.nativeEvent as globalThis.PointerEvent).pointerType === 'touch') point(i);
    else setDay(i);
  };
  const slider = (which: 'day' | 'limit', move: (x_: number, y_: number) => void, keys: Record<string, (n: number) => void>) => ({
    role: 'slider' as const,
    tabIndex: 0,
    'data-dragging': dragging === which || undefined,
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      point(null);
      setDragging(which);
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) move(...local(e));
    },
    onLostPointerCapture: () => setDragging(null),
    onKeyDown: (e: KeyboardEvent) => {
      // The plot has arrow keys of its own.
      e.stopPropagation();
      const step = keys[e.key];
      if (!step) return;
      e.preventDefault();
      step(e.shiftKey ? 7 : 1);
    },
  });

  /* ── Axis and reading ─────────────────────────────────── */
  const dates: {x: number; label: string}[] = [];
  const byMonth = end > 62;
  for (let i = 0; i <= end; i++) {
    const d = date(i);
    if (byMonth ? d.getDate() !== 1 : d.getDay() !== 1) continue;
    const dx = px(i);
    if (dx > width - 24 || dx - (dates[dates.length - 1]?.x ?? -Infinity) < LAYOUT.labelGap) continue;
    dates.push({x: dx, label: (byMonth ? monthName : dayMonth).format(d)});
  }

  let hud: ReactNode = null;
  if (active !== null && !dragging) {
    const hx = Math.round(px(active));
    const [lo, hi] = rangeOf(active);
    const yHi = Math.max(headroom, scale(hi));
    const yLo = Math.min(base, scale(lo));
    const isKnown = active <= last;
    const vy = isKnown ? scale(values[active]) : 0;
    const lines = reading(active);
    const flip = hx > width - LAYOUT.hudWidth;
    const wide = Math.max(...lines.map((l) => l.length)) * 6.7 + 16;
    const bx = clamp(flip ? hx - 4 - wide : hx + 4, 0, Math.max(0, width - wide));
    const ty = clamp((active <= day ? vy : yHi) - 14, headroom + 14, base - lines.length * 14);
    hud = (
      <g pointerEvents="none" data-dc-marker>
        {active > day && <path d={`M${hx} ${yHi}V${yLo}M${hx - 4} ${yHi}h8M${hx - 4} ${yLo}h8`} stroke="currentColor" fill="none" />}
        {isKnown && (
          <>
            <rect x={hx - 5} y={Math.round(vy) - 5} width={10} height={10} fill="var(--page-ground, Canvas)" />
            <rect x={hx - 3} y={Math.round(vy) - 3} width={6} height={6} fill="currentColor" />
          </>
        )}
        {/* Words get a plain ground: dust and text never share a pixel. */}
        <rect x={bx} y={ty - 15} width={wide} height={lines.length * 14 + 10} rx={3} fill="var(--page-ground, Canvas)" />
        {lines.map((l, k) => (
          <text key={k} x={flip ? bx + wide - 8 : bx + 8} y={ty + k * 14} textAnchor={flip ? 'end' : 'start'} className={k === 1 ? 'forecast-value' : 'forecast-note'}>
            {l}
          </text>
        ))}
      </g>
    );
  }
  const shownDay = active !== null && active <= day ? active : day;

  return (
    <Frame
      title={title}
      caption={
        <>
          <strong className="forecast-answer">{answer}</strong>
          <span className="forecast-range">{detail}</span>
        </>
      }
      material={material.name}
      kind="forecast"
      readout={{value: values[shownDay], digits: String(Math.floor(top)).length + decimals, decimals, label: `${unit} on ${dayMonth.format(date(shownDay))}`.trim()}}
      plotProps={plotProps}
      keys={dayMoves ? 'Use arrow keys to read any day, Enter to forecast from it.' : 'Use arrow keys to read any day.'}
      live={active !== null ? reading(active).join(', ') : `${answer}. ${detail}.`}
    >
      <div ref={box} className="forecast-plot" style={{height: base + foot}} onPointerMove={read}>
        <canvas ref={canvas} width={cols} height={rows} aria-hidden style={{left: axisWidth, top: headroom, width: cols * grain, height: rows * grain}} />
        <svg width={width} height={base + foot} shapeRendering="crispEdges" aria-hidden onClick={press}>
          {ownDefs}
          <YGrid scale={scale} x={axisWidth} width={plotWidth} />
          {dates.map((d) => (
            <g key={d.x}>
              <rect x={Math.round(d.x)} y={base} width={1} height={4} fill="var(--dc-rule)" />
              <text x={d.x} y={base + 16} className="bar-tick">
                {d.label}
              </text>
            </g>
          ))}
          <g shapeRendering="auto">{painted}</g>
          {day < last && (
            <g fill="none" strokeLinejoin="round" shapeRendering="auto" data-dc-happened>
              {[
                ['var(--page-ground, Canvas)', 5],
                ['currentColor', 1.5],
              ].map(([stroke, w]) => (
                <path key={w} stroke={String(stroke)} strokeWidth={w} d={targets.slice(day).map((ty, k) => `${k ? 'L' : 'M'}${px(day + k)} ${ty}`).join('')} />
              ))}
            </g>
          )}
          {hud}
        </svg>
        {limit !== undefined && (
          <div
            className="forecast-limit"
            style={{left: axisWidth, width: plotWidth, top: scale(shown.limit), color: `color-mix(in oklab, ${signal.light} 60%, var(--page-ink, CanvasText))`}}
            {...(limitMoves && {
              ...slider('limit', (_, ly) => setLimit(((base - ly) / plotHeight) * top), {
                ArrowUp: (n) => setLimit(limit + n * limitStep),
                ArrowRight: (n) => setLimit(limit + n * limitStep),
                ArrowDown: (n) => setLimit(limit - n * limitStep),
                ArrowLeft: (n) => setLimit(limit - n * limitStep),
                Home: () => setLimit(0),
                End: () => setLimit(top),
              }),
              'aria-label': `${title}: ${limitLabel}`,
              'aria-orientation': 'vertical' as const,
              'aria-valuemin': limitStep,
              'aria-valuemax': top * MAX_LIMIT,
              'aria-valuenow': limit,
              'aria-valuetext': say(limit),
            })}
          >
            <span className="forecast-tag" style={{background: signal.light, color: signal.deep}}>
              {say(limit)} {limitLabel}
            </span>
          </div>
        )}
        <div
          className="forecast-day"
          style={{left: tip}}
          {...(dayMoves && {
            ...slider('day', (lx) => setDay(indexAt(lx)), {
              ArrowLeft: (n) => setDay(day - n),
              ArrowDown: (n) => setDay(day - n),
              ArrowRight: (n) => setDay(day + n),
              ArrowUp: (n) => setDay(day + n),
              Home: () => setDay(first),
              End: () => setDay(last),
            }),
            'aria-label': `${title}: forecast from`,
            'aria-valuemin': first,
            'aria-valuemax': last,
            'aria-valuenow': day,
            'aria-valuetext': dayMonthLong.format(date(day)),
          })}
        >
          <span className="forecast-tag">{dayMonth.format(date(day))}</span>
        </div>
      </div>
    </Frame>
  );
}
