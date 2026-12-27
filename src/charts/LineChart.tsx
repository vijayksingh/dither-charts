import {useEffect, useId, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {currentTick} from '../clock';
import {useCursor} from '../behaviour/cursor';
import {Frame, YGrid} from '../chrome/Frame';
import {createTravel, useTravel, type TravelConfig} from '../engine/travel';
import {EASE} from '../engine/motion';
import {MotionModeContext, useMotionMode, type MotionMode} from '../engine/motion-mode';
import {linearScale} from '../scales';
import {Area, lowSunrise, PlotGhost, uprightBlock, usePicture, type ChartVariant, type Picture} from './looks';
import {ditherLine} from '../material/dither';
import {solidLine} from '../material/solid';
import {useMissingDefs, defsPrefix} from '../material/defs';
import {usePaint} from '../material/paint';
import {ramp as rampOf, SIGNAL} from '../material/ramp';
import {REST_STATE, type Mark, type Material, type PaintContext} from '../material/types';
import type {PaletteName} from '../palettes';

/* ─────────────────────────────────────────────────────────
 * LINE CHART (demo/prototypes/line.html, owner's pick)
 *
 * One series: the area under a line. The line is the value edge; the area
 * is the same quantity seen as volume, never a second series. Each material
 * paints the area and its edge in its own way.
 *
 * Hover / keys pick a day. A square marker sits on the value and a crisp
 * label states it; the marker GLIDES between days (GLIDE, smooth-out, no
 * overshoot). First appearance places without travel; reduced motion jumps.
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {
  step: 32,       // px between days: four 8px pixel columns, so pixel lines sit on the grid
  plotHeight: 200,
  axisWidth: 28,
  labelHeight: 22,
  headroom: 22,   // room for the value label above the highest point
  marker: 3,      // cells: the marker's square
};

/** The marker's glide: hover-in timing, no stagger, never overshooting the point. */
// A pure call, not a bare literal: it reads another module's tokens, which would keep it in every bundle.
const GLIDE: TravelConfig = /* @__PURE__ */ (() => ({grow: {duration: 150, ease: EASE.smooth}, shrink: {duration: 150, ease: EASE.smooth}, stagger: false}))();

export interface LineChartProps<T> {
  data: readonly T[];
  x: keyof T;
  y: keyof T;
  title: string;
  caption?: string;
  unit?: string;
  tickLabel?: (datum: T, index: number) => string;
  /** How values are drawn. `counted` suits whole numbers; `shaded` is the plain material. */
  variant?: ChartVariant;
  /** The picture behind a `window`: brightness 0..1 at (u, v), both 0..1 from the top left. Define it outside the component. */
  picture?: Picture;
  material?: Material<any, any>;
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

function Line<T>({data, x, y, title, caption, unit = '', tickLabel, variant = 'halftone', picture = lowSunrise, material = ditherLine, palette = 'tide', pitch = 2, selected: selectedProp, defaultSelected = null, onSelectedChange}: LineChartProps<T>) {
  const id = 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useMotionMode() === 'reduced';
  const ramp = useMemo(() => rampOf(palette), [palette]);
  const signal = useMemo(() => rampOf(SIGNAL[palette]), [palette]);
  const ownDefs = useMissingDefs(material, [ramp, signal], pitch);
  const {active, focused, selected, point, toggle, plotProps} = useCursor({data, selected: selectedProp, defaultSelected, onSelectedChange});
  const [pointer, setPointer] = useState<{x: number; y: number} | null>(null);

  const {step, plotHeight, axisWidth, labelHeight, headroom, marker} = LAYOUT;
  const values = data.map((d) => Number(d[y]));
  const plot = {x: axisWidth + 12, y: headroom, width: Math.max(0, data.length - 1) * step, height: plotHeight};
  const base = plot.y + plot.height;
  const vy = linearScale([0, Math.max(0, ...values)], [base, plot.y]);
  const px = (i: number) => plot.x + i * step;
  const targets = values.map((v) => vy(v));

  // Each point's y travels; the line and area are rebuilt from them every frame.
  // y grows upward: a smaller y is a rising value.
  const ys = useTravel(targets, {config: material.motion.travel, enter: base, rising: (a, b) => b < a});
  const pts = values.map((_, i) => [px(i), Math.min(base, ys[i] ?? targets[i])] as const);
  const line = pts.map(([px_, py], i) => `${i ? 'L' : 'M'}${px_} ${py}`).join('');
  const area = `${line}L${px(data.length - 1)} ${base}L${plot.x} ${base}Z`;
  const top = Math.min(...pts.map((p) => p[1]));
  const bounds = {x: plot.x, y: top, width: plot.width, height: base - top, base, index: 0, series: String(y), value: 0, points: pts, edges: targets};
  const marks: Mark[] = [
    {...bounds, id: `${id}-area`, kind: 'area', path: area},
    {...bounds, id: `${id}-stroke`, kind: 'stroke', path: line},
  ];
  const states = marks.map(() => REST_STATE);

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
    cursor: {active, selected, focused},
  };
  const shaded = variant === 'shaded';
  const painted = usePaint(material, shaded ? marks : [], shaded ? states : [], ctx, solidLine);
  const windowed = variant === 'window';
  const own = usePicture(windowed, picture, ramp, material.name, plot.width, plot.height);
  const other = usePicture(windowed && selected !== null, picture, signal, material.name, plot.width, plot.height);
  const look = {id, plot, ramp, signal, material: material.name};
  const domain = vy.domain[1];
  const block = variant === 'counted' ? uprightBlock(domain, plot.height) : 1;

  const width = plot.x + plot.width + 16;
  const total = values.reduce((a, v) => a + v, 0);
  const shown = active ?? selected;
  const name = (i: number) => String(data[i][x]);
  const short = (i: number) => (tickLabel ? tickLabel(data[i], i) : name(i));
  const size = marker * pitch;

  // The marker glides to the active day; its label clears the days either side.
  const glide = useGlide(active === null ? null : pts[active], reduced);
  const labelY = active === null ? 0 : Math.min(...[active - 1, active, active + 1].filter((i) => i >= 0 && i < pts.length).map((i) => pts[i][1])) - 10;
  const square = (cx: number, cy: number, fill: string) => (
    <>
      <rect x={Math.round(cx - size / 2) - pitch} y={Math.round(cy - size / 2) - pitch} width={size + 2 * pitch} height={size + 2 * pitch} fill="var(--page-ground, Canvas)" />
      <rect x={Math.round(cx - size / 2)} y={Math.round(cy - size / 2)} width={size} height={size} fill={fill} />
    </>
  );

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
        {shaded && ownDefs}
        {windowed && <PlotGhost {...look} src={own} />}
        <YGrid scale={vy} x={axisWidth} width={width - axisWidth} />
        <g shapeRendering="auto">{painted}</g>
        {!shaded && <Area {...look} variant={variant} points={pts} area={area} line={line} base={base} step={step} active={active} selected={selected} domain={domain} src={own} other={other} />}
        {pts.map(([cx], i) => (
          <g key={i} data-dc-mark data-active={active === i || undefined} data-selected={selected === i || undefined} data-focused={(focused && active === i) || undefined}>
            <rect x={cx - step / 2} y={0} width={step} height={base + labelHeight} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />
            <text x={cx} y={base + 15} textAnchor="middle" className="bar-day">
              {short(i)}
            </text>
          </g>
        ))}
        {selected !== null && selected !== active && square(pts[selected][0], pts[selected][1], signal.highlight)}
        {glide && active !== null && (
          <g pointerEvents="none" data-dc-marker>
            {square(glide[0], glide[1], (selected === active ? signal : ramp).highlight)}
            <text x={glide[0]} y={labelY} textAnchor="middle" className="line-value">
              {values[active]}
            </text>
          </g>
        )}
      </svg>
      {block > 1 && <p className="look-note">{`1 layer = ${block} ${unit}`.trim()}</p>}
    </Frame>
  );
}
