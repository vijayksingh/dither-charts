import {useEffect, useId, useMemo, useReducer, useRef, useState, type KeyboardEvent, type ReactNode} from 'react';
import {currentTick, useTicks} from '../clock';
import {useTravel} from '../engine/travel';
import {MotionModeContext, useMotionMode, type MotionMode} from '../engine/motion-mode';
import {bandScale, linearScale} from '../scales';
import {dither} from '../material/dither';
import {useMissingDefs, defsPrefix} from '../material/defs';
import {ramp as rampOf, SIGNAL} from '../material/ramp';
import {REST_STATE, type Mark, type MarkState, type Material, type PaintContext} from '../material/types';
import type {PaletteName} from '../palettes';
import {TickNumber} from '../tick-number';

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

function Bars<T>({data, x, y, title, caption, unit = '', tickLabel, material = dither, palette = 'tide', pitch = 2, selected: selectedProp, defaultSelected = null, onSelectedChange}: BarChartProps<T>) {
  const id = 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useMotionMode() === 'reduced';
  const ramp = useMemo(() => rampOf(palette), [palette]);
  const signal = useMemo(() => rampOf(SIGNAL[palette]), [palette]);
  const ownDefs = useMissingDefs(material, [ramp, signal], pitch);

  // Selection: controlled when `selected` is given.
  const [ownSelected, setOwnSelected] = useState<number | null>(defaultSelected);
  const selected = selectedProp !== undefined ? selectedProp : ownSelected;
  const setSelected = (i: number | null) => {
    if (selectedProp === undefined) setOwnSelected(i);
    onSelectedChange?.(i);
  };
  // A selection names a datum; new data has different ones.
  const firstData = useRef(data);
  useEffect(() => {
    if (firstData.current !== data && selectedProp === undefined) setOwnSelected(null);
    firstData.current = data;
  }, [data, selectedProp]);

  // Pointer or keyboard position. A ref too, so key repeat reads it between renders.
  const [active, setActive] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const activeRef = useRef<number | null>(null);
  const point = (i: number | null) => {
    activeRef.current = i;
    setActive(i);
  };

  // Scales and target geometry.
  const {barWidth, gap, plotHeight, axisWidth, labelHeight, headroom} = LAYOUT;
  const values = data.map((d) => Number(d[y]));
  const plot = {x: axisWidth + 4, y: headroom, width: data.length * barWidth + Math.max(0, data.length - 1) * gap, height: plotHeight};
  const base = plot.y + plot.height;
  const vy = linearScale([0, Math.max(0, ...values)], [base, plot.y]);
  const band = bandScale(data.length, [plot.x, plot.x + plot.width], gap / (barWidth + gap));
  const targets = values.map((v) => base - vy(v));

  // Travel: one store for every bar, one commit per frame.
  const heights = useTravel(targets, {spring: material.motion.travel});

  // Material memory per mark; reset when the material or the bar count changes.
  const memories = useRef<{material: Material<any>; list: unknown[]}>({material, list: []});
  if (memories.current.material !== material || memories.current.list.length !== data.length) {
    memories.current = {material, list: data.map((_, i) => material.init?.(markAt(i, 0)) ?? null)};
  }

  function markAt(i: number, h: number): Mark {
    return {id: `${id}-${i}`, kind: 'column', index: i, series: String(y), x: band(i), y: base - h, width: band.bandwidth, height: h, base, value: values[i]};
  }

  const ctx: PaintContext = {
    id,
    pitch,
    ramp,
    signal,
    defs: (r) => defsPrefix(material, r, pitch),
    plot,
    tick: currentTick(),
    reduced,
  };

  const marks: Mark[] = [];
  const states: MarkState[] = [];
  let animating = false;
  data.forEach((_, i) => {
    const mark = markAt(i, Math.max(0, heights[i] ?? targets[i]));
    const state: MarkState = {...REST_STATE, active: active === i, focused: focused && active === i, selected: selected === i};
    marks.push(mark);
    states.push(state);
    if (material.step?.(mark, state, memories.current.list[i], ctx)) animating = true;
  });

  // Material payoffs run on the 15fps tick until every mark is at rest.
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useTicks(animating, redraw);

  const nodes: ReactNode = marks.map((mark, i) => material.paint(mark, states[i], memories.current.list[i], ctx));
  const painted = material.paintGroup ? material.paintGroup(marks, states, memories.current.list, nodes, ctx) : nodes;

  const onKeyDown = (e: KeyboardEvent) => {
    const last = data.length - 1;
    const at = activeRef.current;
    const step = ({ArrowRight: 1, ArrowLeft: -1} as Record<string, number>)[e.key];
    if (step) {
      e.preventDefault();
      point(at === null ? (step > 0 ? 0 : last) : Math.max(0, Math.min(last, at + step)));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      point(e.key === 'Home' ? 0 : last);
    } else if ((e.key === 'Enter' || e.key === ' ') && at !== null) {
      e.preventDefault();
      setSelected(selected === at ? null : at);
    }
  };

  const width = plot.x + plot.width + 12;
  const total = values.reduce((a, v) => a + v, 0);
  const shown = active ?? selected;
  const name = (i: number) => String(data[i][x]);
  const short = (i: number) => (tickLabel ? tickLabel(data[i], i) : name(i));

  return (
    <figure className="dc bar-chart" data-material={material.name}>
      <header className="bar-head">
        <div>
          <h2 className="bar-title">{title}</h2>
          {caption && <p className="bar-caption">{caption}</p>}
        </div>
        <div className="bar-readout">
          <TickNumber className="bar-value" value={shown === null ? total : values[shown]} digits={shown === null ? 3 : 2} />
          <span className="bar-readout-label">{shown === null ? `total ${unit}`.trim() : name(shown)}</span>
        </div>
      </header>

      <div
        className="bar-plot"
        tabIndex={0}
        role="group"
        aria-label={`${title}. Use arrow keys to move between bars, Enter to select.`}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          point(null);
        }}
        onPointerLeave={() => point(null)}
      >
        <svg width={width} height={base + labelHeight} shapeRendering="crispEdges" aria-hidden>
          {ownDefs}
          {vy.ticks.map((t) => (
            <g key={t}>
              <rect x={axisWidth} y={Math.round(vy(t))} width={width - axisWidth} height={1} fill={t === 0 ? 'var(--dc-rule)' : 'var(--dc-grid)'} />
              <text x={axisWidth - 8} y={vy(t) + 3} textAnchor="end" className="bar-tick">
                {t}
              </text>
            </g>
          ))}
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
                onClick={() => setSelected(selected === i ? null : i)}
              />
              <text x={mark.x + mark.width / 2} y={base + 15} textAnchor="middle" className="bar-day">
                {short(i)}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <p className="visually-hidden" aria-live="polite">
        {active !== null ? `${name(active)}: ${values[active]} ${unit}${selected === active ? ', selected' : ''}`.replace(/ ,/, ',') : ''}
      </p>
    </figure>
  );
}
