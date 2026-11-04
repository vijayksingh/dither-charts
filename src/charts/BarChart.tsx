import {useId, useMemo, useState} from 'react';
import {useCursor} from '../behaviour/cursor';
import {currentTick} from '../clock';
import {usePaint} from '../material/paint';
import {Frame, YGrid} from '../chrome/Frame';
import {useTravel} from '../engine/travel';
import {MotionModeContext, useMotionMode, type MotionMode} from '../engine/motion-mode';
import {bandScale, linearScale} from '../scales';
import {ditherBars} from '../material/dither';
import {solidBars} from '../material/solid';
import {useMissingDefs, defsPrefix} from '../material/defs';
import {ramp as rampOf, SIGNAL} from '../material/ramp';
import {REST_STATE, type Mark, type MarkState, type Material, type PaintContext} from '../material/types';
import type {PaletteName} from '../palettes';

/* Layout, in CSS px. */
const LAYOUT = {
  barWidth: 24,
  gap: 12,
  plotHeight: 200,
  axisWidth: 28,
  labelHeight: 22,
  headroom: 14, // above the plot, for caps and their extrusion
};

export interface BarChartProps<T> {
  data: readonly T[];
  /** Category key: the day, month, or name of each bar. */
  x: keyof T;
  /** Value key. */
  y: keyof T;
  title: string;
  caption?: string;
  /** Unit in announcements: "48 lessons". */
  unit?: string;
  /** Short axis label for a datum; defaults to the category. */
  tickLabel?: (datum: T, index: number) => string;
  material?: Material<any>;
  palette?: PaletteName;
  pitch?: number;
  /** Controlled selection by index. */
  selected?: number | null;
  defaultSelected?: number | null;
  onSelectedChange?: (index: number | null) => void;
  motion?: MotionMode;
}

export function BarChart<T>(props: BarChartProps<T>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Bars {...props} />
    </MotionModeContext.Provider>
  );
}

function Bars<T>({data, x, y, title, caption, unit = '', tickLabel, material = ditherBars, palette = 'tide', pitch = 2, selected: selectedProp, defaultSelected = null, onSelectedChange}: BarChartProps<T>) {
  const id = 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useMotionMode() === 'reduced';
  const ramp = useMemo(() => rampOf(palette), [palette]);
  const signal = useMemo(() => rampOf(SIGNAL[palette]), [palette]);
  const ownDefs = useMissingDefs(material, [ramp, signal], pitch);

  const {active, focused, selected, point, toggle, plotProps} = useCursor({data, selected: selectedProp, defaultSelected, onSelectedChange});
  // Where the pointer is over the plot, for materials that respond to it (pixel light).
  const [pointer, setPointer] = useState<{x: number; y: number} | null>(null);

  // Scales and target geometry.
  const {barWidth, gap, plotHeight, axisWidth, labelHeight, headroom} = LAYOUT;
  const values = data.map((d) => Number(d[y]));
  const plot = {x: axisWidth + 4, y: headroom, width: data.length * barWidth + Math.max(0, data.length - 1) * gap, height: plotHeight};
  const base = plot.y + plot.height;
  const vy = linearScale([0, Math.max(0, ...values)], [base, plot.y]);
  const band = bandScale(data.length, [plot.x, plot.x + plot.width], gap / (barWidth + gap));
  const targets = values.map((v) => base - vy(v));

  // Travel: one store for every bar, one commit per frame.
  const heights = useTravel(targets, {config: material.motion.travel});

  function markAt(i: number, h: number): Mark {
    return {id: `${id}-${i}`, kind: 'column', index: i, series: String(y), x: band(i), y: base - h, width: band.bandwidth, height: h, base, value: values[i], edge: base - targets[i]};
  }

  const ctx: Omit<PaintContext, 'dt'> = {
    id,
    pitch,
    ramp,
    signal,
    defs: (r) => defsPrefix(material, r, pitch),
    plot,
    tick: currentTick(),
    reduced,
    pointer,
  };

  const marks = data.map((_, i) => markAt(i, Math.max(0, heights[i] ?? targets[i])));
  const states = marks.map((_, i): MarkState => ({...REST_STATE, active: active === i, focused: focused && active === i, selected: selected === i}));
  const painted = usePaint(material, marks, states, ctx, solidBars);

  const width = plot.x + plot.width + 12;
  const total = values.reduce((a, v) => a + v, 0);
  const shown = active ?? selected;
  const name = (i: number) => String(data[i][x]);
  const short = (i: number) => (tickLabel ? tickLabel(data[i], i) : name(i));

  return (
    <Frame
      title={title}
      caption={caption}
      material={material.name}
      kind="bar"
      readout={{value: shown === null ? total : values[shown], digits: shown === null ? 3 : 2, label: shown === null ? `total ${unit}`.trim() : name(shown)}}
      plotProps={plotProps}
      keys="Use arrow keys to move between bars, Enter to select."
      live={active !== null ? `${name(active)}: ${values[active]} ${unit}${selected === active ? ', selected' : ''}`.replace(/ ,/, ',') : ''}
    >
        <svg
          width={width}
          height={base + labelHeight}
          shapeRendering="crispEdges"
          aria-hidden
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setPointer({x: e.clientX - r.left, y: e.clientY - r.top});
          }}
          onPointerLeave={() => setPointer(null)}
        >
          {ownDefs}
          <YGrid scale={vy} x={axisWidth} width={width - axisWidth} />
          {painted}
          {marks.map((mark, i) => (
            <g key={mark.id} data-dc-mark data-active={states[i].active || undefined} data-selected={states[i].selected || undefined}>
              <rect
                x={mark.x - gap / 2}
                y={plot.y - headroom}
                width={mark.width + gap}
                height={plot.height + headroom + labelHeight}
                fill="transparent"
                onPointerEnter={() => point(i)}
                onClick={() => toggle(i)}
              />
              <text x={mark.x + mark.width / 2} y={base + 15} textAnchor="middle" className="bar-day">
                {short(i)}
              </text>
            </g>
          ))}
        </svg>
    </Frame>
  );
}
