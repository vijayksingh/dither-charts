import {forwardRef, useState, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, read, type Accessor, type Amount, type Label} from '../accessor';
import {ChartRoot, useChartId, useRamps, useSelection, writer, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {MOTION, staggerOf} from '../engine/motion';
import {MotionModeContext} from '../engine/motion-mode';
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
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {row: 18, gap: 4, laneGap: 14, line: 22, top: 22, axis: 24, char: 6.1, names: {min: 40, max: 150}, nameGap: 14, right: 14, least: 3};
const TONES = [2, 3] as const;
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
  /** Whether it failed. */
  failed?: Accessor<T, boolean | undefined>;
  variant?: TraceVariant;
  /** One palette per kind, in the order the kinds first appear. */
  palettes?: readonly Palette[];
}

function Trace<T>({data, x, start, end, kind: kindOf, lane: laneOf, failed, title, caption, unit = 's', format, locale = 'en-GB', variant = 'lanes', material, palette = 'iris', palettes, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: TraceChartProps<T> & {figureRef: Ref<HTMLElement>}) {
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
  const kinds = [...new Set(steps.map((s) => s.kind))];
  const who = [...new Set(steps.map((s) => s.lane))];
  const {active, found: selected, point, toggle, plotProps} = useSelection({data: steps.map((s) => s.datum), keys: steps.map((s) => s.key), grid: variant === 'waterfall' ? {rows: 1} : undefined, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const {say, withUnit} = writer(format, locale, unit);

  // A step takes the first line of its lane that is free when it starts.
  const waterfall = variant === 'waterfall';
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
      tops.set(w, floor);
      floor += Math.max(1, lines.get(w)!.length) * each + LAYOUT.laneGap;
    }
  const yOf = (i: number) => (waterfall ? LAYOUT.top : tops.get(steps[i].lane)!) + lineOf[i] * each + (each - LAYOUT.row + (waterfall ? 0 : -LAYOUT.gap)) / 2;

  const labels = waterfall ? steps.map((s) => s.name) : who;
  const longest = Math.max(0, ...labels.map((l) => l.length)) * LAYOUT.char;
  const names = longest ? Math.min(LAYOUT.names.max, Math.max(LAYOUT.names.min, longest), Math.max(LAYOUT.names.min, measured * 0.28)) : 0;
  const left = Math.ceil(names + (longest ? LAYOUT.nameGap : 4));
  const width = Math.max(120, measured - left - LAYOUT.right);
  const last = Math.max(0, ...steps.map((s) => s.to));
  const vx = linearScale([0, last || 1], [0, width], {nice: false, count: width < 320 ? 3 : 6});
  const now = useTravel(steps.flatMap((s) => [vx(s.from) / width, Math.max(0, s.to - s.from) / (last || 1)]), {config: {...MOVE, stagger: false, delay: (c) => Math.floor(c / 2) * staggerOf(steps.length)}});

  const hues = seriesPalettes(kinds.length, palette, palettes);
  const ramps = hues.map((hue) => rampFor(hue, onLight));
  const name = material?.name ?? 'dither';
  const fills = ramps.map((ramp, s) => (name === 'solid' ? ramp.body : name === 'gooey' ? `url(#${id}-liquid-${s})` : `url(#${id}-texture-${s})`));
  const shown = active ?? selected;
  const step = shown === null ? null : steps[shown];
  const took = (s: {from: number; to: number}) => Number((s.to - s.from).toFixed(2));
  const total = picked === null ? last : steps.filter((s) => s.kind === picked).reduce((a, s) => a + took(s), 0);
  const reading = step ? took(step) : Number(total.toFixed(2));
  const decimals = reading % 1 ? 1 : 0;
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
        format,
        reading: {value: reading, decimals, digits: String(Math.floor(last)).length + decimals, label: step ? [unit, step.name, step.failed ? 'failed' : ''].filter(Boolean).join(', ') : picked === null ? [unit, 'start to finish'].filter(Boolean).join(', ') : [unit, picked].filter(Boolean).join(', ')},
        keys: `Use ${waterfall ? 'up and down' : 'left and right'} arrow keys to move between steps, Enter to select.`,
        live: active === null ? '' : `${steps[active].name}${steps[active].lane ? `, ${steps[active].lane}` : ''}${steps[active].kind ? `, ${steps[active].kind}` : ''}: ${withUnit(took(steps[active]))}, from ${say(steps[active].from)} to ${say(steps[active].to)}${steps[active].failed ? ', failed' : ''}${selected === active ? ', selected' : ''}`,
        height: floor + LAYOUT.axis + 38,
        loading,
        nothing: steps.length ? null : empty,
        plotProps,
        plot: ({grid, axes}) => (
          <div ref={box}>
            <svg width={left + width + LAYOUT.right} height={floor + LAYOUT.axis} shapeRendering="crispEdges" aria-hidden>
              <defs>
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
              {step && <path d={`M${f(left + vx(step.from))} ${LAYOUT.top - 6}V${floor}M${f(left + vx(step.to))} ${LAYOUT.top - 6}V${floor}`} stroke="currentColor" strokeDasharray="2 3" opacity={0.45} fill="none" />}
              {steps.map((s, i) => {
                const px = left + (now[i * 2] ?? 0) * width;
                const w = Math.max(LAYOUT.least, (now[i * 2 + 1] ?? 0) * width - 1);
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
                        {w > 12 && <path d={`M${f(px + w - 12)} ${y0 + 6}l6 6m0 -6l-6 6`} stroke={hue.rise[2]} strokeWidth={1.5} shapeRendering="auto" />}
                      </>
                    ) : (
                      <rect x={f(px)} y={y0} width={f(w)} height={LAYOUT.row} rx={name === 'gooey' ? Math.min(5, w / 2) : 0} shapeRendering={name === 'gooey' ? 'auto' : undefined} fill={fills[kinds.indexOf(s.kind)]} />
                    )}
                    {selected === i && <rect x={f(px)} y={y0 + LAYOUT.row + 1} width={f(w)} height={2} fill={signal.rise[2]} />}
                  </g>
                );
              })}
              {step && !waterfall && (
                <text x={f(Math.min(left + width - 4, Math.max(left, left + vx((step.from + step.to) / 2))))} y={LAYOUT.top - 11} textAnchor={vx(step.to) > width - 60 ? 'end' : vx(step.from) < 60 ? 'start' : 'middle'} className="dc-marker-value">
                  {step.name}
                </text>
              )}
              {steps.map((s, i) => (
                <rect key={s.key} x={waterfall ? 0 : f(left + vx(s.from))} y={yOf(i) - 2} width={waterfall ? left + width : f(Math.max(8, vx(s.to) - vx(s.from)))} height={LAYOUT.row + 4} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />
              ))}
            </svg>
            {kindOf && <Legend label="Kinds" picked={picked} onPick={setPicked} items={kinds.map((key, s) => ({key, name: key, fill: name === 'gooey' ? ramps[s].body : fills[s], value: say(Number(steps.filter((t) => t.kind === key).reduce((a, t) => a + took(t), 0).toFixed(1)))}))} />}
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
