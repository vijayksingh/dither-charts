import {useId, useMemo} from 'react';
import {currentTick} from '../clock';
import {useCursor} from '../behaviour/cursor';
import {Frame, YGrid} from '../chrome/Frame';
import {useTravel} from '../engine/travel';
import {MotionModeContext, useMotionMode, type MotionMode} from '../engine/motion-mode';
import {linearScale} from '../scales';
import {dither} from '../material/dither';
import {useMissingDefs, defsPrefix} from '../material/defs';
import {usePaint} from '../material/paint';
import {ramp as rampOf, SIGNAL} from '../material/ramp';
import {REST_STATE, type Mark, type Material, type PaintContext} from '../material/types';
import type {PaletteName} from '../palettes';

/* Layout, in CSS px. */
const LAYOUT = {
  step: 36,       // px between points
  plotHeight: 200,
  axisWidth: 28,
  labelHeight: 22,
  headroom: 14,
  marker: 3,      // cells: the active point's square
};

export interface LineChartProps<T> {
  data: readonly T[];
  x: keyof T;
  y: keyof T;
  title: string;
  caption?: string;
  unit?: string;
  tickLabel?: (datum: T, index: number) => string;
  material?: Material<any>;
  palette?: PaletteName;
  pitch?: number;
  selected?: number | null;
  defaultSelected?: number | null;
  onSelectedChange?: (index: number | null) => void;
  motion?: MotionMode;
}

export function LineChart<T>(props: LineChartProps<T>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Line {...props} />
    </MotionModeContext.Provider>
  );
}

function Line<T>({data, x, y, title, caption, unit = '', tickLabel, material = dither, palette = 'tide', pitch = 2, selected: selectedProp, defaultSelected = null, onSelectedChange}: LineChartProps<T>) {
  const id = 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useMotionMode() === 'reduced';
  const ramp = useMemo(() => rampOf(palette), [palette]);
  const signal = useMemo(() => rampOf(SIGNAL[palette]), [palette]);
  const ownDefs = useMissingDefs(material, [ramp, signal], pitch);
  const {active, focused, selected, point, toggle, plotProps} = useCursor({data, selected: selectedProp, defaultSelected, onSelectedChange});

  const {step, plotHeight, axisWidth, labelHeight, headroom, marker} = LAYOUT;
  const values = data.map((d) => Number(d[y]));
  const plot = {x: axisWidth + 8, y: headroom, width: Math.max(0, data.length - 1) * step, height: plotHeight};
  const base = plot.y + plot.height;
  const vy = linearScale([0, Math.max(0, ...values)], [base, plot.y]);
  const px = (i: number) => plot.x + i * step;

  // Each point's y travels; the line and area are rebuilt from them every frame.
  // y grows upward: a smaller y is a rising value.
  const ys = useTravel(values.map((v) => vy(v)), {config: material.motion.travel, enter: base, rising: (a, b) => b < a});
  const pts = values.map((_, i) => [px(i), Math.min(base, ys[i] ?? vy(values[i]))] as const);
  const line = pts.map(([px_, py], i) => `${i ? 'L' : 'M'}${px_} ${py}`).join('');
  const area = `${line}L${px(data.length - 1)} ${base}L${plot.x} ${base}Z`;
  const top = Math.min(...pts.map((p) => p[1]));
  const bounds = {x: plot.x, y: top, width: plot.width, height: base - top, base, index: 0, series: String(y), value: 0};
  const marks: Mark[] = [
    {...bounds, id: `${id}-area`, kind: 'area', path: area},
    {...bounds, id: `${id}-stroke`, kind: 'stroke', path: line},
  ];
  const states = marks.map(() => REST_STATE);

  const ctx: Omit<PaintContext, 'dt'> = {id, pitch, ramp, signal, defs: (r) => defsPrefix(material, r, pitch), plot, tick: currentTick(), reduced};
  const painted = usePaint(material, marks, states, ctx);

  const width = plot.x + plot.width + 16;
  const total = values.reduce((a, v) => a + v, 0);
  const shown = active ?? selected;
  const name = (i: number) => String(data[i][x]);
  const short = (i: number) => (tickLabel ? tickLabel(data[i], i) : name(i));
  const size = marker * pitch;

  return (
    <Frame
      title={title}
      caption={caption}
      material={material.name}
      kind="line"
      readout={{value: shown === null ? total : values[shown], digits: shown === null ? 3 : 2, label: shown === null ? `total ${unit}`.trim() : name(shown)}}
      plotProps={plotProps}
      keys="Use arrow keys to move between points, Enter to select."
      live={active !== null ? `${name(active)}: ${values[active]} ${unit}${selected === active ? ', selected' : ''}`.replace(/ ,/, ',') : ''}
    >
      <svg width={width} height={base + labelHeight} shapeRendering="crispEdges" aria-hidden>
        {ownDefs}
        <YGrid scale={vy} x={axisWidth} width={width - axisWidth} />
        <g shapeRendering="auto">{painted}</g>
        {pts.map(([cx, cy], i) => {
          const on = active === i || selected === i;
          const hue = selected === i ? signal : ramp;
          return (
            <g key={i} data-dc-mark data-active={active === i || undefined} data-selected={selected === i || undefined} data-focused={(focused && active === i) || undefined}>
              <rect x={cx - step / 2} y={plot.y - headroom} width={step} height={plot.height + headroom + labelHeight} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />
              {on && <rect x={Math.round(cx - size / 2) - pitch} y={Math.round(cy - size / 2) - pitch} width={size + 2 * pitch} height={size + 2 * pitch} fill="var(--page-ground, Canvas)" />}
              {on && <rect x={Math.round(cx - size / 2)} y={Math.round(cy - size / 2)} width={size} height={size} fill={hue.highlight} />}
              <text x={cx} y={base + 15} textAnchor="middle" className="bar-day">
                {short(i)}
              </text>
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}
