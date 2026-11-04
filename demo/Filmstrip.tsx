import type {ReactNode} from 'react';
import {createTravel, DATA_TRAVEL} from '../src/engine/travel';
import {ramp as rampOf, SIGNAL} from '../src/material/ramp';
import {REST_STATE, type Mark, type MarkState, type Material, type PaintContext} from '../src/material/types';
import type {PaletteName} from '../src/palettes';

/*
 * Filmstrip: steps a material, the travel store and the group logic by hand
 * at 60fps and draws frames side by side, so motion can be inspected without
 * a live browser clock (the agreed review method, 2026-11-04).
 */
const FILM = {bars: 7, width: 24, gap: 12, height: 112, pad: 10, dt: 1 / 60};

interface Scenario {
  name: string;
  /** Total ms and ms between captured frames. */
  ms: number;
  every: number;
  from: number[];
  to: number[];
  /** Mark states at time t (ms). */
  states: (t: number) => Partial<MarkState>[];
}

const A = [30, 55, 40, 80, 25, 60, 45];
const B = [70, 35, 85, 50, 65, 20, 75];

export const SCENARIOS: Scenario[] = [
  {name: 'data change', ms: 900, every: 50, from: A, to: B, states: () => []},
  {name: 'selection moves 1 → 5', ms: 450, every: 30, from: B, to: B, states: (t) => B.map((_, i) => ({selected: i === (t < 1 ? 1 : 5)}))},
  {name: 'hover in, out at 300ms', ms: 700, every: 50, from: B, to: B, states: (t) => B.map((_, i) => ({active: i === 3 && t < 300, focused: i === 3 && t < 300}))},
];

function film(material: Material<any, any>, scenario: Scenario, palette: PaletteName): {t: number; node: ReactNode}[] {
  const {bars, width, gap, height, pad, dt} = FILM;
  const plot = {x: pad, y: pad, width: bars * width + (bars - 1) * gap, height};
  const base = plot.y + plot.height;
  const travel = createTravel(DATA_TRAVEL, false);
  travel.set(scenario.from, {cut: true});
  const memories = new Map<number, unknown>();
  const group = material.initGroup?.();
  const ramp = rampOf(palette);
  const signal = rampOf(SIGNAL[palette]);
  const out: {t: number; node: ReactNode}[] = [];
  let next = 0;

  const frame = (t: number, k: number) => {
    const marks: Mark[] = scenario.from.map((v, i) => ({
      id: `m${i}`, kind: 'column', index: i, series: 's', x: plot.x + i * (width + gap), y: base - travel.x[i], width, height: travel.x[i], base, value: v, edge: base - (t < 0 ? scenario.from[i] : scenario.to[i]),
    }));
    const states = marks.map((_, i): MarkState => ({...REST_STATE, ...(scenario.states(t)[i] ?? {})}));
    const ctx: PaintContext = {id: `film${scenario.name.replace(/\W/g, '')}${k}`, pitch: 2, ramp, signal, defs: () => '', plot, tick: 0, dt: t < 0 ? 0 : dt, reduced: false};
    marks.forEach((m, i) => {
      if (!memories.has(i)) memories.set(i, material.init?.(m) ?? null);
      material.step?.(m, states[i], memories.get(i), ctx);
    });
    const mems = marks.map((_, i) => memories.get(i));
    material.stepGroup?.(marks, states, mems, group, ctx);
    return material.paintGroup ? material.paintGroup(marks, states, mems, marks.map((m, i) => material.paint(m, states[i], mems[i], ctx)), ctx, group) : null;
  };

  // The rest frame before the change, then the change.
  frame(-1, 0);
  travel.set(scenario.to);
  let k = 1;
  for (let t = 0; t <= scenario.ms + 1e-6; t += dt * 1000, k++) {
    travel.step(dt);
    const node = frame(t, k);
    if (t >= next - 1e-6) {
      out.push({t: Math.round(t), node});
      next += scenario.every;
    }
  }
  return out;
}

export function Filmstrip({material, palette = 'iris'}: {material: Material<any, any>; palette?: PaletteName}) {
  const {bars, width, gap, height, pad} = FILM;
  const w = bars * width + (bars - 1) * gap + 2 * pad;
  const h = height + 2 * pad;
  return (
    <section className="filmstrip">
      {SCENARIOS.map((s) => (
        <figure key={s.name} className="film-row">
          <figcaption>{s.name}</figcaption>
          <div className="film-frames">
            {film(material, s, palette).map(({t, node}) => (
              <div key={t} className="film-frame">
                <svg width={w} height={h} aria-hidden>
                  <rect x={pad} y={pad + height} width={w - 2 * pad} height={1} fill="var(--dc-rule)" />
                  {node}
                </svg>
                <span className="num">{t}ms</span>
              </div>
            ))}
          </div>
        </figure>
      ))}
    </section>
  );
}
