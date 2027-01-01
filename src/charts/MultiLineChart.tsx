import {forwardRef, type PointerEvent, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, labelEvery, read, type Accessor, type Amount, type KeysOf, type Label} from '../accessor';
import {axisRoom, ChartRoot, PlotScaleProvider, useChartId, useRamps, useSelection, writer, YGrid, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {MotionModeContext} from '../engine/motion-mode';
import {DATA_TRAVEL, useTravel} from '../engine/travel';
import {rampFor, type Palette} from '../material/ramp';
import {linearScale} from '../scales';
import {useWidth} from '../use-width';
import {JellyArea} from './jelly';
import {Area, f} from './looks';
import {seriesPalettes} from './series';

/* ─────────────────────────────────────────────────────────
 * SEVERAL LINES
 *
 * One line for each series, named at its end. Areas under several lines would
 * hide each other, so only the line being read has dots under it; the rest
 * thin out. Left and right move along a line, up and down between lines.
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {step: {least: 4}, labelHeight: 22, headroom: 22, inset: 6, char: 6.1, nameGap: 10, names: {most: 0.26}, nameHeight: 13, right: 8};

export interface MultiLineChartProps<T> extends Omit<ChartProps<T>, 'selectedPalette'>, SelectionProps<T> {
  /** Each point's name on the horizontal axis. The selection's keys are `series/name`. */
  x: Accessor<T, Label>;
  /** The keys that hold each series' value. A missing value leaves a gap. */
  y: readonly (KeysOf<T, Amount> & string)[];
  /** What to call each series. The default is its key. */
  names?: Partial<Record<string, string>>;
  /** One palette per series. Overrides `palette`. */
  palettes?: readonly Palette[];
  /** A short name for the axis. The full one is still read out. */
  tickLabel?: (datum: T, index: number) => string;
  /** The plot's height in px. */
  height?: number;
  /** The least the value axis reaches. */
  max?: number;
}

