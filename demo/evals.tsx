import {type ReactNode} from 'react';
import {IntervalChart} from '../src/charts/IntervalChart';
import {MatrixChart} from '../src/charts/MatrixChart';
import {MultiLineChart} from '../src/charts/MultiLineChart';
import {RankedChart} from '../src/charts/RankedChart';
import {ScatterChart} from '../src/charts/ScatterChart';
import {TraceChart} from '../src/charts/TraceChart';
import {dither} from '../src/material/dither';
import {gooey} from '../src/material/gooey';
import {pixel} from '../src/material/pixel';
import {solid} from '../src/material/solid';
import {COSTS, DONUT_RUN, HORIZONS, LENGTHS, MINUTES, RELIABILITY, RUN, TRIES} from './eval-samples';

const Card = ({children, wide}: {children: ReactNode; wide?: boolean}) => <article className="card" data-wide={wide || undefined}><div className="stage">{children}</div></article>;
const dollars = (v: number) => `$${v}`;
const hours = (v: number) => `${v} h`;
const percent = (v: number) => `${v}%`;

/** #evals: charts for comparing models and reading agent runs. `#evals-pixel` and so on set the material, and a number after it the time in seconds. */
export function EvalsPage({hash}: {hash: string}) {
  const [, name, time] = hash.split('-');
  const material = {pixel, gooey, solid}[name as 'pixel'] ?? dither;
  const shared = {material};
  const run = {...shared, x: 'step', start: 'start', end: 'end', kind: 'kind', idle: 'Waiting', failed: 'failed', playable: true, autoPlay: !time, defaultTime: time ? Number(time) : null} as const;
  return (
    <main className="gallery">
      <div className="cards">
        <Card wide><TraceChart {...run} data={RUN} lane="agent" title="Four agents, one chart each" caption="A real run, 4 Nov" /></Card>
        <Card wide><TraceChart {...run} data={DONUT_RUN} variant="waterfall" title="Prototype the donut" caption="One agent from that run" palette="ember" /></Card>
        <Card><IntervalChart {...shared} data={HORIZONS} x="model" y="hours" low="low" high="high" yScale="log" format={hours} title="Task length at 50% success" caption="Hours of human work · METR" /></Card>
        <Card><ScatterChart {...shared} data={COSTS} x="cost" y="score" name="model" better={{x: 'lower', y: 'higher'}} xScale="log" xFormat={dollars} title="Coding score by cost" caption="Dollars a task · Artificial Analysis" palette="iris" /></Card>
        <Card><MatrixChart {...shared} data={RELIABILITY} x="model" y={['accuracy', 'consistent', 'predictable', 'robust']} names={{accuracy: 'Accuracy', consistent: 'Consistency', predictable: 'Predictability', robust: 'Robustness'}} min={60} max={100} title="Agent reliability" caption="Press one to rank · Princeton HAL" palette="moss" /></Card>
        <Card><MultiLineChart {...shared} data={LENGTHS} x="length" y={['opus', 'gpt5', 'sonnet', 'gpt4o']} names={{opus: 'Opus 4.6', gpt5: 'GPT-5', sonnet: 'Sonnet 3.7', gpt4o: 'GPT-4o'}} format={percent} title="Chance of finishing a task" caption="By how long it takes a person · METR" defaultSelected="opus/4 h" /></Card>
        <Card><MatrixChart {...shared} data={TRIES} x="task" y={['opus', 'gpt', 'gemini']} names={{opus: 'Opus 4.6', gpt: 'GPT-5.4', gemini: 'Gemini 3.1'}} variant="counted" of={6} title="Six runs at each task" caption="Runs that succeeded · METR" palette="ember" /></Card>
        <Card><RankedChart data={MINUTES} x="model" y="minutes" unit="min" title="Minutes a task" caption="Average · Artificial Analysis" defaultSelected="GPT-6.2 Sol" palette="riso" /></Card>
      </div>
    </main>
  );
}
