import {forwardRef, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactElement, type ReactNode, type Ref, type RefAttributes} from 'react';
import {read, type Accessor, type Day} from '../accessor';
import {useCursor} from '../behaviour/cursor';
import {ChartRoot, PlotScaleProvider, useChartId, useRamps, YGrid, type ChartProps} from '../chart';
import {useOnLight} from '../appearance';
import {currentTick, onFrame} from '../clock';
import {addDays, datesIn, dayKey, dayOf} from '../dates';
import {DUST, paintDust, rgbOf} from '../dust';
import {MotionModeContext, useMotionMode} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {chanceAt, firstDayBy, forecastFrom, lerpAt, MIN_HISTORY, Z80, type Forecast} from '../forecast';
import {ditherLine} from '../material/dither';
import {defsPrefix, useMissingDefs} from '../material/defs';
import {usePaint} from '../material/paint';
import {solidLine} from '../material/solid';
import {REST_STATE, type Mark, type PaintContext} from '../material/types';
import {linearScale} from '../scales';
import {useWidth} from '../use-width';
import {Area, lookOf, lowSunrise, uprightBlock, usePicture, type ChartVariant, type Picture} from './looks';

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

const PITCH = 2;

export interface ForecastChartProps<T> extends ChartProps<T> {
  /** One datum per day, in order, with no gaps. At least two weeks of days. */
  data: readonly T[];
  /** Each day: a Date, a timestamp or 'YYYY-MM-DD'. */
  x: Accessor<T, Day>;
  /** Each day's value. */
  y: Accessor<T, number>;
  /** Days to forecast past the last datum. */
  horizon?: number;
  /** A value the forecast may reach. Pass it with `onLimitChange` to control it, or alone to fix it. Leave both limits out for a forecast without one. */
  limit?: number;
  defaultLimit?: number;
  onLimitChange?: (limit: number) => void;
  /** What the limit is, on its tag: "500 GB limit". */
  limitLabel?: string;
  /** The day to forecast from, as 'YYYY-MM-DD'. The default is the last. */
  from?: string;
  defaultFrom?: string;
  onFromChange?: (day: string, datum: T) => void;
  /** How the known days are drawn. `shaded` is the plain material. */
  variant?: ChartVariant;
  /** The picture behind a `window`: brightness 0..1 at (u, v), both 0..1 from the top left. Define it outside your component. */
  picture?: Picture;
  /** The plot's height in px. */
  height?: number;
}

