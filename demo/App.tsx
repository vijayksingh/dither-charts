import {useEffect, useMemo, useState} from 'react';
import {BarChart} from '../src/charts/BarChart';
import {LineChart} from '../src/charts/LineChart';
import {CalendarChart} from '../src/charts/CalendarChart';
import {ChartDefs} from '../src/material/defs';
import {dither} from '../src/material/dither';
import {solid} from '../src/material/solid';
import {gooey, GOOEY, type GooeyTune} from '../src/material/gooey';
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

/*
 * Twenty weeks of lessons per day, Mon 22 Jun to Thu 5 Nov 2026, from the
 * calendar prototype's generator (demo/prototypes/heatmap.html): a habit that
 * grows, quieter weekends, a week away in August, a denser October streak.
 */
const CALENDAR_MAX = 8;
function lessonsPerDay() {
  let seed = 1105;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const poisson = (l: number) => {
    const L = Math.exp(-l);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= rand();
    } while (p > L);
    return k - 1;
  };
  const rate = [3.4, 3.8, 3.6, 3.2, 2.4, 1.6, 2.0];
  return Array.from({length: 19 * 7 + 4}, (_, d) => {
    const w = Math.floor(d / 7);
    const wd = d % 7;
    const date = new Date(2026, 5, 22 + d);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    let lessons: number;
    if (w === 7) lessons = wd === 6 ? 1 : 0;
    else if (rand() < (w > 13 ? 0.03 : 0.08)) lessons = 0;
    else lessons = poisson(rate[wd] * (0.7 + 0.8 * (w / 19)));
    return {date: key, lessons};
  });
}
const CALENDAR = lessonsPerDay();

const PIXEL_MATERIAL = pixel();
const MATERIALS = {dither, solid, gooey: null, pixel: PIXEL_MATERIAL};
const BEHAVIOURS = ['slosh', 'melt', 'hover'] as const;
const SHOWN_PALETTES: PaletteName[] = ['tide', 'ember', 'moss', 'iris', 'riso', 'phosphor'];
const RAMPS = [...new Set(SHOWN_PALETTES.flatMap((p) => [p, SIGNAL[p]]))].map(ramp);

/** The DialKit panel for gooey: it exists only while gooey is the chosen material. */
function GooeyTuner({onChange}: {onChange: (tune: GooeyTune) => void}) {
  const t = useDialKit('Gooey', {
    radius: [GOOEY.radius, 0, 8, 0.5],
    meniscus: [GOOEY.meniscus, 0, 4, 0.1],
    sloshMax: [GOOEY.slosh.max, 0, 8, 0.25],
    sloshCalm: [GOOEY.slosh.calm, 0.02, 0.3, 0.01],
    glint: [GOOEY.glint, 0, 1, 0.05],
  });
  useEffect(() => onChange({radius: t.radius, meniscus: t.meniscus, sloshMax: t.sloshMax, sloshCalm: t.sloshCalm, glint: t.glint}), [t.radius, t.meniscus, t.sloshMax, t.sloshCalm, t.glint, onChange]);
  return null;
}

function ChartPage() {
  const [period, setPeriod] = useState(1);
  const [material, setMaterial] = useState<keyof typeof MATERIALS>('dither');
  const [palette, setPalette] = useState<PaletteName>('tide');
  const [kind, setKind] = useState<'bar' | 'line' | 'calendar'>('bar');
  const [behaviours, setBehaviours] = useState({slosh: true, melt: true, hover: true});
  // Live tuning for the liquid (DialKit). Values feed straight into the material.
  // Live tuning for the liquid (DialKit), mounted only while gooey is chosen.
  const [tune, setTune] = useState<GooeyTune>({radius: GOOEY.radius, meniscus: GOOEY.meniscus, sloshMax: GOOEY.slosh.max, sloshCalm: GOOEY.slosh.calm, glint: GOOEY.glint});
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
      {material === 'gooey' && <GooeyTuner onChange={setTune} />}
      <div className="actions switches" role="group" aria-label="Chart">
        {(['bar', 'line', 'calendar'] as const).map((k) => (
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
      {kind === 'calendar' ? (
        <CalendarChart data={CALENDAR} x="date" y="lessons" max={CALENDAR_MAX} unit="lessons" title="Lessons completed" caption="22 Jun – 5 Nov" material={chosen} palette={palette} />
      ) : kind === 'bar' ? (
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
