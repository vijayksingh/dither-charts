import {forwardRef, useState, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, labelEvery, read, type Accessor, type Amount, type Label} from '../accessor';
import {axisRoom, ChartRoot, PlotScaleProvider, useChartId, useRamps, useSelection, writer, YGrid, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {currentTick} from '../clock';
import {MOTION} from '../engine/motion';
import {MotionModeContext, useMotionMode} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {defsPrefix, useMissingDefs} from '../material/defs';
import {ditherBars} from '../material/dither';
import {usePaint} from '../material/paint';
import {solidBars} from '../material/solid';
import {REST_STATE, type Mark, type MarkState, type PaintContext} from '../material/types';
import {linearScale} from '../scales';
import {useWidth} from '../use-width';
import {lowSunrise, MeltDefs, PlotGhost, Upright, uprightBlock, usePicture, type ChartVariant, type Picture} from './looks';

/* Layout, in CSS px. Bars share the width there is; past `least` the plot scrolls. */
const LAYOUT = {
  fill: 0.67,       // a bar's share of its step
  bar: {least: 6, most: 48},
  step: {least: 12},
  labelHeight: 22,
  headroom: 14,     // above the plot, for caps and their extrusion
  right: 12,
};
const PITCH = 2;
const HOVER = /* @__PURE__ */ (() => ({grow: MOTION.hoverIn, shrink: MOTION.hoverIn, stagger: false}))();

export interface BarChartProps<T> extends ChartProps<T>, SelectionProps<T> {
  /** Each bar's name. Names are the selection's keys, so they should be unique. */
  x: Accessor<T, Label>;
  /** Each bar's value. */
  y: Accessor<T, Amount>;
  /** A short name for the axis. The full one is still read out. */
  tickLabel?: (datum: T, index: number) => string;
  /** How values are drawn. `counted` suits whole numbers; `shaded` is the plain material. */
  variant?: ChartVariant;
  /** The picture behind a `window`: brightness 0..1 at (u, v), both 0..1 from the top left. Define it outside your component. */
  picture?: Picture;
  /** The plot's height in px. */
  height?: number;
  /** The least the value axis reaches. */
  max?: number;
}

function Bars<T>({data, x, y, title, caption, unit = '', format, locale = 'en-GB', tickLabel, variant = 'halftone', picture = lowSunrise, height = 200, max = 0, material = ditherBars, palette = 'tide', selectedPalette, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: BarChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look_] = useOnLight(appearance);
  const reduced = useMotionMode() === 'reduced';
  const [ramp, signal] = useRamps(onLight, palette, selectedPalette);
  const ownDefs = useMissingDefs(material, [ramp, signal], PITCH);
  const [box, measured] = useWidth<HTMLDivElement>(536);
  // Where the pointer is over the plot, for materials that respond to it (pixel light).
  const [pointer, setPointer] = useState<{x: number; y: number} | null>(null);

  const names = data.map((d, i) => String(read(x, d, i)));
  const values = data.map((d, i) => amount(y, d, i));
  const {active, focused, found: selected, point, toggle, plotProps} = useSelection({data, keys: names, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const {say, withUnit} = writer(format, locale, unit);

  // Geometry: whole-pixel steps, and bars that are whole cells of what draws them.
  const count = Math.max(1, data.length);
  const vy = linearScale([0, Math.max(max, ...values.map((v) => v ?? 0))], [LAYOUT.headroom + height, LAYOUT.headroom], {count: height < 140 ? 2 : 3});
  const left = axisRoom(vy, say);
  const step = Math.max(LAYOUT.step.least, Math.floor((measured - left - LAYOUT.right) / count));
  const cell = material.name === 'pixel' ? 8 : 6;
  const barWidth = Math.min(LAYOUT.bar.most, Math.max(LAYOUT.bar.least, Math.floor((step * LAYOUT.fill) / cell) * cell));
  const plot = {x: left, y: LAYOUT.headroom, width: count * step, height};
  const base = plot.y + plot.height;
  const targets = values.map((v) => base - vy(Math.max(0, v ?? 0)));
  const xOf = (i: number) => plot.x + i * step + Math.round((step - barWidth) / 2);

  // Travel: one store for every bar, one commit per frame. A change of height is not a change of data.
  const shares = useTravel(targets.map((t) => t / height), {config: material.motion.travel});
  const marks = data.map((_, i): Mark => {
    const h = Math.max(0, shares[i] ?? targets[i] / height) * height;
    return {id: `${id}-${i}`, kind: 'column', index: i, series: 'y', x: xOf(i), y: base - h, width: barWidth, height: h, base, value: values[i] ?? 0, edge: base - targets[i]};
  });
  const states = marks.map((_, i): MarkState => ({...REST_STATE, active: active === i, focused: focused && active === i, selected: selected === i}));
  const ctx: Omit<PaintContext, 'dt'> = {id, pitch: PITCH, ramp, signal, defs: (r) => defsPrefix(material, r, PITCH), plot, tick: currentTick(), reduced, pointer};
  const shaded = variant === 'shaded';
  const painted = usePaint(material, shaded ? marks : [], shaded ? states : [], ctx, solidBars);
  const lifts = useTravel(marks.map((_, i) => (active === i ? 1 : 0)), {config: HOVER});
  const windowed = variant === 'window';
  const own = usePicture(windowed, onLight, picture, ramp, material.name, plot.width, plot.height);
  const other = usePicture(windowed && selected !== null, onLight, picture, signal, material.name, plot.width, plot.height);
  const look = {id, plot, ramp, signal, material: material.name};
  const domain = vy.domain[1];
  const block = variant === 'counted' ? uprightBlock(domain, plot.height) : 1;

  const known = values.filter((v): v is number => v !== null);
  const total = known.reduce((a, v) => a + v, 0);
  const shown = active ?? selected;
  const decimals = decimalsOf(values);
  const reading = shown === null ? total : values[shown];
  const labels = data.map((d, i) => (tickLabel ? tickLabel(d, i) : names[i]));
  const every = labelEvery(Math.max(1, ...labels.map((l) => l.length)), step);
  const width = plot.x + plot.width + LAYOUT.right;

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="bar"
      variant={variant}
      material={material.name}
      state={{
        id,
        look: look_,
        title,
        caption,
        format,
        reading: {value: reading, decimals, digits: String(Math.floor(shown === null ? total : Math.max(0, ...known))).length + decimals, label: shown === null ? `total ${unit}`.trim() : names[shown]},
        keys: 'Use left and right arrow keys to move between bars, Enter to select.',
        live: active === null ? '' : `${names[active]}: ${withUnit(values[active])}${selected === active ? ', selected' : ''}`,
        note: block > 1 ? `1 block = ${block} ${unit}`.trim() : undefined,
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
              {variant === 'halftone' && material.name === 'gooey' && <MeltDefs id={id} long={plot.height} />}
              {windowed && <PlotGhost {...look} src={own} columns={marks} />}
              <YGrid scale={vy} x={left - 4} width={plot.width + 4} grid={grid} axes={axes} say={say} />
              {painted}
              {!shaded &&
                marks.map((mark, i) => (
                  <g key={mark.id} className="dc-mark" data-dimmed={(active !== null && active !== i) || undefined}>
                    <Upright {...look} variant={variant} row={{mark, state: states[i], lift: Math.max(0, lifts[i] ?? 0)}} domain={domain} src={selected === i ? other : own} />
                  </g>
                ))}
              {marks.map((mark, i) => (
                <g key={mark.id} data-dc-mark data-active={states[i].active || undefined} data-selected={states[i].selected || undefined}>
                  <rect x={plot.x + i * step} y={0} width={step} height={base + LAYOUT.labelHeight} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />
                  {axes && i % every === 0 && (
                    <text x={mark.x + mark.width / 2} y={base + 15} textAnchor="middle" className="dc-label">
                      {labels[i]}
                    </text>
                  )}
                </g>
              ))}
              <PlotScaleProvider value={{scale: vy, along: 'up', box: plot, signal}}>{children}</PlotScaleProvider>
            </svg>
          </div>
        ),
      }}
    />
  );
}

/** One bar for each value. */
export const BarChart = /* @__PURE__ */ forwardRef(function BarChart<T>(props: BarChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Bars {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as <T>(props: BarChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
