import {useEffect, useMemo, useState} from 'react';
import {BarChart} from '../src/charts/BarChart';
import {LineChart} from '../src/charts/LineChart';
import {ChartDefs} from '../src/material/defs';
import {dither} from '../src/material/dither';
import {solid} from '../src/material/solid';
import {gooey, GOOEY} from '../src/material/gooey';
import {pixel} from '../src/material/pixel';
import {useDialKit} from 'dialkit';
import {ramp, SIGNAL} from '../src/material/ramp';
import type {PaletteName} from '../src/palettes';

interface Day {
  label: string;
  short: string;
  value: number;
}
import {KitSpecimen} from './KitSpecimen';
import {Bench} from './Bench';
import {Filmstrip} from './Filmstrip';

/* Two deterministic fortnights of lessons completed, so review is repeatable. */
const NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
function fortnight(seed: number, startDate: number, month: string): Day[] {
  return Array.from({length: 14}, (_, i) => {
    const weekday = i % 7;
    const weekend = weekday >= 5 ? 0.45 : 1;
    const wave = 0.55 + 0.35 * Math.sin((i + seed) * 0.9) * Math.cos((i - seed) * 0.37);
    return {
      label: `${NAMES[weekday]} ${startDate + i} ${month}`,
      short: NAMES[weekday][0],
      value: Math.max(2, Math.round(58 * wave * weekend)),
    };
  });
}
const PERIODS = [
  {caption: '26 Oct – 8 Nov', days: fortnight(1, 26, 'Oct').map((d, i) => (i >= 6 ? {...d, label: d.label.replace(/\d+ Oct/, `${i - 5} Nov`)} : d))},
  {caption: '9 – 22 Nov', days: fortnight(4, 9, 'Nov')},
];

const PIXEL_MATERIAL = pixel();
const MATERIALS = {dither, solid, gooey: null, pixel: PIXEL_MATERIAL};
const BEHAVIOURS = ['slosh', 'melt', 'hover'] as const;
const SHOWN_PALETTES: PaletteName[] = ['tide', 'ember', 'moss', 'iris', 'riso', 'phosphor'];
const RAMPS = [...new Set(SHOWN_PALETTES.flatMap((p) => [p, SIGNAL[p]]))].map(ramp);

function ChartPage() {
  const [period, setPeriod] = useState(1);
  const [material, setMaterial] = useState<keyof typeof MATERIALS>('dither');
  const [palette, setPalette] = useState<PaletteName>('tide');
  const [kind, setKind] = useState<'bar' | 'line'>('bar');
  const [behaviours, setBehaviours] = useState({slosh: true, melt: true, hover: true});
  // Live tuning for the liquid (DialKit). Values feed straight into the material.
  const tune = useDialKit('Gooey', {
    radius: [GOOEY.radius, 0, 8, 0.5],
    meniscus: [GOOEY.meniscus, 0, 4, 0.1],
    sloshMax: [GOOEY.slosh.max, 0, 8, 0.25],
    sloshCalm: [GOOEY.slosh.calm, 0.02, 0.3, 0.01],
    glint: [GOOEY.glint, 0, 1, 0.05],
  });
  // A material is an identity: rebuild it only when its options change.
  const goo = useMemo(
    () => gooey({...behaviours, tune: {radius: tune.radius, meniscus: tune.meniscus, sloshMax: tune.sloshMax, sloshCalm: tune.sloshCalm, glint: tune.glint}}),
    [behaviours, tune.radius, tune.meniscus, tune.sloshMax, tune.sloshCalm, tune.glint],
  );
  const chosen = material === 'gooey' ? goo : MATERIALS[material];
  const {caption, days} = PERIODS[period];
  return (
    <ChartDefs materials={[dither, solid]} ramps={RAMPS}>
    <main className="dc page chart-page">
      <div className="actions switches" role="group" aria-label="Chart">
        {(['bar', 'line'] as const).map((k) => (
          <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {k}
          </button>
        ))}
      </div>
      <div className="actions switches" role="group" aria-label="Material">
        {(Object.keys(MATERIALS) as (keyof typeof MATERIALS)[]).map((m) => (
          <button key={m} aria-pressed={material === m} onClick={() => setMaterial(m)}>
            {m}
          </button>
        ))}
      </div>
      {material === 'gooey' && (
        <div className="actions switches" role="group" aria-label="Gooey behaviours">
          {BEHAVIOURS.map((b) => (
            <button key={b} aria-pressed={behaviours[b]} onClick={() => setBehaviours((o) => ({...o, [b]: !o[b]}))}>
              {b}
            </button>
          ))}
        </div>
      )}
      <div className="actions switches" role="group" aria-label="Palette">
        {SHOWN_PALETTES.map((p) => (
          <button key={p} aria-pressed={palette === p} onClick={() => setPalette(p)}>
            {p}
          </button>
        ))}
      </div>
      {kind === 'bar' ? (
        <BarChart data={days} x="label" y="value" tickLabel={(d) => d.short} unit="lessons" title="Lessons completed" caption={caption} material={chosen} palette={palette} />
      ) : (
        <LineChart data={days} x="label" y="value" tickLabel={(d) => d.short} unit="lessons" title="Lessons completed" caption={caption} material={chosen} palette={palette} />
      )}
      <div className="actions">
        <button onClick={() => setPeriod(0)} disabled={period === 0}>
          ← Previous
        </button>
        <button onClick={() => setPeriod(1)} disabled={period === 1}>
          Next →
        </button>
      </div>
    </main>
    </ChartDefs>
  );
}

export function App() {
  const [hash, setHash] = useState(() => (typeof location === 'undefined' ? '' : location.hash));
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  if (hash === '#bench') return <Bench />;
  if (hash === '#film') return <main className="dc page film-page"><h1>Gooey filmstrip</h1><Filmstrip material={gooey()} /></main>;
  if (hash === '#film-pixel') return <main className="dc page film-page"><h1>Pixel filmstrip</h1><Filmstrip material={PIXEL_MATERIAL} /></main>;
  return hash === '#kit' ? <KitSpecimen /> : <ChartPage />;
}
