import {useMemo, useState, useSyncExternalStore} from 'react';
import {flushSync} from 'react-dom';
import {createTravel, type Travel} from '../src/engine/travel';
import {createDitherScale} from '../src/dither';
import {palettes} from '../src/palettes';

/* 500-bar travel benchmark (review §3): one store, one commit per frame. */
type Material = 'solid' | 'dither' | 'field';
const BENCH = {bars: 500, width: 2, gap: 1, height: 240, pitch: 2, frames: 60};

const heights = (seed: number) => Array.from({length: BENCH.bars}, (_, i) => Math.round(BENCH.height * (0.1 + 0.85 * Math.abs(Math.sin(i * 0.071 + seed) * Math.cos(i * 0.013 - seed)))));

function Plot({travel, material}: {travel: Travel; material: Material}) {
  useSyncExternalStore(travel.subscribe, travel.version, travel.version);
  const scale = useMemo(() => createDitherScale('bench', palettes.tide, BENCH.pitch), []);
  const {bars, width, gap, height, pitch} = BENCH;
  const step = width + gap;
  const nodes = [];
  for (let i = 0; i < bars; i++) {
    const h = travel.x[i];
    if (material !== 'dither') {
      nodes.push(<rect key={i} x={i * step} y={height - h} width={width} height={h} fill="#2a6c9e" />);
      continue;
    }
    // Light field: one strip per 8 rows of tone, as the dither material draws it.
    const rows = Math.floor(h / pitch);
    for (let r = 0; r < rows; r += 8) {
      const n = Math.min(8, rows - r);
      nodes.push(<rect key={`${i}-${r}`} x={i * step} y={height - (r + n) * pitch} width={width} height={n * pitch} fill={scale.fill(0.3 + 0.6 * (r / (height / pitch)))} />);
    }
  }
  if (material === 'field') {
    // One light field for the plot, clipped by the bars: marks are windows onto it (C-1).
    const bands = [];
    const rowsAll = height / pitch;
    for (let r = 0; r < rowsAll; r += 8) bands.push(<rect key={r} y={height - (r + 8) * pitch} width={bars * step} height={8 * pitch} fill={scale.fill(0.3 + 0.6 * (r / rowsAll))} />);
    return (
      <svg width={bars * step} height={height} shapeRendering="crispEdges">
        {scale.defs()}
        <clipPath id="bench-bars">{nodes}</clipPath>
        <g clipPath="url(#bench-bars)">{bands}</g>
      </svg>
    );
  }
  return (
    <svg width={bars * step} height={height} shapeRendering="crispEdges">
      {material === 'dither' && scale.defs()}
      {nodes}
    </svg>
  );
}

export function Bench() {
  const travels = useMemo(() => ({solid: createTravel(undefined, false), dither: createTravel(undefined, false), field: createTravel(undefined, false)}), []);
  const [result, setResult] = useState<Record<string, string>>({});
  useMemo(() => {
    travels.solid.set(heights(0), {cut: true});
    travels.dither.set(heights(0), {cut: true});
    travels.field.set(heights(0), {cut: true});
  }, [travels]);

  const run = (name: Material) => {
    const travel = travels[name];
    travel.set(heights(Math.random() * 10));
    const times: number[] = [];
    for (let f = 0; f < BENCH.frames; f++) {
      const t0 = performance.now();
      flushSync(() => travel.step(1 / 60));
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    const nodes = document.querySelectorAll(`[data-bench="${name}"] rect`).length;
    setResult((r) => ({...r, [name]: `mean ${mean.toFixed(2)}ms · p95 ${times[Math.floor(times.length * 0.95)].toFixed(2)}ms · ${nodes} rects`}));
  };

  return (
    <main className="dc page">
      <h1>Travel benchmark · {BENCH.bars} bars</h1>
      {(['solid', 'dither', 'field'] as const).map((name) => (
        <section key={name} data-bench={name}>
          <h2>{name}</h2>
          <div className="actions">
            <button onClick={() => run(name)}>Run {BENCH.frames} frames</button>
          </div>
          <p className="num" data-result={name}>{result[name] ?? '—'}</p>
          <Plot travel={travels[name]} material={name} />
        </section>
      ))}
    </main>
  );
}
