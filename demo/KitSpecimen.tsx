import {useId, useMemo, useState} from 'react';
import {useDialKit} from 'dialkit';
import {createDitherScale, INK, type DitherScale} from '../src/dither';
import {palettes} from '../src/palettes';
import {FPS, useTicks} from '../src/clock';
import {dissolveFrame, useDissolve, DISSOLVE, type DissolveFrame} from '../src/dissolve';
import {GLOW, useAfterglow, type Afterglow} from '../src/afterglow';
import {TickNumber, tickFrame, TICKER} from '../src/tick-number';

/* Specimen geometry, in cells. */
const SPECIMEN = {
  columns: 8,       // live columns
  columnWidth: 10,  // cells per column
  gap: 4,           // cells between columns
  rows: 60,         // plot height in cells
  strip: 15,        // clock strip: one cell per tick of a second
  film: {from: 12, to: 44, width: 6}, // filmstrip change, in rows
  sweep: {columns: 24, width: 4, gap: 2}, // afterglow field: narrow columns to sweep across
};

/* A fixed wave, so the sweep field is the same on every load. */
const SWEEP_ROWS = Array.from({length: SPECIMEN.sweep.columns}, (_, i) => Math.round(SPECIMEN.rows * (0.45 + 0.35 * Math.sin(i * 0.55) * Math.cos(i * 0.17))));

const PALETTES = {ink: INK, ...palettes} as Record<string, readonly string[]>;

const randomRows = () => Array.from({length: SPECIMEN.columns}, () => Math.round(SPECIMEN.rows * (0.1 + Math.random() * 0.9)));