function MultiLine<T>({data, x, y, names: called, title, caption, unit = '', format, locale = 'en-GB', tickLabel, height = 220, max = 0, material, palette = 'iris', palettes, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: MultiLineChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look] = useOnLight(appearance);
  const [, signal] = useRamps(onLight, palette);
  const [box, measured] = useWidth<HTMLDivElement>(536);

  const names = data.map((d, i) => String(read(x, d, i)));
  const hues = seriesPalettes(y.length, palette, palettes);
  // Top to bottom as the lines end, so up and down go to the line the eye expects.
  const lines = y
    .map((key, s) => {
      const values = data.map((d, i) => amount(key as Accessor<T, Amount>, d, i));
      return {key, name: called?.[key] ?? key, order: s, values, ramp: rampFor(hues[s], onLight), end: values.reduce<number>((a, v, i) => (v === null ? a : i), -1)};
    })
    .sort((a, b) => (b.values[b.end] ?? -1) - (a.values[a.end] ?? -1));
  const count = Math.max(1, lines.length);
  const cells = data.flatMap((datum, i) => lines.map((l) => ({datum, key: `${l.key}/${names[i]}`})));
  const {active, found: selected, point, toggle, plotProps} = useSelection({data: cells.map((c) => c.datum), keys: cells.map((c) => c.key), grid: {rows: count}, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const {say, withUnit} = writer(format, locale, unit);

  const base = LAYOUT.headroom + height;
  const known = lines.flatMap((l) => l.values).filter((v): v is number => v !== null);
  const vy = linearScale([0, Math.max(max, ...known)], [base, LAYOUT.headroom], {count: height < 140 ? 2 : 4});
  const axis = axisRoom(vy, say);
  const left = axis + LAYOUT.inset;
  const room = Math.min(measured * LAYOUT.names.most, Math.max(0, ...lines.map((l) => l.name.length)) * LAYOUT.char) + LAYOUT.nameGap;
  const gaps = Math.max(1, data.length - 1);
  const step = Math.max(LAYOUT.step.least, (measured - left - room - LAYOUT.right) / gaps);
  const plot = {x: left, y: LAYOUT.headroom, width: gaps * step, height};
  const px = (i: number) => plot.x + i * step;

  // In the order the series were given, so a new ranking doesn't swap their channels.
  const targets = new Array<number>(lines.length * data.length).fill(0);
  for (const l of lines) l.values.forEach((v, i) => (targets[l.order * data.length + i] = (base - vy(Math.max(0, v ?? 0))) / height));
  const now = useTravel(targets, {config: DATA_TRAVEL});
  const drawn = lines.map((l) => {
    const points = l.values.map((v, i) => (v === null ? null : ([px(i), base - Math.max(0, now[l.order * data.length + i] ?? 0) * height] as const)));
    const runs: (readonly [number, number])[][] = [];
    points.forEach((p, i) => {
      if (!p) return;
      if (i && points[i - 1]) runs[runs.length - 1].push(p);
      else runs.push([p]);
    });
    return {...l, points, runs: runs.map((run) => ({points: run, line: run.map(([a, b], i) => `${i ? 'L' : 'M'}${f(a)} ${f(b)}`).join('')}))};
  });

  // Names sit at the end of their lines, pushed apart where lines end close together.
  const nameAt = drawn.map((l) => l.points[l.end]?.[1] ?? base);
  const order = nameAt.map((_, i) => i).sort((a, b) => nameAt[a] - nameAt[b]);
  order.forEach((l, k) => {
    if (k) nameAt[l] = Math.max(nameAt[l], nameAt[order[k - 1]] + LAYOUT.nameHeight);
  });
  for (let k = order.length - 1, floor = base; k >= 0; k--, floor -= LAYOUT.nameHeight) nameAt[order[k]] = Math.min(nameAt[order[k]], floor);

  const kind = material?.name ?? 'dither';
  const square = kind === 'pixel' || kind === 'solid';
  const shown = active ?? selected;
  const at = shown === null ? null : {line: shown % count, i: Math.floor(shown / count)};
  const read_ = at ? drawn[at.line] : drawn[0];
  const value = read_ ? (at ? read_.values[at.i] : (read_.values[read_.end] ?? null)) : null;
  const where = at ? names[at.i] : read_ ? (names[read_.end] ?? '') : '';
  const decimals = decimalsOf(known);
  const labels = data.map((d, i) => (tickLabel ? tickLabel(d, i) : names[i]));
  const every = labelEvery(Math.max(1, ...labels.map((l) => l.length)), step);
  const width = plot.x + plot.width + room + LAYOUT.right;
  const fits = Math.floor((room - LAYOUT.nameGap) / LAYOUT.char + 0.01);

  const nearest = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const my = e.clientY - r.top;
    const i = Math.max(0, Math.min(data.length - 1, Math.round((e.clientX - r.left - plot.x) / step)));
    let best: number | null = null;
    let far = Infinity;
    // Past the end of the lines the pointer is on the names.
    const onNames = e.clientX - r.left > plot.x + plot.width + 4;
    drawn.forEach((l, k) => {
      const p = l.points[i];
      if (!p) return;
      const d = Math.abs((onNames ? nameAt[k] : p[1]) - my);
      if (d < far) [best, far] = [i * count + k, d];
    });
    return best;
  };
  const marker = ([cx, cy]: readonly [number, number], fill: string, r = 4) => {
    const edge = {fill, stroke: 'var(--page-ground, Canvas)', strokeWidth: 1.5};
    return square ? <rect x={Math.round(cx - r)} y={Math.round(cy - r)} width={2 * r} height={2 * r} {...edge} /> : <circle cx={f(cx)} cy={f(cy)} r={r + 0.5} {...edge} />;
  };
  const reading = at ? drawn[at.line] : null;
  // The line being read is drawn last, over the others.
  const stacked = drawn.map((_, k) => k).sort((a, b) => Number(a === at?.line) - Number(b === at?.line));

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="multiline"
      material={kind}
      state={{
        id,
        look,
        title,
        caption,
        format,
        reading: {value, decimals, digits: String(Math.floor(Math.max(0, ...known))).length + decimals, label: read_ ? `${read_.name}, ${where}` : ''},
        keys: 'Use left and right arrow keys to move along a line, up and down to change line, Enter to select.',
        live: active === null || !at ? '' : `${drawn[at.line].name}, ${names[at.i]}: ${withUnit(drawn[at.line].values[at.i])}${selected === active ? ', selected' : ''}`,
        height: base + LAYOUT.labelHeight,
        loading,
        nothing: known.length ? null : empty,
        plotProps,
        plot: ({grid, axes, children}) => (
          <div ref={box}>
            <svg width={width} height={base + LAYOUT.labelHeight} aria-hidden onPointerMove={(e) => point(nearest(e))} onPointerLeave={() => point(null)} onClick={() => active !== null && toggle(active)}>
              <rect width={width} height={base + LAYOUT.labelHeight} fill="transparent" />
              <g shapeRendering="crispEdges">
                <YGrid scale={vy} x={axis - 4} width={plot.x + plot.width - axis + 4} grid={grid} axes={axes} say={say} />
              </g>
              {axes &&
                labels.map((label, i) =>
                  i % every ? null : (
                    <g key={i} data-active={at?.i === i || undefined}>
                      <text x={px(i)} y={base + 16} textAnchor="middle" className="dc-label">
                        {label}
                      </text>
                    </g>
                  ),
                )}
              {/* The dots lie behind every line, so no line is hidden by them. */}
              {reading?.runs.map((run, k) => (
                kind === 'gooey' ? (
                  run.points.length > 1 && <JellyArea key={k} id={`${id}-${k}`} points={run.points} base={base} ramp={reading.ramp} touch={shown} />
                ) : (
                  <Area key={k} id={`${id}-${k}`} plot={plot} ramp={reading.ramp} signal={reading.ramp} material={kind} variant="halftone" points={run.points} area="" line="" base={base} step={step} active={null} selected={null} domain={vy.domain[1]} src="" other="" />
                )
              ))}
              {at && drawn[at.line].points[at.i] && <path d={`M${f(px(at.i))} ${plot.y}V${base}`} stroke="currentColor" strokeDasharray="2 3" opacity={0.5} />}
              {stacked.map((k) => {
                const l = drawn[k];
                const on = at?.line === k;
                const end = l.points[l.end];
                return (
                  <g key={l.key} className="dc-mark" data-dc-mark data-active={on || undefined} data-dimmed={(at !== null && !on) || undefined}>
                    {l.runs.map((run, r) => (
                      <path key={r} d={run.points.length > 1 ? run.line : `M${f(run.points[0][0] - 4)} ${f(run.points[0][1])}h8`} fill="none" stroke={l.ramp.rise[2]} strokeWidth={on ? 2 : 1.75} strokeLinejoin="round" />
                    ))}
                    {end && marker(end, l.ramp.rise[2], 3)}
                    <text x={plot.x + plot.width + LAYOUT.nameGap} y={f(nameAt[k] + 3.5)} className="dc-label dc-line-name" style={{fill: l.ramp.rise[2]}}>
                      {l.name.length > fits ? `${l.name.slice(0, Math.max(1, fits - 1))}…` : l.name}
                    </text>
                  </g>
                );
              })}
              {selected !== null && drawn[selected % count].points[Math.floor(selected / count)] && marker(drawn[selected % count].points[Math.floor(selected / count)]!, signal.rise[2])}
              {active !== null && at && drawn[at.line].points[at.i] && (
                <g pointerEvents="none">
                  {marker(drawn[at.line].points[at.i]!, (selected === active ? signal : drawn[at.line].ramp).rise[2])}
                  <text x={f(px(at.i))} y={f(drawn[at.line].points[at.i]![1] - 11)} textAnchor="middle" className="dc-marker-value">
                    {say(drawn[at.line].values[at.i])}
                  </text>
                </g>
              )}
              <PlotScaleProvider value={{scale: vy, along: 'up', box: plot, signal}}>{children}</PlotScaleProvider>
            </svg>
          </div>
        ),
      }}
    />
  );
}

/** One line for each series, named at its end. The one being read has dots under it. */
export const MultiLineChart = /* @__PURE__ */ forwardRef(function MultiLineChart<T>(props: MultiLineChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <MultiLine {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as unknown as <T>(props: MultiLineChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
