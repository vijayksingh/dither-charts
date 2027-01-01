import {forwardRef, useEffect, useRef, useState, useSyncExternalStore, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, labelEvery, read, type Accessor, type Amount, type Label} from '../accessor';
import {axisRoom, ChartRoot, PlotScaleProvider, useChartId, useRamps, useSelection, writer, YGrid, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {currentTick} from '../clock';
import {EASE} from '../engine/motion';
import {MotionModeContext, useMotionMode} from '../engine/motion-mode';
import {createTravel, useTravel, type TravelConfig} from '../engine/travel';
import {defsPrefix, useMissingDefs} from '../material/defs';
import {ditherLine} from '../material/dither';
import {usePaint} from '../material/paint';
import {solidLine} from '../material/solid';
import {REST_STATE, type Mark, type PaintContext} from '../material/types';
import {linearScale} from '../scales';
import {useWidth} from '../use-width';
import {Area, lookOf, lowSunrise, PlotGhost, uprightBlock, usePicture, type ChartVariant, type Picture} from './looks';

/* ─────────────────────────────────────────────────────────
 * LINE CHART (demo/prototypes/line.html, owner's pick)
 *
 * One series: the area under a line. The line is the value edge; the area
 * is the same quantity seen as volume, never a second series. A missing
 * value breaks the line: it is a gap, not a zero.
 *
 * Hover / keys pick a point. A square marker sits on the value and a crisp
 * label states it; the marker GLIDES between points (GLIDE, smooth-out, no
 * overshoot). First appearance places without travel; reduced motion jumps.
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {
  step: {least: 4},
  labelHeight: 22,
  headroom: 22,   // room for the value label above the highest point
  inset: 6,       // px between the axis and the first point
  right: 16,
  marker: 3,      // cells: the marker's square
};
const PITCH = 2;

/** The marker's glide: hover-in timing, no stagger, never overshooting the point. */
// A pure call, not a bare literal: it reads another module's tokens, which would keep it in every bundle.
const GLIDE: TravelConfig = /* @__PURE__ */ (() => ({grow: {duration: 150, ease: EASE.smooth}, shrink: {duration: 150, ease: EASE.smooth}, stagger: false}))();

export interface LineChartProps<T> extends ChartProps<T>, SelectionProps<T> {
  /** Each point's name. Names are the selection's keys, so they should be unique. */
  x: Accessor<T, Label>;
  /** Each point's value. */
  y: Accessor<T, Amount>;
  /** A short name for the axis. The full one is still read out. */
  tickLabel?: (datum: T, index: number) => string;
  /** How the area is drawn. `counted` suits whole numbers; `shaded` is the plain material. */
  variant?: ChartVariant;
  /** The picture behind a `window`: brightness 0..1 at (u, v), both 0..1 from the top left. Define it outside your component. */
  picture?: Picture;
  /** The plot's height in px. */
  height?: number;
  /** The least the value axis reaches. */
  max?: number;
}

/** Glides a point to `to`; appears in place when it was hidden. */
function useGlide(to: readonly [number, number] | null, reduced: boolean) {
  const travel = useRef(createTravel(GLIDE)).current;
  const shown = useRef(false);
  const key = to ? `${to[0]},${to[1]}` : '';
  useEffect(() => {
    if (!to) {
      shown.current = false;
      return;
    }
    travel.set(to, {cut: !shown.current || reduced});
    shown.current = true;
    // `key` stands for the target point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reduced, travel]);
  useSyncExternalStore(travel.subscribe, travel.version, travel.version);
  const at = travel.x;
  return to && at.length === 2 && shown.current ? ([at[0], at[1]] as const) : to;
}

function Line<T>({data, x, y, title, caption, unit = '', format, locale = 'en-GB', tickLabel, variant: asked = 'halftone', picture = lowSunrise, height = 200, max = 0, material = ditherLine, palette = 'tide', selectedPalette, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: LineChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look_] = useOnLight(appearance);
  const reduced = useMotionMode() === 'reduced';
  const [ramp, signal] = useRamps(onLight, palette, selectedPalette);
  const ownDefs = useMissingDefs(material, [ramp, signal], PITCH);
  const [box, measured] = useWidth<HTMLDivElement>(472);
  const [pointer, setPointer] = useState<{x: number; y: number} | null>(null);

  const names = data.map((d, i) => String(read(x, d, i)));
  const values = data.map((d, i) => amount(y, d, i));
  const {active, focused, found: selected, point, toggle, plotProps} = useSelection({data, keys: names, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const {say, withUnit} = writer(format, locale, unit);

  const base = LAYOUT.headroom + height;
  const vy = linearScale([0, Math.max(max, ...values.map((v) => v ?? 0))], [base, LAYOUT.headroom], {count: height < 140 ? 2 : 3});
  const axis = axisRoom(vy, say);
  const left = axis + LAYOUT.inset;
  const gaps = Math.max(1, data.length - 1);
  const step = Math.max(LAYOUT.step.least, (measured - left - LAYOUT.right) / gaps);
  const plot = {x: left, y: LAYOUT.headroom, width: gaps * step, height};
  const px = (i: number) => plot.x + i * step;
  const targets = values.map((v) => vy(Math.max(0, v ?? 0)));

  // Each point's height travels, as a share of the plot; the line and area are rebuilt from them every frame.
  const shares = useTravel(targets.map((t) => (base - t) / height), {config: material.motion.travel});
  const pts = values.map((_, i) => [px(i), base - Math.max(0, shares[i] ?? (base - targets[i]) / height) * height] as const);
  // Runs of points with no gap between them. A point alone gets a short line, so it can be seen.
  const runs: {from: number; points: (readonly [number, number])[]; line: string; area: string}[] = [];
  values.forEach((v, i) => {
    if (v === null) return;
    const last = runs[runs.length - 1];
    if (last && last.from + last.points.length === i) last.points.push(pts[i]);
    else runs.push({from: i, points: [pts[i]], line: '', area: ''});
  });
  for (const run of runs) {
    if (run.points.length === 1) {
      const [cx, cy] = run.points[0];
      const half = Math.min(8, step / 3);
      run.points = [[cx - half, cy], [cx + half, cy]];
    }
    run.line = run.points.map(([a, b], i) => `${i ? 'L' : 'M'}${a} ${b}`).join('');
    run.area = `${run.line}L${run.points[run.points.length - 1][0]} ${base}L${run.points[0][0]} ${base}Z`;
  }
  const alone = (run: (typeof runs)[number]) => run.points[1][0] - run.points[0][0] < step - 0.01;
  /** A datum's place in one run; null when it is in another. */
  const within = (run: (typeof runs)[number], i: number | null) => (i === null || i < run.from || i >= run.from + (alone(run) ? 1 : run.points.length) ? null : i - run.from);

  const variant = lookOf(asked, material.name);
  const shaded = variant === 'shaded';
  const marks = (shaded ? runs : []).flatMap((run, k): Mark[] => {
    const top = Math.min(...run.points.map((p) => p[1]));
    const x0 = run.points[0][0];
    const bounds = {x: x0, y: top, width: run.points[run.points.length - 1][0] - x0, height: base - top, base, index: 0, series: 'y', value: 0, points: run.points, edges: run.points.map((_, i) => targets[run.from + i] ?? targets[run.from])};
    return [
      {...bounds, id: `${id}-area-${k}`, kind: 'area', path: run.area},
      {...bounds, id: `${id}-stroke-${k}`, kind: 'stroke', path: run.line},
    ];
  });
  // Materials draw attention within one run; a line with gaps gets it from the marker alone.
  const whole = runs.length === 1 && runs[0].from === 0;
  const ctx: Omit<PaintContext, 'dt'> = {id, pitch: PITCH, ramp, signal, defs: (r) => defsPrefix(material, r, PITCH), plot, tick: currentTick(), reduced, pointer: pointer ?? (!whole && active !== null && pts[active] ? {x: pts[active][0], y: pts[active][1]} : null), cursor: whole ? {active, selected, focused} : {active: null, selected: null, focused: false}};
  const painted = usePaint(material, marks, marks.map(() => REST_STATE), ctx, solidLine);
  const windowed = variant === 'window';
  const own = usePicture(windowed, onLight, picture, ramp, material.name, Math.round(plot.width), plot.height);
  const other = usePicture(windowed && selected !== null, onLight, picture, signal, material.name, Math.round(plot.width), plot.height);
  const domain = vy.domain[1];
  const block = variant === 'counted' ? uprightBlock(domain, plot.height) : 1;

  const known = values.filter((v): v is number => v !== null);
  const total = known.reduce((a, v) => a + v, 0);
  const shown = active ?? selected;
  const decimals = decimalsOf(values);
  const labels = data.map((d, i) => (tickLabel ? tickLabel(d, i) : names[i]));
  const every = labelEvery(Math.max(1, ...labels.map((l) => l.length)), step);
  const width = plot.x + plot.width + LAYOUT.right;
  const size = LAYOUT.marker * PITCH;

  // The marker glides to the active point; its label clears the points either side.
  const marked = active !== null && values[active] !== null ? active : null;
  const glide = useGlide(marked === null ? null : pts[marked], reduced);
  const labelY = marked === null ? 0 : Math.min(...[marked - 1, marked, marked + 1].filter((i) => i >= 0 && i < pts.length).map((i) => pts[i][1])) - 10;
  const square = (cx: number, cy: number, fill: string) => material.name === 'gooey' ? <circle cx={cx} cy={cy} r={size / 2 + 1} fill={fill} stroke="var(--page-ground, Canvas)" strokeWidth={PITCH} shapeRendering="auto" /> : (
    <>
      <rect x={Math.round(cx - size / 2) - PITCH} y={Math.round(cy - size / 2) - PITCH} width={size + 2 * PITCH} height={size + 2 * PITCH} fill="var(--page-ground, Canvas)" />
      <rect x={Math.round(cx - size / 2)} y={Math.round(cy - size / 2)} width={size} height={size} fill={fill} />
    </>
  );

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="line"
      variant={variant}
      material={material.name}
      state={{
        id,
        look: look_,
        title,
        caption,
        format,
        reading: {value: shown === null ? total : values[shown], decimals, digits: String(Math.floor(shown === null ? total : Math.max(0, ...known))).length + decimals, label: shown === null ? `total ${unit}`.trim() : names[shown]},
        keys: 'Use left and right arrow keys to move between points, Enter to select.',
        live: active === null ? '' : `${names[active]}: ${withUnit(values[active])}${selected === active ? ', selected' : ''}`,
        note: block > 1 ? `1 layer = ${block} ${unit}`.trim() : undefined,
        height: base + LAYOUT.labelHeight,
        loading,
        nothing: known.length ? null : empty,
        plotProps,
        plot: ({grid, axes, children}) => (
          <div ref={box}>
            <svg
              width={width}
              height={base + LAYOUT.labelHeight}
              shapeRendering="crispEdges"
              aria-hidden
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setPointer({x: e.clientX - r.left, y: e.clientY - r.top});
              }}
              onPointerLeave={() => setPointer(null)}
            >
              {shaded && ownDefs}
              {windowed && <PlotGhost id={id} plot={plot} ramp={ramp} signal={signal} material={material.name} src={own} />}
              <YGrid scale={vy} x={axis - 4} width={width - axis + 4 - LAYOUT.right / 2} grid={grid} axes={axes} say={say} />
              <g shapeRendering="auto">{painted}</g>
              {!shaded &&
                runs.map((run) => (
                  <Area key={run.from} id={`${id}-${run.from}`} plot={plot} ramp={ramp} signal={signal} material={material.name} variant={variant} points={run.points} area={run.area} line={run.line} base={base} step={step} active={within(run, active)} selected={within(run, selected)} domain={domain} src={own} other={other} />
                ))}
              {pts.map(([cx], i) => (
                <g key={i} data-dc-mark data-active={active === i || undefined} data-selected={selected === i || undefined}>
                  <rect x={cx - step / 2} y={0} width={step} height={base + LAYOUT.labelHeight} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />
                  {axes && i % every === 0 && (
                    <text x={cx} y={base + 15} textAnchor="middle" className="dc-label">
                      {labels[i]}
                    </text>
                  )}
                </g>
              ))}
              <PlotScaleProvider value={{scale: vy, along: 'up', box: plot, signal}}>{children}</PlotScaleProvider>
              {selected !== null && selected !== active && values[selected] !== null && square(pts[selected][0], pts[selected][1], signal.rise[2])}
              {glide && marked !== null && (
                <g pointerEvents="none" data-dc-marker>
                  {square(glide[0], glide[1], (selected === marked ? signal : ramp).rise[2])}
                  <text x={glide[0]} y={labelY} textAnchor="middle" className="dc-marker-value">
                    {say(values[marked])}
                  </text>
                </g>
              )}
            </svg>
          </div>
        ),
      }}
    />
  );
}

/** One series, with the area under it drawn. */
export const LineChart = /* @__PURE__ */ forwardRef(function LineChart<T>(props: LineChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Line {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as <T>(props: LineChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