function useScale(palette: readonly string[], pitch: number): DitherScale {
  const id = 'dc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return useMemo(() => createDitherScale(id, palette, pitch), [id, palette, pitch]);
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
function Column({frame, x, width, rows, pitch, tone, scale, glow, label}: ColumnProps & {frame: DissolveFrame; glow?: ReturnType<Afterglow['bind']>; label?: string}) {
  const y = (row: number) => (rows - row) * pitch;
  return (
    <g data-dc-mark {...(glow && {...glow, tabIndex: 0, role: 'img', 'aria-label': label})}>
      {/* Hit area: the full column, so the beam catches empty rows too. */}
      {glow && <rect x={x * pitch} width={width * pitch} height={rows * pitch} fill="transparent" />}
      {frame.bands.map((b) => (
        <rect key={b.start} x={x * pitch} y={y(b.end)} width={width * pitch} height={(b.end - b.start) * pitch} fill={scale.fill(tone * b.progress)} />
      ))}
      {frame.edge > 0 && <rect x={x * pitch} y={y(frame.edge)} width={width * pitch} height={pitch} fill="var(--dc-edge)" />}
    </g>
  );
}

function LiveColumn({target, speed, spread, index, afterglow, ...props}: ColumnProps & {target: number; speed: number; spread: number; index: number; afterglow: Afterglow}) {
  const frame = useDissolve(target, {speed, spread});
  return <Column frame={frame} {...props} tone={afterglow.lit(index, props.tone)} glow={afterglow.bind(index)} label={`Column ${index + 1}: ${Math.round((target / props.rows) * 100)}%`} />;
}

const still = (rows: number): DissolveFrame => dissolveFrame(rows, rows, 0);

function SweepField({pitch, tone, scale}: {pitch: number; tone: number; scale: DitherScale}) {
  const afterglow = useAfterglow();
  const {rows, sweep} = SPECIMEN;
  const width = (sweep.columns * (sweep.width + sweep.gap) - sweep.gap) * pitch;
  return (
    <figure className="specimen">
      <svg width={width} height={rows * pitch + pitch} shapeRendering="crispEdges">
        {SWEEP_ROWS.map((r, i) => (
          <Column key={i} frame={still(r)} x={i * (sweep.width + sweep.gap)} width={sweep.width} rows={rows} pitch={pitch} tone={afterglow.lit(i, tone)} scale={scale} glow={afterglow.bind(i)} label={`Column ${i + 1}: ${Math.round((r / rows) * 100)}%`} />
        ))}
        <rect y={rows * pitch} width={width} height={1} fill="var(--dc-rule)" />
      </svg>
      <figcaption>Sweep the pointer across, or Tab through. Each column lights at once and fades over {GLOW.decay.length - 1} ticks.</figcaption>
    </figure>
  );
}

/* The tick-number filmstrip change, as a handheld score: 0412 → 0587. */
const TICK_FILM = {from: 412, to: 587, digits: 4};

function TickFilm() {
  const frames = [];
  for (let t = 0; ; t++) {
    const f = tickFrame(TICK_FILM.from, TICK_FILM.to, t, {digits: TICK_FILM.digits});
    frames.push(f);
    if (f.done) break;
  }
  return (
    <figure className="specimen film ticks">
      <ol className="num">
        {frames.map((f, t) => (
          <li key={t}>
            {f.chars.map((c, i) => (
              <span key={i} className={f.dim[i] ? 'dim' : undefined}>
                {c}
              </span>
            ))}
          </li>
        ))}
      </ol>
      <figcaption>
        {String(TICK_FILM.from).padStart(TICK_FILM.digits, '0')} → {String(TICK_FILM.to).padStart(TICK_FILM.digits, '0')} · {frames.length} ticks · columns start {TICKER.stagger} tick apart
      </figcaption>
    </figure>
  );
}

function GlowFilm({pitch, tone, scale}: {pitch: number; tone: number; scale: DitherScale}) {
  const {rows, film} = SPECIMEN;
  const steps = [{label: 'rest', glow: 0}, ...GLOW.decay.map((g, i) => ({label: i === 0 ? 'held' : `+${i}`, glow: g}))];
  const frame = still(film.to);
  return (
    <figure className="specimen film">
      <svg width={steps.length * (film.width + 2) * pitch} height={rows * pitch + pitch} shapeRendering="crispEdges" aria-hidden>
        {steps.map((s, i) => (
          <Column key={i} frame={frame} x={i * (film.width + 2)} width={film.width} rows={rows} pitch={pitch} tone={Math.min(Math.max(tone, GLOW.ceiling), tone + s.glow * GLOW.lift)} scale={scale} />
        ))}
      </svg>
      <figcaption>{steps.map((s) => s.label).join(' · ')}</figcaption>
    </figure>
  );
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

export function KitSpecimen() {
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
  const scale = useScale(palette, pitch);
  const afterglow = useAfterglow();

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
        <p>Primitives 1–4 of 7: the step clock, the Bayer dissolve, the afterglow and the tick number. Everything below runs on one shared 15fps clock.</p>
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
        <p className="score">
          total <TickNumber className="num" value={targets.reduce((a, b) => a + b, 0)} digits={4} />
        </p>
        <figure className="specimen">
          <svg width={plotWidth} height={plotHeight} shapeRendering="crispEdges" role="img" aria-label={`Columns at ${targets.map((t) => Math.round((t / rows) * 100)).join(', ')} percent`}>
            {targets.map((target, i) => (
              <LiveColumn key={i} index={i} afterglow={afterglow} target={target} x={i * (columnWidth + gap)} width={columnWidth} rows={rows} pitch={pitch} tone={tone} scale={scale} speed={speed} spread={spread} />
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

      <section>
        <h2>afterglow</h2>
        <p>
          Attention is the beam and cells are phosphor. A mark lights up {Math.round(GLOW.lift * 100)}% denser at once; on leave it falls back one band per tick. Value and edge never move.
        </p>
        <SweepField pitch={pitch} tone={tone} scale={scale} />
        <GlowFilm pitch={pitch} tone={tone} scale={scale} />
      </section>

      <section>
        <h2>tickNumber</h2>
        <p>
          Readouts count like a handheld score. Each digit column steps one digit per tick toward its target, the ones column first, so the roll runs right to left. The total above the live columns uses it.
        </p>
        <TickFilm />
      </section>
    </main>
  );
}
