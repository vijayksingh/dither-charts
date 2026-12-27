import {useEffect, useMemo, useState, type ReactNode} from 'react';
import {BarChart} from '../src/charts/BarChart';
import {LineChart} from '../src/charts/LineChart';
import {CalendarChart} from '../src/charts/CalendarChart';
import {ChartDefs} from '../src/material/defs';
import {dither} from '../src/material/dither';
import {solid} from '../src/material/solid';
import {createGooey, GOOEY, type GooeyTune} from '../src/material/gooey';
import {pixel} from '../src/material/pixel';
import {useDialKit} from 'dialkit';
import {palettes, type PaletteName} from '../src/palettes';

import {ForecastChart} from '../src/charts/ForecastChart';
import {RankedChart} from '../src/charts/RankedChart';
import type {ChartVariant} from '../src/charts/looks';
import {DonutChart, type DonutVariant} from '../src/charts/DonutChart';
import {CALENDAR, CALENDAR_MAX, PERIODS, RANKINGS, STORAGE, WEEKS} from './samples';
import {KitSpecimen} from './KitSpecimen';
import {Bench} from './Bench';
import {MorePage} from './more';
import {ApiPage} from './api';
import {EvalsPage} from './evals';
import {Filmstrip} from './Filmstrip';

const MATERIALS = {dither, solid, gooey: null, pixel};
const BEHAVIOURS = ['slosh', 'melt', 'hover'] as const;
const SHOWN_PALETTES: PaletteName[] = ['tide', 'ember', 'moss', 'iris', 'riso', 'phosphor'];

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

/** One chart in the site's card: a stage, corner dots, and a footer that names it. */
function Card({name, text, wide, children, actions}: {name: string; text: string; wide?: boolean; children: ReactNode; actions?: ReactNode}) {
  return (
    <article className="card" data-wide={wide || undefined}>
      <div className="stage">
        <span className="corners" aria-hidden="true"><i /><i /><i /><i /></span>
        {children}
      </div>
      <div className="meta">
        <div><h2>{name}</h2><p>{text}</p></div>
        {actions}
      </div>
    </article>
  );
}

