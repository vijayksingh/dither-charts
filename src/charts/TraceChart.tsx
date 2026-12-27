import {forwardRef, useEffect, useRef, useState, type CSSProperties, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, read, type Accessor, type Amount, type Label} from '../accessor';
import {ChartRoot, useChartId, useRamps, useSelection, writer, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {onFrame} from '../clock';
import {MOTION, staggerOf} from '../engine/motion';
import {MotionModeContext, useMotionMode} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {rampFor, type Palette} from '../material/ramp';
import {texturePattern} from '../material/texture';
import {linearScale} from '../scales';
import {useWidth} from '../use-width';
import {f} from './looks';
import {Legend, seriesPalettes} from './series';

/* ─────────────────────────────────────────────────────────
 * TRACE
 *
 * What ran, when, and for how long: an agent's steps, its tool calls, the
 * agents it started. Each step is a bar from its start to its end. A kind has
 * a palette and a pattern of its own, and the legend adds up its time.
 *
 *   lanes      one lane for each agent. Steps that run at once are stacked
 *              inside it, so its height shows how much ran in parallel
 *   waterfall  one row for each step, in the order they started
 *
 * A step that failed is hollow, with a cross where it stopped.
 *
 * PLAYBACK (`playable`)
 *   Steps appear when they start and grow until they end, at one speed for the
 *   whole run. In lanes, each agent's current step is written over its bar.
 *   The legend's totals and the header count along. `playFor` is how long the
 *   run takes to play, whatever it took to happen.
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {row: 18, gap: 4, laneGap: 14, says: 14, edge: 2, line: 22, top: 22, axis: 24, char: 6.1, names: {min: 40, max: 150}, nameGap: 14, right: 14, least: 3};
const TONES = [2, 3] as const;
/** Seconds between two labels on a time axis. Tens don't divide a minute. */
const EVERY = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 43200, 86400];
/** Seconds as 1:05, or 1:02:05 past an hour. */
const clock = (v: number) => {
  const t = Math.round(v);
  const [h, m, s] = [Math.floor(t / 3600), Math.floor((t % 3600) / 60), String(t % 60).padStart(2, '0')];
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};
const MOVE = /* @__PURE__ */ (() => ({grow: MOTION.grow, shrink: MOTION.grow}))();

export type TraceVariant = 'lanes' | 'waterfall';

export interface TraceChartProps<T> extends Omit<ChartProps<T>, 'selectedPalette'>, SelectionProps<T> {
  /** Each step's name. Names can repeat, so the selection's keys are `lane/name/start`, or `name/start` when there are no lanes. */
  x: Accessor<T, Label>;
  /** When it started, counted from the start of the run. */
  start: Accessor<T, Amount>;
  /** When it ended. */
  end: Accessor<T, Amount>;
  /** What sort of step it is, such as thinking or a tool call. Each has a palette and a pattern. */
  kind?: Accessor<T, Label>;
  /** Who ran it, such as an agent's name. Each has a lane. */
  lane?: Accessor<T, Label>;
  /** The kind that is waiting, not work. It is drawn as faint dots, so the work stands out. */
  idle?: string;
  /** Whether it failed. */
  failed?: Accessor<T, boolean | undefined>;
  variant?: TraceVariant;
  /** Adds a play button and a slider under the plot. */
  playable?: boolean;
  /** Plays once when the chart is first seen. Visitors who ask for less motion get the whole run instead. */
  autoPlay?: boolean;
  /** How long the whole run takes to play, in seconds. */
  playFor?: number;
  /** How much of the run to show, counted from its start. `null` is all of it. Pass it with `onTimeChange` to control it. */
  time?: number | null;
  defaultTime?: number | null;
  onTimeChange?: (time: number | null) => void;
  /** One palette per kind, in the order the kinds first appear. */
  palettes?: readonly Palette[];
}

