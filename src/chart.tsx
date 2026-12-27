import {
  cloneElement,
  createContext,
  forwardRef,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import {useCursor} from './behaviour/cursor';
import type {MotionMode} from './engine/motion-mode';
import type {Appearance} from './appearance';
import {paletteKey, rampFor, SIGNAL, type Palette} from './material/ramp';
import type {Material, Ramp} from './material/types';
import type {LinearScale} from './scales';
import {TickNumber} from './tick-number';

/* ─────────────────────────────────────────────────────────
 * CHART: what every chart shares (docs/API.md)
 *
 * A chart works out its geometry and hands it to ChartRoot, which renders the
 * <figure> and gives the parts their context. With no children the parts are
 * laid out as header, plot and note. Children replace that layout.
 * ───────────────────────────────────────────────────────── */

export interface ChartProps<T> extends Omit<ComponentPropsWithoutRef<'figure'>, 'title' | 'children'> {
  data: readonly T[];
  /** The chart's heading and its name for screen readers. Without it, pass `aria-label` or a `ChartTitle`. */
  title?: string;
  /** A line under the title. */
  caption?: ReactNode;
  /** What the values count, such as "lessons". */
  unit?: string;
  /** Writes a value: `(v) => '$' + v`. The default follows `locale`. */
  format?: (value: number) => string;
  /** For numbers and dates. */
  locale?: string;
  /** Which kind of page the chart is on. 'inherit' works it out from the text color. */
  appearance?: Appearance;
  /** A palette's name, or five hex colors from darkest to lightest: one set, or `{light, dark}`. */
  palette?: Palette;
  /** The palette of what is selected. The default contrasts with `palette`. */
  selectedPalette?: Palette;
  material?: Material<any, any>;
  /** 'auto' follows the visitor's reduced-motion setting. */
  motion?: MotionMode;
  /** Shows a placeholder where the plot will be. */
  loading?: boolean;
  /** Shown in place of the plot when there is nothing to draw. */
  empty?: ReactNode;
  /** Replaces the layout: any of the Chart parts, and anything else between them. */
  children?: ReactNode;
}

export interface SelectionProps<T> {
  /** The selected datum's key. Pass it with `onSelectedChange` to control the selection. */
  selected?: string | null;
  defaultSelected?: string | null;
  onSelectedChange?: (key: string | null, datum: T | null) => void;
  /** The datum under the pointer or the keyboard. */
  onActiveChange?: (key: string | null, datum: T | null) => void;
}

/** A chart component that keeps its generic data type through forwardRef. */
export type ChartComponent<P> = P & {displayName?: string};

/* ── Hooks a chart starts with ────────────────────────── */

export const useChartId = () => 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');

/** The chart's ramp and its selection ramp, stable while the palettes stay the same. */
export function useRamps(onLight: boolean, palette: Palette, selected?: Palette): readonly [Ramp, Ramp] {
  const second = selected ?? (typeof palette === 'string' ? SIGNAL[palette] : 'ember');
  // The keys stand for the palettes, which may be new arrays on every render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => [rampFor(palette, onLight), rampFor(second, onLight)] as const, [onLight, paletteKey(palette), paletteKey(second)]);
}

/** Cursor and selection by key. `keys` are index-aligned with `data`. */
export function useSelection<T>({data, keys, grid, selected: controlled, defaultSelected = null, onSelectedChange, onActiveChange}: SelectionProps<T> & {data: readonly T[]; keys: readonly string[]; grid?: {rows: number}}) {
  const [own, setOwn] = useState(defaultSelected);
  const key = controlled !== undefined ? controlled : own;
  const found = key === null ? -1 : keys.indexOf(key);
  const cursor = useCursor({
    data,
    grid,
    selected: found < 0 ? null : found,
    onSelectedChange: (i) => {
      const next = i === null ? null : keys[i];
      if (controlled === undefined) setOwn(next);
      onSelectedChange?.(next, i === null ? null : data[i]);
    },
  });
  // New data can be shorter than the old.
  const active = cursor.active !== null && cursor.active < data.length ? cursor.active : null;
  const activeKey = active === null ? null : keys[active];
  const report = useRef(onActiveChange);
  report.current = onActiveChange;
  const reported = useRef<string | null>(null);
  useEffect(() => {
    if (reported.current === activeKey) return;
    reported.current = activeKey;
    report.current?.(activeKey, active === null ? null : data[active]);
    // `activeKey` stands for the datum.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);
  return {...cursor, active, found: found < 0 ? null : found};
}

/** How this chart writes a value, alone and with its unit. */
export function writer(format: ((v: number) => string) | undefined, locale: string, unit: string) {
  const say = (v: number | null) => (v === null ? 'no data' : format ? format(v) : v.toLocaleString(locale, {maximumFractionDigits: 2}));
  return {say, withUnit: (v: number | null) => (v === null || !unit ? say(v) : `${say(v)} ${unit}`)};
}

/* ── Context ──────────────────────────────────────────── */

export interface Reading {
  value: number | null;
  /** Digits to keep room for, decimals included. */
  digits: number;
  decimals?: number;
  label: string;
}
export interface PlotOptions {
  grid: boolean;
  axes: boolean;
  /** SVG drawn over the marks. */
  children: ReactNode;
}
interface ChartState {
  id: string;
  /** Reads the page's appearance from the figure. */
  look: (el: HTMLElement | null) => void;
  title?: string;
  caption?: ReactNode;
  name?: string;
  reading: Reading;
  format?: (v: number) => string;
  keys: string;
  live: string;
  note?: string;
  height: number;
  loading: boolean;
  /** What to show instead of a plot, when there is nothing to draw. */
  nothing: ReactNode | null;
  plotProps: HTMLAttributes<HTMLDivElement>;
  plot: (options: PlotOptions) => ReactNode;
}
const Context = /* @__PURE__ */ createContext<ChartState | null>(null);
function useChart(part: string) {
  const state = useContext(Context);
  if (!state) throw new Error(`<${part}> must be inside a chart, such as <BarChart>.`);
  return state;
}

const join = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

export interface ChartRootProps extends ComponentPropsWithoutRef<'figure'> {
  state: Omit<ChartState, 'name'>;
  kind: string;
  material: string;
  variant?: string;
  figureRef: Ref<HTMLElement>;
}

/** The figure, the live region and the parts' context. Charts render this; apps don't. */
export function ChartRoot({state, kind, material, variant, figureRef, className, children, ...dom}: ChartRootProps) {
  const name = dom['aria-label'] ?? state.title;
  const labelled = dom['aria-labelledby'];
  const {look} = state;
  const setRef = useCallback(
    (el: HTMLElement | null) => {
      look(el);
      if (typeof figureRef === 'function') figureRef(el);
      else if (figureRef) (figureRef as {current: HTMLElement | null}).current = el;
    },
    [look, figureRef],
  );
  return (
    <Context.Provider value={{...state, name: labelled ? undefined : name}}>
      <figure
        {...dom}
        ref={setRef}
        aria-labelledby={labelled ?? (dom['aria-label'] ? undefined : `${state.id}-title`)}
        className={join('dc', 'dc-chart', className)}
        data-chart={kind}
        data-variant={variant}
        data-material={material}
        data-loading={state.loading || undefined}
        data-empty={(!state.loading && state.nothing !== null) || undefined}
        aria-busy={state.loading || undefined}
      >
        {children ?? (
          <>
            {(state.title || state.caption) && <ChartHeader />}
            <ChartPlot />
            <ChartNote />
          </>
        )}
        <p className="dc-hidden" aria-live="polite">
          {state.live}
        </p>
      </figure>
    </Context.Provider>
  );
}

/* ── Parts ────────────────────────────────────────────── */

/** The title and caption on the left, the value on the right. Children replace all three. */
export const ChartHeader = /* @__PURE__ */ forwardRef<HTMLElement, ComponentPropsWithoutRef<'header'>>(function ChartHeader({className, children, ...dom}, ref) {
  const {caption} = useChart('ChartHeader');
  return (
    <header {...dom} ref={ref} className={join('dc-header', className)}>
      {children ?? (
        <>
          <div>
            <ChartTitle />
            {caption && <ChartCaption />}
          </div>
          <ChartValue />
        </>
      )}
    </header>
  );
});

export interface ChartTitleProps extends ComponentPropsWithoutRef<'h2'> {
  /** Use the child element instead of an `<h2>`, for another heading level: `<ChartTitle asChild><h3 /></ChartTitle>`. */
  asChild?: boolean;
}
/** The chart's name. It names the plot for screen readers too. */
export const ChartTitle = /* @__PURE__ */ forwardRef<HTMLHeadingElement, ChartTitleProps>(function ChartTitle({asChild, className, children, ...dom}, ref) {
  const {id, title} = useChart('ChartTitle');
  const props = {...dom, id: `${id}-title`, ref};
  if (asChild && isValidElement(children)) {
    const child = children as ReactElement<{className?: string; children?: ReactNode}>;
    return cloneElement(child, {...props, className: join('dc-title', className, child.props.className)} as object, child.props.children ?? title);
  }
  return (
    <h2 {...props} className={join('dc-title', className)}>
      {children ?? title}
    </h2>
  );
});

export const ChartCaption = /* @__PURE__ */ forwardRef<HTMLParagraphElement, ComponentPropsWithoutRef<'p'>>(function ChartCaption({className, children, ...dom}, ref) {
  const {caption} = useChart('ChartCaption');
  return (
    <p {...dom} ref={ref} className={join('dc-caption', className)}>
      {children ?? caption}
    </p>
  );
});

/** The value being read: the active or selected one, or the chart's total. */
export const ChartValue = /* @__PURE__ */ forwardRef<HTMLDivElement, Omit<ComponentPropsWithoutRef<'div'>, 'children'>>(function ChartValue({className, ...dom}, ref) {
  const {reading, format, loading, nothing} = useChart('ChartValue');
  const {value, digits, decimals, label} = reading;
  const none = loading || nothing !== null || value === null;
  return (
    <div {...dom} ref={ref} className={join('dc-value', className)}>
      {none || format ? <span className="dc-number">{none ? '–' : format!(value!)}</span> : <TickNumber className="dc-number" value={value!} digits={digits} decimals={decimals} />}
      <span className="dc-value-label">{loading || nothing !== null ? '' : label}</span>
    </div>
  );
});

export interface ChartPlotProps extends ComponentPropsWithoutRef<'div'> {
  /** Lines at each step of the value axis. */
  grid?: boolean;
  /** Labels along the axes. */
  axes?: boolean;
}
/** The drawing: one tab stop, read with the arrow keys. Children are drawn over it, such as a `ChartReference`. */
export const ChartPlot = /* @__PURE__ */ forwardRef<HTMLDivElement, ChartPlotProps>(function ChartPlot({grid = true, axes = true, className, children, onKeyDown, onFocus, onBlur, onPointerLeave, ...dom}, ref) {
  const {id, name, keys, height, loading, nothing, plot, plotProps} = useChart('ChartPlot');
  if (loading || nothing !== null) {
    return (
      <div {...dom} ref={ref} className={join('dc-plot', 'dc-state', className)} style={{height, ...dom.style}}>
        {loading ? <span className="dc-hidden">Loading</span> : nothing}
      </div>
    );
  }
  // An app's own handler runs first, and can stop the chart's with preventDefault.
  const both = <E extends {defaultPrevented: boolean}>(theirs?: (e: E) => void, ours?: (e: E) => void) => (e: E) => {
    theirs?.(e);
    if (!e.defaultPrevented) ours?.(e);
  };
  return (
    <div
      {...plotProps}
      aria-label={name}
      aria-labelledby={name ? undefined : `${id}-title`}
      {...dom}
      ref={ref}
      aria-describedby={join(dom['aria-describedby'], `${id}-keys`)}
      className={join('dc-plot', className)}
      onKeyDown={both(onKeyDown, plotProps.onKeyDown)}
      onFocus={both(onFocus, plotProps.onFocus)}
      onBlur={both(onBlur, plotProps.onBlur)}
      onPointerLeave={both(onPointerLeave, plotProps.onPointerLeave)}
    >
      {plot({grid, axes, children})}
      <span id={`${id}-keys`} className="dc-hidden">
        {keys}
      </span>
    </div>
  );
});

/** What the chart has to say about its own drawing, such as how much one block stands for. Nothing most of the time. */
export const ChartNote = /* @__PURE__ */ forwardRef<HTMLParagraphElement, ComponentPropsWithoutRef<'p'>>(function ChartNote({className, children, ...dom}, ref) {
  const {note, loading, nothing} = useChart('ChartNote');
  const text = children ?? (loading || nothing !== null ? null : note);
  return text ? (
    <p {...dom} ref={ref} className={join('dc-note', className)}>
      {text}
    </p>
  ) : null;
});

/* ── Inside the plot ──────────────────────────────────── */

export interface PlotScale {
  scale: LinearScale;
  /** Which way values run. */
  along: 'up' | 'right';
  box: {x: number; y: number; width: number; height: number};
  signal: Ramp;
}
const Scale = /* @__PURE__ */ createContext<PlotScale | null>(null);
export const PlotScaleProvider = Scale.Provider;

export interface ChartReferenceProps extends Omit<ComponentPropsWithoutRef<'g'>, 'children'> {
  value: number;
  /** A short label at the line's end. */
  children?: ReactNode;
}
/** A line at a value, such as a goal. Put it inside `ChartPlot`. It is left out when the value is off the scale; raise the chart's `max` to fit it. */
export const ChartReference = /* @__PURE__ */ forwardRef<SVGGElement, ChartReferenceProps>(function ChartReference({value, children, className, ...dom}, ref) {
  const at = useContext(Scale);
  if (!at) throw new Error('<ChartReference> must be inside the <ChartPlot> of a bar, line or ranked chart.');
  const {scale, along, box, signal} = at;
  if (value < scale.domain[0] || value > scale.domain[1]) return null;
  const up = along === 'up';
  const p = Math.round(up ? scale(value) : box.x + scale(value));
  return (
    <g {...dom} ref={ref} className={join('dc-reference', className)} pointerEvents="none" style={{color: signal.rise[2], ...dom.style}}>
      <path d={up ? `M${box.x} ${p + 0.5}h${box.width}` : `M${p + 0.5} ${box.y}v${box.height}`} stroke="currentColor" strokeDasharray="4 4" fill="none" />
      {children && (
        <text x={up ? box.x + box.width : p + 6} y={up ? p - 6 : box.y + 10} textAnchor={up ? 'end' : 'start'}>
          {children}
        </text>
      )}
    </g>
  );
});

/** Lines and labels of a value axis that runs upward. The zero line stays when the grid is off. */
export function YGrid({scale, x, width, grid, axes, say}: {scale: LinearScale; x: number; width: number; grid: boolean; axes: boolean; say: (v: number) => string}) {
  return (
    <>
      {scale.ticks.map((t) => (
        <g key={t}>
          {(grid || t === 0) && <rect x={x} y={Math.round(scale(t))} width={width} height={1} fill={t === 0 ? 'var(--dc-rule)' : 'var(--dc-grid)'} />}
          {axes && (
            <text x={x - 8} y={scale(t) + 3} textAnchor="end" className="dc-tick">
              {say(t)}
            </text>
          )}
        </g>
      ))}
    </>
  );
}

/** Px the value axis needs for its longest label. */
export const axisRoom = (scale: LinearScale, say: (v: number) => string) => Math.max(28, Math.ceil(Math.max(...scale.ticks.map((t) => say(t).length)) * 6.1) + 10);