/** A row of buttons that picks one value. */
function Choice<V extends string>({label, values, value, onChange}: {label: string; values: readonly V[]; value: V; onChange: (v: V) => void}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {values.map((v) => (
        <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}

/** Steps between a sample's two sets of data. */
function Steps({at, onStep}: {at: number; onStep: (at: number) => void}) {
  return (
    <div className="steps">
      <button aria-label="Previous data" onClick={() => onStep(0)} disabled={at === 0}>←</button>
      <button aria-label="Next data" onClick={() => onStep(1)} disabled={at === 1}>→</button>
    </div>
  );
}

const LOOKS: ChartVariant[] = ['halftone', 'counted', 'window', 'shaded'];
const VARIANTS: DonutVariant[] = ['flat', 'raised', 'stepped', 'textured'];

function ChartPage() {
  const [looks, setLooks] = useState<Record<'bar' | 'line' | 'ranked', ChartVariant>>({bar: 'halftone', line: 'halftone', ranked: 'halftone'});
  const lookOf = (chart: keyof typeof looks) => <Choice label={`${chart} variant`} values={LOOKS} value={looks[chart]} onChange={(v) => setLooks({...looks, [chart]: v})} />;
  const [variant, setVariant] = useState<DonutVariant>('raised');
  const [ranking, setRanking] = useState(0);
  const [share, setShare] = useState(0);
  const [period, setPeriod] = useState(1);
  const [material, setMaterial] = useState<keyof typeof MATERIALS>('dither');
  const [palette, setPalette] = useState<PaletteName>('iris');
  const [behaviours, setBehaviours] = useState({slosh: true, melt: true, hover: true});
  // Live tuning for the liquid (DialKit), mounted only while gooey is chosen.
  const [tune, setTune] = useState<GooeyTune>({radius: GOOEY.radius, meniscus: GOOEY.meniscus, sloshMax: GOOEY.slosh.max, sloshCalm: GOOEY.slosh.calm, glint: GOOEY.glint});
  // A material is an identity: rebuild it only when its options change.
  const goo = useMemo(
    () => createGooey({...behaviours, tune: {radius: tune.radius, meniscus: tune.meniscus, sloshMax: tune.sloshMax, sloshCalm: tune.sloshCalm, glint: tune.glint}}),
    [behaviours, tune.radius, tune.meniscus, tune.sloshMax, tune.sloshCalm, tune.glint],
  );
  const chosen = material === 'gooey' ? goo : MATERIALS[material];
  const {caption, days} = PERIODS[period];
  return (
    <ChartDefs materials={[dither]} palettes={SHOWN_PALETTES}>
    <main className="gallery">
      {material === 'gooey' && <GooeyTuner onChange={setTune} />}
      <header>
        <h1>Dither charts</h1>
        <p>Every chart in the library, in each material and color.</p>
      </header>
      <div className="bar">
        <div className="segmented" role="group" aria-label="Material">
          {(Object.keys(MATERIALS) as (keyof typeof MATERIALS)[]).map((m) => (
            <button key={m} aria-pressed={material === m} onClick={() => setMaterial(m)}>
              {m}
            </button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="Color">
          {SHOWN_PALETTES.map((p) => (
            <button key={p} aria-pressed={palette === p} onClick={() => setPalette(p)}>
              <span className="tones" aria-hidden="true">{palettes[p].slice(1).map((stop) => <i key={stop} style={{background: stop}} />)}</span>
              {p}
            </button>
          ))}
        </div>
        {material === 'gooey' && (
          <div className="segmented" role="group" aria-label="Gooey behaviours">
            {BEHAVIOURS.map((b) => (
              <button key={b} aria-pressed={behaviours[b]} onClick={() => setBehaviours((o) => ({...o, [b]: !o[b]}))}>
                {b}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="cards">
        <Card wide name="Forecast" text="Drag the day or the limit.">
          <ForecastChart data={STORAGE} x="date" y="gb" unit="GB" title="Storage used" defaultLimit={500} height={320} material={chosen} palette={palette} />
        </Card>
        <Card
          name="Bar"
          text="One bar for each value."
          actions={<Steps at={period} onStep={setPeriod} />}
        >
          {lookOf('bar')}
          <BarChart variant={looks.bar} data={days} x="label" y="value" tickLabel={(d) => d.short} unit="lessons" title="Lessons completed" caption={caption} material={chosen} palette={palette} />
        </Card>
        <Card name="Line" text="One series, with the area under it filled.">
          {lookOf('line')}
          <LineChart variant={looks.line} data={days} x="label" y="value" tickLabel={(d) => d.short} unit="lessons" title="Lessons completed" caption={caption} material={chosen} palette={palette} />
        </Card>
        <Card name="Ranked bars" text="Rows move to their new places when the order changes." actions={<Steps at={ranking} onStep={setRanking} />}>
          {lookOf('ranked')}
          <RankedChart variant={looks.ranked} data={RANKINGS[ranking].topics} x="topic" y="lessons" unit="lessons" title="Lessons by topic" caption={RANKINGS[ranking].caption} material={chosen} palette={palette} />
        </Card>
        <Card name="Donut" text="Each segment’s share of the total." actions={<Steps at={share} onStep={setShare} />}>
          <Choice label="Donut variant" values={VARIANTS} value={variant} onChange={setVariant} />
          <DonutChart data={WEEKS[share].subjects} x="subject" y="hours" unit="hours" title="Study time" variant={variant} caption={WEEKS[share].caption} material={chosen} palette={palette} />
        </Card>
        <Card wide name="Calendar" text="One tile for each day, with weeks as columns.">
          <CalendarChart data={CALENDAR} x="date" y="lessons" max={CALENDAR_MAX} unit="lessons" title="Lessons completed" caption="22 Jun – 5 Nov" material={chosen} palette={palette} />
        </Card>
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
  if (hash === '#api') return <ApiPage />;
  if (hash === '#more') return <MorePage />;
  if (hash.startsWith('#evals')) return <EvalsPage hash={hash} />;
  if (hash === '#film') return <main className="dc page film-page"><h1>Gooey filmstrip</h1><Filmstrip material={createGooey()} /></main>;
  if (hash === '#film-pixel') return <main className="dc page film-page"><h1>Pixel filmstrip</h1><Filmstrip material={pixel} /></main>;
  return hash === '#kit' ? <KitSpecimen /> : <ChartPage />;
}
