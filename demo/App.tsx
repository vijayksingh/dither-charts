import {useId, useState} from 'react';
import {useDialKit} from 'dialkit';
import {createDitherScale, INK, palettes, type DitherScale} from '../src';
import {FPS, useTicks} from '../src/clock';
import {dissolveFrame, useDissolve, DISSOLVE, type DissolveFrame} from '../src/dissolve';

/* Specimen geometry, in cells. */
const SPECIMEN = {
  columns: 8,       // live columns
  columnWidth: 10,  // cells per column
  gap: 4,           // cells between columns
  rows: 60,         // plot height in cells
  strip: 15,        // clock strip: one cell per tick of a second
  film: {from: 12, to: 44, width: 6}, // filmstrip change, in rows
};

const PALETTES = {ink: INK, ...palettes} as Record<string, readonly string[]>;

const randomRows = () => Array.from({length: SPECIMEN.columns}, () => Math.round(SPECIMEN.rows * (0.1 + Math.random() * 0.9)));

/**
 * A dissolving row only ever shows tone × k/spread, so registering those
 * fills up front keeps the defs complete when a single column re-renders.
 */
function useDissolveScale(palette: readonly string[], pitch: number, tone: number, spread: number): DitherScale {
  const id = 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const scale = createDitherScale(id, palette, pitch);
  for (let k = 0; k <= spread; k++) {
    scale.fill(tone * (k / spread));
    scale.fill(tone * (1 - k / spread));
  }
  return scale;
}

interface ColumnProps {
  x: number;
  width: number;
  rows: number;
  pitch: number;
  tone: number;
  scale: DitherScale;
}

/** One dithered column: settled and dissolving bands, plus the solid value edge (M-6). */
function Column({frame, x, width, rows, pitch, tone, scale}: ColumnProps & {frame: DissolveFrame}) {
  const y = (row: number) => (rows - row) * pitch;
  return (
    <g data-dc-mark>
      {frame.bands.map((b) => (
        <rect key={b.start} x={x * pitch} y={y(b.end)} width={width * pitch} height={(b.end - b.start) * pitch} fill={scale.fill(tone * b.progress)} />
      ))}
      {frame.edge > 0 && <rect x={x * pitch} y={y(frame.edge)} width={width * pitch} height={pitch} fill="var(--dc-edge)" />}
    </g>
  );
}

function LiveColumn({target, speed, spread, ...props}: ColumnProps & {target: number; speed: number; spread: number}) {
  const frame = useDissolve(target, {speed, spread});
  return <Column frame={frame} {...props} />;
}

function ClockStrip({pitch, running}: {pitch: number; running: boolean}) {
  const [tick, setTick] = useState(0);
  useTicks(running, (t) => setTick(t));
  const cell = 6 * pitch;
  return (
    <figure className="specimen">
      <svg width={SPECIMEN.strip * (cell + pitch)} height={cell} shapeRendering="crispEdges" aria-hidden>
        {Array.from({length: SPECIMEN.strip}, (_, i) => (
          <rect key={i} x={i * (cell + pitch)} width={cell} height={cell} fill={i === tick % SPECIMEN.strip ? 'var(--dc-ink)' : 'var(--dc-grid)'} />
        ))}
      </svg>
      <figcaption>
        <span className="num">{String(tick).padStart(5, '0')}</span> ticks · {FPS} per second · one cell per tick
      </figcaption>
    </figure>
  );
}

function filmFrames(from: number, to: number, speed: number, spread: number) {
  const frames: DissolveFrame[] = [];
  for (let t = 0; ; t++) {
    const f = dissolveFrame(from, to, t, {speed, spread});
    frames.push(f);
    if (f.done) return frames;
  }
}