/** The canvas must land in the same frame as the SVG beside it; the server has no canvas. */
const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function ForecastPlot<T>({data, x, y, title, caption, unit = '', format, locale = 'en-GB', variant: asked = 'halftone', picture = lowSunrise, horizon = 75, limit: limitProp, defaultLimit, onLimitChange, limitLabel = 'limit', from: fromKey, defaultFrom, onFromChange, height = 280, material = ditherLine, palette = 'tide', selectedPalette, motion: _motion, appearance, loading = false, empty = 'A forecast needs at least two days.', figureRef, ...dom}: ForecastChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look_] = useOnLight(appearance);
  const reduced = useMotionMode() === 'reduced';
  const [ramp, signal] = useRamps(onLight, palette, selectedPalette);
  const ownDefs = useMissingDefs(material, [ramp, signal], PITCH);
  const enough = data.length >= 2;
  const {month: monthName, dayMonth, dayMonthLong} = datesIn(locale);

  /* ── Data and its scale ───────────────────────────────── */
  const last = Math.max(0, data.length - 1);
  const first = Math.min(MIN_HISTORY, last);
  const end = last + Math.max(1, Math.round(horizon));
  const values = useMemo(() => (data.length ? data.map((d, i) => Number(read(y, d, i))) : [0]), [data, y]);
  const start = useMemo(() => dayOf(data.length ? read(x, data[0], 0) : new Date()), [data, x]);
  const forecast = useMemo(() => {
    const made = new Map<number, Forecast>();
    const weekend = (i: number) => (start.getDay() + i) % 7 % 6 === 0;
    return (day: number) => {
      let f = made.get(day);
      if (!f) made.set(day, (f = forecastFrom(values, day, end, weekend)));
      return f;
    };
  }, [values, start, end]);

  const grain = material.grain ?? PITCH;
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
  const indexOf = (key: string | undefined) => (key === undefined ? undefined : Math.round((+dayOf(key) - +start) / 864e5));
  const fromProp = indexOf(fromKey);
  const [ownFrom, setOwnFrom] = useState<number | null>(() => indexOf(defaultFrom) ?? null);
  const day = clamp(Math.round(fromProp ?? ownFrom ?? last), first, last);
  const dayMoves = (fromProp === undefined || !!onFromChange) && first < last;
  const setDay = (next: number) => {
    if (!dayMoves) return;
    const d = clamp(Math.round(next), first, last);
    if (d === day) return;
    if (fromProp === undefined) setOwnFrom(d === last ? null : d);
    onFromChange?.(dayKey(addDays(start, d)), data[d]);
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
  const box = useRef<HTMLDivElement | null>(null);
  const [boxRef, measured] = useWidth<HTMLDivElement>(640);
  const canvas = useRef<HTMLCanvasElement>(null);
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

  /* ── Known: the material's own area, ending at the day ─── */
  const targets = values.map((v) => scale(v));
  const ys = useTravel(targets, {config: material.motion.travel, enter: base, rising: (a, b) => b < a});
  const known = (i: number) => Math.min(base, lerpAt(ys.length === targets.length ? ys : targets, i));
  const at = Math.min(shown.day, last);
  const tip = px(at);
  // A material with a grid of its own is sampled at its cells' centres; the others end exactly on the day.
  const coarse = grain > PITCH;
  const count = Math.max(1, Math.round((tip - axisWidth) / (coarse ? grain : LAYOUT.sample)));
  const pts = Array.from({length: coarse ? count : count + 1}, (_, k) => {
    const sx = coarse ? axisWidth + (k + 0.5) * grain : axisWidth + ((tip - axisWidth) * k) / count;
    return [sx, known(clamp(indexAt(sx), 0, at))] as const;
  });
  const edge = coarse ? axisWidth + count * grain : tip;
  const line = pts.map(([sx, sy], i) => `${i ? 'L' : 'M'}${sx} ${sy}`).join('');
  const area = `${line}L${pts[pts.length - 1][0]} ${base}L${pts[0][0]} ${base}Z`;
  const crest = Math.min(...pts.map((p) => p[1]));
  const bounds = {x: axisWidth, y: crest, width: edge - axisWidth, height: base - crest, base, index: 0, series: 'y', value: 0, points: pts};
  const marks: Mark[] = [
    {...bounds, id: `${id}-area`, kind: 'area', path: area},
    {...bounds, id: `${id}-stroke`, kind: 'stroke', path: line},
  ];
  // The cursor counts days; the material counts the area's points.
  const near = active === null || active > day ? null : clamp(Math.round(((px(active) - pts[0][0]) / Math.max(1, edge - axisWidth)) * count), 0, pts.length - 1);
  const ctx: Omit<PaintContext, 'dt'> = {
    id,
    pitch: PITCH,
    ramp,
    signal,
    defs: (r) => defsPrefix(material, r, PITCH),
    plot: {x: axisWidth, y: headroom, width: plotWidth, height: plotHeight},
    tick: currentTick(),
    reduced,
    pointer: near === null || focused ? null : {x: pts[near][0], y: pts[near][1]},
    cursor: {active: near, selected: null, focused},
  };
  const variant = lookOf(asked, material.name);
  const shaded = variant === 'shaded';
  const painted = usePaint(material, shaded ? marks : [], shaded ? marks.map(() => REST_STATE) : [], ctx, solidLine);
  const own = usePicture(variant === 'window', onLight, picture, ramp, material.name, plotWidth, plotHeight);
  const block = variant === 'counted' ? uprightBlock(top, plotHeight) : 1;

  /* ── Unknown: dust ────────────────────────────────────── */
  useBeforePaint(() => {
    const el = canvas.current;
    const g = el?.getContext('2d');
    if (!el || !g || !cols || !rows) return;
    const image = g.createImageData(cols, rows);
    // Dense dust stands out from the page: brighter on a dark one, deeper on a light one.
    const tones = (r: typeof ramp) => [rgbOf(r.rise[1]), rgbOf(r.rise[2])] as const;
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
  const write = (v: number) => (format ? format(v) : v.toLocaleString(locale, {maximumFractionDigits: decimals}));
  const say = (v: number) => named(write(v));
  const guess = (v: number) => {
    const rounded = Number(Math.max(0, v).toPrecision(3));
    return format ? format(rounded) : rounded.toLocaleString(locale);
  };
  const span = (lo: number, hi: number) => named(`${guess(lo)}–${guess(hi)}`);
  const date = (i: number) => addDays(start, i);
  const f = forecast(day);
  const rangeOf = (i: number) => [f.mean[i] - Z80 * f.sd[i], f.mean[i] + Z80 * f.sd[i]] as const;
  let answer: string;
  let detail: string;
  if (limit === undefined) {
    answer = `Around ${named(guess(f.mean[end]))} by ${dayMonthLong(date(end))}`;
    detail = `Most likely ${span(...rangeOf(end))}`;
  } else if (values[day] >= limit) {
    answer = `Already at ${say(limit)}`;
    detail = `${say(values[day])} on ${dayMonth(date(day))}`;
  } else {
    const [early, mid, late] = [0.1, 0.5, 0.9].map((p) => firstDayBy(f, day, limit, p));
    answer = mid ? `Reaches ${say(limit)} around ${dayMonthLong(date(mid))}` : `Probably under ${say(limit)} until ${dayMonthLong(date(end))}`;
    detail = !early
      ? 'Less than a 1 in 10 chance'
      : !mid
        ? `A 1 in 10 chance by ${dayMonth(date(early))}`
        : late
        ? `Most likely between ${dayMonth(date(early))} and ${dayMonth(date(late))}`
        : `Could be as early as ${dayMonth(date(early))}, or after ${dayMonth(date(end))}`;
  }
  const chance = (i: number) => {
    const p = Math.round(chanceAt(f, i, limit!) * 100);
    return `${p < 1 ? 'under 1' : p > 99 ? 'over 99' : p}% chance it’s past`;
  };
  const reading = (i: number): string[] => {
    if (i <= day) return [dayMonth(date(i)), say(values[i])];
    const range = [dayMonth(date(i)), span(...rangeOf(i))];
    if (i <= last) return [...range, `it was ${say(values[i])}`];
    return limit === undefined ? range : [...range, chance(i)];
  };

  /* ── Input ────────────────────────────────────────────── */
  const local = (e: PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top] as const;
  };
  const read_ = (e: PointerEvent) => {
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
    dates.push({x: dx, label: (byMonth ? monthName : dayMonth)(d)});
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
          <text key={k} x={flip ? bx + wide - 8 : bx + 8} y={ty + k * 14} textAnchor={flip ? 'end' : 'start'} className={k === 1 ? 'dc-forecast-value' : 'dc-forecast-note'}>
            {l}
          </text>
        ))}
      </g>
    );
  }
  const shownDay = active !== null && active <= day ? active : day;

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="forecast"
      variant={variant}
      material={material.name}
      state={{
        id,
        look: look_,
        title,
        caption: caption ?? (
          <>
            <strong className="dc-answer">{answer}</strong>
            <span className="dc-range">{detail}</span>
          </>
        ),
        format,
        reading: {value: values[shownDay], digits: String(Math.floor(top)).length + decimals, decimals, label: `${unit} on ${dayMonth(date(shownDay))}`.trim()},
        keys: dayMoves ? 'Use arrow keys to read any day, Enter to forecast from it.' : 'Use arrow keys to read any day.',
        live: !enough ? '' : active !== null ? reading(active).join(', ') : `${answer}. ${detail}.`,
        note: block > 1 ? `1 layer = ${block} ${unit}`.trim() : undefined,
        height: base + foot,
        loading,
        nothing: enough ? null : empty,
        plotProps,
        plot: ({grid, axes, children}) => (
      <div
        ref={(el) => {
          box.current = el;
          boxRef(el);
        }}
        className="dc-forecast"
        style={{height: base + foot}}
        onPointerMove={read_}
      >
        <canvas ref={canvas} width={cols} height={rows} aria-hidden style={{left: axisWidth, top: headroom, width: cols * grain, height: rows * grain}} />
        <svg width={width} height={base + foot} shapeRendering="crispEdges" aria-hidden onClick={press}>
          {shaded && ownDefs}
          <YGrid scale={scale} x={axisWidth} width={plotWidth} grid={grid} axes={axes} say={write} />
          {axes && dates.map((d) => (
            <g key={d.x}>
              <rect x={Math.round(d.x)} y={base} width={1} height={4} fill="var(--dc-rule)" />
              <text x={d.x} y={base + 16} className="dc-tick">
                {d.label}
              </text>
            </g>
          ))}
          <g shapeRendering="auto">{painted}</g>
          {!shaded && <Area id={id} variant={variant} plot={ctx.plot} ramp={ramp} signal={signal} material={material.name} points={pts} area={area} line={line} base={base} step={pts.length > 1 ? pts[1][0] - pts[0][0] : 1} active={null} selected={null} domain={top} src={own} other="" />}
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
          <PlotScaleProvider value={{scale, along: 'up', box: {x: axisWidth, y: headroom, width: plotWidth, height: plotHeight}, signal}}>{children}</PlotScaleProvider>
          {hud}
        </svg>
        {limit !== undefined && (
          <div
            className="dc-forecast-limit"
            style={{left: axisWidth, width: plotWidth, top: scale(shown.limit), color: signal.rise[2]}}
            {...(limitMoves && {
              ...slider('limit', (_, ly) => setLimit(((base - ly) / plotHeight) * top), {
                ArrowUp: (n) => setLimit(limit + n * limitStep),
                ArrowRight: (n) => setLimit(limit + n * limitStep),
                ArrowDown: (n) => setLimit(limit - n * limitStep),
                ArrowLeft: (n) => setLimit(limit - n * limitStep),
                Home: () => setLimit(0),
                End: () => setLimit(top),
              }),
              'aria-label': `${title ?? 'Forecast'}: ${limitLabel}`,
              'aria-orientation': 'vertical' as const,
              'aria-valuemin': limitStep,
              'aria-valuemax': top * MAX_LIMIT,
              'aria-valuenow': limit,
              'aria-valuetext': say(limit),
            })}
          >
            <span className="dc-forecast-tag" style={{background: signal.rise[2], color: onLight ? '#fff' : signal.deep}}>
              {say(limit)} {limitLabel}
            </span>
          </div>
        )}
        <div
          className="dc-forecast-day"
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
            'aria-label': `${title ?? 'Forecast'}: forecast from`,
            'aria-valuemin': first,
            'aria-valuemax': last,
            'aria-valuenow': day,
            'aria-valuetext': dayMonthLong(date(day)),
          })}
        >
          <span className="dc-forecast-tag">{dayMonth(date(day))}</span>
        </div>
      </div>
        ),
      }}
    />
  );
}

/** Known days, then a cloud of dust that is dense where a value is likely. */
export const ForecastChart = /* @__PURE__ */ forwardRef(function ForecastChart<T>(props: ForecastChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <ForecastPlot {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as <T>(props: ForecastChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