function Trace<T>({data, x, start, end, kind: kindOf, lane: laneOf, idle, failed, title, caption, unit = 's', format, locale = 'en-GB', variant = 'lanes', playable = false, autoPlay = false, playFor = 14, time: timeProp, defaultTime = null, onTimeChange, material, palette = 'iris', palettes, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: TraceChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look] = useOnLight(appearance);
  const [, signal] = useRamps(onLight, palette);
  const [box, measured] = useWidth<HTMLDivElement>(760);
  const [picked, setPicked] = useState<string | null>(null);

  const steps = data
    .map((datum, i) => ({datum, name: String(read(x, datum, i)), from: amount(start, datum, i), to: amount(end, datum, i), kind: kindOf ? String(read(kindOf, datum, i)) : '', lane: laneOf ? String(read(laneOf, datum, i)) : '', failed: failed ? !!read(failed, datum, i) : false}))
    .filter((s): s is typeof s & {from: number; to: number} => s.from !== null && s.to !== null)
    .map((s) => ({...s, key: [...(laneOf ? [s.lane] : []), s.name, s.from].join('/')}))
    .sort((a, b) => a.from - b.from || b.to - a.to);
  // In the order `data` has them, whoever started first. Waiting takes no palette.
  const ofAll = (from: Accessor<T, Label> | undefined) => [...new Set(data.map((d, i) => (from ? String(read(from, d, i)) : '')))];
  const kinds = ofAll(kindOf).sort((a, b) => Number(a === idle) - Number(b === idle));
  const who = ofAll(laneOf).filter((w) => steps.some((s) => s.lane === w));
  const {active, found: selected, point, toggle, plotProps} = useSelection({data: steps.map((s) => s.datum), keys: steps.map((s) => s.key), grid: variant === 'waterfall' ? {rows: 1} : undefined, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});

  const last = Math.max(0, ...steps.map((s) => s.to));
  // Two minutes and more of seconds are written as a clock.
  const timed = unit === 's' && last >= 120 && !format;
  const {say, withUnit} = writer(timed ? clock : format, locale, timed ? '' : unit);

  // What part of the run is on show.
  const reduced = useMotionMode() === 'reduced';
  const [ownTime, setOwnTime] = useState(defaultTime);
  const wantedTime = timeProp !== undefined ? timeProp : ownTime;
  const at = wantedTime === null || wantedTime >= last ? null : Math.max(0, wantedTime);
  const until = at ?? last;
  const setTime = (next: number) => {
    const value = next >= last ? null : next;
    if (timeProp === undefined) setOwnTime(value);
    onTimeChange?.(value);
  };
  const [playing, setPlaying] = useState(false);
  const live = useRef({until, setTime, last, playFor});
  live.current = {until, setTime, last, playFor};
  useEffect(() => {
    if (!playing) return;
    let t = live.current.until >= live.current.last ? 0 : live.current.until;
    return onFrame((dt) => {
      const run = live.current;
      t += (dt * run.last) / run.playFor;
      run.setTime(t);
      if (t >= run.last) setPlaying(false);
    });
  }, [playing]);
  // Plays once, the first time half the chart is on screen.
  const root = useRef<SVGSVGElement>(null);
  const seen = useRef(false);
  const ready = steps.length > 0 && !loading;
  useEffect(() => {
    const el = root.current;
    if (!autoPlay || reduced || !ready || seen.current || !el || typeof IntersectionObserver === 'undefined') return;
    live.current.setTime(0);
    const watch = new IntersectionObserver(([entry]) => {
      // A tall chart may never be half on screen, so half a screen of it counts too.
      if (!entry.isIntersecting || (entry.intersectionRatio < 0.5 && entry.intersectionRect.height < innerHeight / 2)) return;
      seen.current = true;
      watch.disconnect();
      setPlaying(true);
    }, {threshold: [0, 0.25, 0.5]});
    watch.observe(el);
    return () => watch.disconnect();
  }, [autoPlay, reduced, ready]);
  useEffect(() => {
    // Motion turned off part-way: the whole run, at once.
    if (reduced && playing) {
      setPlaying(false);
      live.current.setTime(live.current.last);
    }
  }, [reduced, playing]);

  // A step takes the first line of its lane that is free when it starts.
  const waterfall = variant === 'waterfall';
  /** Room over each lane for what its agent is doing. */
  const says = playable && !waterfall ? LAYOUT.says : 0;
  const each = waterfall ? LAYOUT.line : LAYOUT.row + LAYOUT.gap;
  const lines = new Map<string, number[]>(who.map((w) => [w, []]));
  const lineOf = steps.map((s, i) => {
    if (waterfall) return i;
    const busy = lines.get(s.lane)!;
    const free = busy.findIndex((until) => until <= s.from + 1e-9);
    const line = free < 0 ? busy.length : free;
    busy[line] = s.to;
    return line;
  });
  const tops = new Map<string, number>();
  let floor = LAYOUT.top;
  if (waterfall) floor += steps.length * each;
  else
    for (const w of who) {
      floor += says;
      tops.set(w, floor);
      floor += Math.max(1, lines.get(w)!.length) * each + LAYOUT.laneGap;
    }
  const yOf = (i: number) => (waterfall ? LAYOUT.top : tops.get(steps[i].lane)!) + lineOf[i] * each + (each - LAYOUT.row + (waterfall ? 0 : -LAYOUT.gap)) / 2;

  const labels = waterfall ? steps.map((s) => s.name) : who;
  const longest = Math.max(0, ...labels.map((l) => l.length)) * LAYOUT.char;
  const names = longest ? Math.min(LAYOUT.names.max, Math.max(LAYOUT.names.min, longest), Math.max(LAYOUT.names.min, measured * (waterfall ? 0.42 : 0.28))) : 0;
  const left = Math.ceil(names + (longest ? LAYOUT.nameGap : 4));
  const width = Math.max(120, measured - left - LAYOUT.right);
  const vx = linearScale([0, last || 1], [0, width], {nice: false, count: width < 320 ? 3 : 6});
  if (unit === 's' && last >= 30) {
    const every = EVERY.find((e) => last / e <= (width < 320 ? 4 : 8)) ?? 86400 * Math.ceil(last / 86400 / 8);
    vx.ticks = Array.from({length: Math.floor(last / every) + 1}, (_, i) => i * every);
  }
  const now = useTravel(steps.flatMap((s) => [vx(s.from) / width, Math.max(0, s.to - s.from) / (last || 1)]), {config: {...MOVE, stagger: false, delay: (c) => Math.floor(c / 2) * staggerOf(steps.length)}});

  const hues = seriesPalettes(kinds.length, palette, palettes);
  const ramps = hues.map((hue) => rampFor(hue, onLight));
  const name = material?.name ?? 'dither';
  const fills = ramps.map((ramp, s) => (kinds[s] === idle ? `url(#${id}-idle)` : name === 'solid' ? ramp.body : name === 'gooey' ? `url(#${id}-liquid-${s})` : `url(#${id}-texture-${s})`));
  const shown = active ?? selected;
  const step = shown === null ? null : steps[shown];
  /** How long a step has run, of what is on show. */
  const took = (s: {from: number; to: number}) => Number(Math.max(0, Math.min(s.to, until) - s.from).toFixed(2));
  const total = picked === null ? until : steps.filter((s) => s.kind === picked).reduce((a, s) => a + took(s), 0);
  const reading = step ? took(step) : Number(total.toFixed(2));
  const decimals = at === null && reading % 1 ? 1 : 0;
  /** The step a lane is on now. */
  const doing = at === null ? [] : who.map((w) => steps.findIndex((s) => s.lane === w && s.from <= at && at < s.to)).filter((i) => i >= 0);
  const begun = (s: {from: number}) => at === null || s.from <= at;
  const short = (l: string) => (l.length * LAYOUT.char > names + 1 ? `${l.slice(0, Math.max(1, Math.floor(names / LAYOUT.char) - 1))}…` : l);

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="trace"
      variant={variant}
      material={name}
      state={{
        id,
        look,
        title,
        caption,
        format: timed ? clock : format,
        reading: {value: reading, decimals, digits: String(Math.floor(last)).length + decimals, label: [timed ? '' : unit, ...(step ? [step.name, step.failed ? 'failed' : ''] : [picked ?? (at === null ? 'start to finish' : 'so far')])].filter(Boolean).join(', ')},
        keys: `Use ${waterfall ? 'up and down' : 'left and right'} arrow keys to move between steps, Enter to select.`,
        live: active === null ? '' : `${steps[active].name}${steps[active].lane ? `, ${steps[active].lane}` : ''}${steps[active].kind ? `, ${steps[active].kind}` : ''}: ${withUnit(took(steps[active]))}, from ${say(steps[active].from)} to ${say(steps[active].to)}${steps[active].failed ? ', failed' : ''}${selected === active ? ', selected' : ''}`,
        height: floor + LAYOUT.axis + 38 + (playable ? 40 : 0),
        loading,
        nothing: steps.length ? null : empty,
        plotProps,
        plot: ({grid, axes}) => (
          <div ref={box}>
            <svg ref={root} width={left + width + LAYOUT.right} height={floor + LAYOUT.axis} shapeRendering="crispEdges" aria-hidden>
              <defs>
                <pattern id={`${id}-idle`} width={6} height={6} patternUnits="userSpaceOnUse">
                  <rect x={2} y={2} width={2} height={2} fill="var(--dc-rule)" />
                </pattern>
                {name === 'gooey'
                  ? ramps.map((ramp, s) => (
                      <linearGradient key={s} id={`${id}-liquid-${s}`} x2="0" y2="1">
                        <stop stopColor={ramp.light} />
                        <stop offset="0.7" stopColor={ramp.body} />
                      </linearGradient>
                    ))
                  : name !== 'solid' && ramps.map((ramp, s) => <g key={s}>{texturePattern(id, ramp, name === 'pixel' ? 4 : 2, s, TONES)}</g>)}
              </defs>
              {vx.ticks.map((t) => (
                <g key={t}>
                  {(grid || t === 0) && <rect x={Math.round(left + vx(t))} y={LAYOUT.top - 6} width={1} height={floor - LAYOUT.top + 8} fill={t === 0 ? 'var(--dc-rule)' : 'var(--dc-grid)'} />}
                  {axes && (
                    <text x={left + vx(t)} y={floor + 18} textAnchor={t === 0 ? 'start' : vx(t) > width - 12 ? 'end' : 'middle'} className="dc-tick">
                      {say(t)}
                    </text>
                  )}
                </g>
              ))}
              {!waterfall &&
                who.map((w) => (
                  <g key={w} data-active={step?.lane === w || undefined}>
                    <text x={names} y={tops.get(w)! + LAYOUT.row / 2 + 3.5} textAnchor="end" className="dc-label">
                      {short(w)}
                    </text>
                  </g>
                ))}
              {step && begun(step) && <path d={`M${f(left + vx(step.from))} ${LAYOUT.top - 6}V${floor}M${f(left + vx(step.to))} ${LAYOUT.top - 6}V${floor}`} stroke="currentColor" strokeDasharray="2 3" opacity={0.45} fill="none" />}
              {at !== null && <rect x={Math.round(left + vx(at))} y={LAYOUT.top - 6} width={1} height={floor - LAYOUT.top + 8} fill="currentColor" opacity={0.5} />}
              {steps.map((s, i) => {
                if (!begun(s)) return null;
                const running = at !== null && at < s.to;
                // Data travels; playback is drawn from the time itself.
                const px = left + (at === null ? (now[i * 2] ?? 0) * width : vx(s.from));
                const w = Math.max(running ? 1 : LAYOUT.least, (at === null ? (now[i * 2 + 1] ?? 0) * width : vx(Math.min(s.to, at)) - vx(s.from)) - (running ? 0 : 1));
                const y0 = yOf(i);
                const hue = ramps[kinds.indexOf(s.kind)];
                return (
                  <g key={s.key} className="dc-mark" data-dc-mark data-active={active === i || undefined} data-selected={selected === i || undefined} data-dimmed={(picked !== null && s.kind !== picked) || (active !== null && active !== i) || undefined}>
                    {waterfall && (
                      <text x={names} y={y0 + LAYOUT.row / 2 + 3.5} textAnchor="end" className="dc-label">
                        {short(s.name)}
                      </text>
                    )}
                    {s.failed ? (
                      <>
                        <rect x={f(px + 0.5)} y={y0 + 0.5} width={f(Math.max(1, w - 1))} height={LAYOUT.row - 1} rx={name === 'gooey' ? 4 : 0} fill="none" stroke={hue.rise[2]} />
                        {w > 12 && !running && <path d={`M${f(px + w - 12)} ${y0 + 6}l6 6m0 -6l-6 6`} stroke={hue.rise[2]} strokeWidth={1.5} shapeRendering="auto" />}
                      </>
                    ) : (
                      <rect x={f(px)} y={y0} width={f(w)} height={LAYOUT.row} rx={name === 'gooey' ? Math.min(5, w / 2) : 0} shapeRendering={name === 'gooey' ? 'auto' : undefined} fill={fills[kinds.indexOf(s.kind)]} />
                    )}
                    {running && s.kind !== idle && <rect x={f(px + w - LAYOUT.edge)} y={y0} width={LAYOUT.edge} height={LAYOUT.row} fill={hue.rise[2]} />}
                    {selected === i && <rect x={f(px)} y={y0 + LAYOUT.row + 1} width={f(w)} height={2} fill={signal.rise[2]} />}
                  </g>
                );
              })}
              {/* What each agent is doing, over the step it is on. */}
              {!waterfall &&
                doing.map((i) => {
                  const s = steps[i];
                  const px = left + vx(s.from);
                  const over = px + s.name.length * LAYOUT.char > left + width;
                  return i === active ? null : (
                    <text key={s.key} x={f(over ? left + width : px)} y={tops.get(s.lane)! - 4} textAnchor={over ? 'end' : 'start'} className="dc-marker-value dc-doing">
                      {s.name}
                    </text>
                  );
                })}
              {step && begun(step) && !waterfall && (
                <text x={f(Math.min(left + width - 4, Math.max(left, left + vx((step.from + step.to) / 2))))} y={LAYOUT.top - 11} textAnchor={vx(step.to) > width - 60 ? 'end' : vx(step.from) < 60 ? 'start' : 'middle'} className="dc-marker-value">
                  {step.name}
                </text>
              )}
              {steps.map((s, i) => begun(s) && (
                <rect key={s.key} x={waterfall ? 0 : f(left + vx(s.from))} y={yOf(i) - 2} width={waterfall ? left + width : f(Math.max(8, vx(s.to) - vx(s.from)))} height={LAYOUT.row + 4} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />
              ))}
            </svg>
            {playable && (
              // The plot around it reads the arrow keys and Enter; these are the player's own.
              <div className="dc-player" role="group" aria-label="Playback" onKeyDown={(e) => e.stopPropagation()}>
                <button type="button" aria-label={playing ? 'Pause' : at === null ? 'Play from the start' : 'Play'} onClick={() => setPlaying(!playing)}>
                  <svg width={14} height={14} viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden>
                    <path d={playing ? 'M1 1h2v5h-2zM4 1h2v5h-2z' : 'M1 0h1v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-1z'} fill="currentColor" />
                  </svg>
                </button>
                <input
                  type="range"
                  aria-label="Time"
                  aria-valuetext={`${withUnit(Math.round(until))} of ${withUnit(Math.round(last))}`}
                  min={0}
                  max={last}
                  step={last / 400}
                  value={until}
                  style={{'--dc-at': `${(until / (last || 1)) * 100}%`} as CSSProperties}
                  onChange={(e) => {
                    setPlaying(false);
                    setTime(Number(e.target.value));
                  }}
                />
                <span aria-hidden>
                  {say(timed ? until : Math.round(until))} / {say(timed ? last : Math.round(last))}
                </span>
              </div>
            )}
            {kindOf && <Legend label="Kinds" picked={picked} onPick={setPicked} items={kinds.map((key, s) => ({key, name: key, fill: name === 'gooey' && key !== idle ? ramps[s].body : fills[s], value: say(Number(steps.filter((t) => t.kind === key).reduce((a, t) => a + took(t), 0).toFixed(timed ? 0 : 1)))}))} />}
          </div>
        ),
      }}
    />
  );
}

/** What ran, when, and for how long: an agent's steps, tool calls and the agents it started. */
export const TraceChart = /* @__PURE__ */ forwardRef(function TraceChart<T>(props: TraceChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Trace {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as <T>(props: TraceChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