export function App() {
  const [targets, setTargets] = useState<number[]>(() => Array(SPECIMEN.columns).fill(0));
  const {columns, columnWidth, gap, rows, film} = SPECIMEN;
  const shuffle = () => setTargets(randomRows());
  const fillAll = () => setTargets(Array(columns).fill(rows));
  const emptyAll = () => setTargets(Array(columns).fill(0));

  const params = useDialKit(
    'Dissolve',
    {
      speed: [DISSOLVE.speed, 1, 8, 1],
      spread: [DISSOLVE.spread, 1, 12, 1],
      pitch: [2, 1, 4, 1],
      tone: [0.7, 0.1, 1, 0.05],
      palette: {type: 'select', options: Object.keys(PALETTES), default: 'ink'},
      clock: true,
      shuffle: {type: 'action', label: 'New data'},
      fill: {type: 'action', label: 'Fill all'},
      empty: {type: 'action', label: 'Empty all'},
    },
    {
      onAction: (action: string) => {
        if (action === 'shuffle') shuffle();
        if (action === 'fill') fillAll();
        if (action === 'empty') emptyAll();
      },
    },
  );
  const {speed, spread, pitch, tone} = params;
  const palette = PALETTES[params.palette] ?? INK;
  const scale = useDissolveScale(palette, pitch, tone, spread);

  const plotWidth = (columns * columnWidth + (columns - 1) * gap) * pitch;
  const plotHeight = rows * pitch + pitch;
  const strips = [
    {label: 'Grow', frames: filmFrames(film.from, film.to, speed, spread)},
    {label: 'Shrink', frames: filmFrames(film.to, film.from, speed, spread)},
  ];

  return (
    <main className="dc page">
      {/* One set of pattern defs for every plot on the page. */}
      <svg className="defs" aria-hidden>
        {scale.defs()}
      </svg>
      <header>
        <h1>Dither Charts · behaviour kit</h1>
        <p>Primitives 1–2 of 7: the step clock and the Bayer dissolve. Everything below runs on one shared 15fps clock.</p>
      </header>

      <section>
        <h2>stepClock</h2>
        <p>One tick every 66.7ms, shared by every motion on the page. A slow frame delays the tick; it never bursts to catch up.</p>
        <ClockStrip pitch={pitch} running={params.clock} />
      </section>

      <section>
        <h2>dissolve · live</h2>
        <p>
          The edge moves {speed} rows per tick. Rows it passes fill in over {spread} ticks, in Bayer threshold order.
        </p>
        <div className="actions">
          <button onClick={shuffle}>New data</button>
          <button onClick={fillAll}>Fill all</button>
          <button onClick={emptyAll}>Empty all</button>
        </div>
        <figure className="specimen">
          <svg width={plotWidth} height={plotHeight} shapeRendering="crispEdges" role="img" aria-label={`Columns at ${targets.map((t) => Math.round((t / rows) * 100)).join(', ')} percent`}>
            {targets.map((target, i) => (
              <LiveColumn key={i} target={target} x={i * (columnWidth + gap)} width={columnWidth} rows={rows} pitch={pitch} tone={tone} scale={scale} speed={speed} spread={spread} />
            ))}
            <rect y={rows * pitch} width={plotWidth} height={1} fill="var(--dc-rule)" />
          </svg>
        </figure>
      </section>

      <section>
        <h2>dissolve · every frame</h2>
        <p>
          The same schedule drawn tick by tick, rows {film.from} → {film.to} and back. The edge leads; density follows.
        </p>
        {strips.map(({label, frames}) => {
          const width = frames.length * (film.width + 2) * pitch;
          return (
            <figure key={label} className="specimen film">
              <svg width={width} height={plotHeight} shapeRendering="crispEdges" aria-hidden>
                {frames.map((f, t) => (
                  <Column key={t} frame={f} x={t * (film.width + 2)} width={film.width} rows={rows} pitch={pitch} tone={tone} scale={scale} />
                ))}
                <rect y={rows * pitch} width={width} height={1} fill="var(--dc-rule)" />
              </svg>
              <figcaption>
                {label} · {frames.length} ticks · {Math.round((frames.length * 1000) / FPS)}ms
              </figcaption>
            </figure>
          );
        })}
      </section>
    </main>
  );
}
