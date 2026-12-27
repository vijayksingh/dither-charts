import {type ReactNode} from 'react';
import {IntervalChart} from '../src/charts/IntervalChart';
import {MatrixChart} from '../src/charts/MatrixChart';
import {MultiLineChart} from '../src/charts/MultiLineChart';
import {ScatterChart} from '../src/charts/ScatterChart';
import {TraceChart} from '../src/charts/TraceChart';
import {dither} from '../src/material/dither';
import {gooey} from '../src/material/gooey';
import {pixel} from '../src/material/pixel';
import {solid} from '../src/material/solid';
import {BENCHES, COSTS, HORIZON, RUN, SCORES, TRIES} from './eval-samples';

const Card = ({children, wide}: {children: ReactNode; wide?: boolean}) => <article className="card" data-wide={wide || undefined}><div className="stage">{children}</div></article>;
const dollars = (v: number) => `$${v}`;
const percent = (v: number) => `${v}%`;
const lines = {heron: 'Heron', otter: 'Otter', newt: 'Newt'};

/** #evals: charts for comparing models and reading agent runs. `#evals-pixel` and so on set the material. */
export function EvalsPage({hash}: {hash: string}) {
  const material = {pixel, gooey, solid}[hash.split('-')[1] as 'pixel'] ?? dither;
  const shared = {material};
  return (
    <main className="gallery">
      <div className="cards">
        <Card><IntervalChart {...shared} data={SCORES} x="model" y="score" low="low" high="high" unit="%" title="Tasks solved" caption="With 95% ranges" /></Card>
        <Card><IntervalChart {...shared} data={SCORES} x="model" y="score" low="low" high="high" unit="%" title="Tasks solved" caption="One selected" defaultSelected="Wren" palette="iris" /></Card>
        <Card><ScatterChart {...shared} data={COSTS} x="cost" y="score" name="model" better={{x: 'lower', y: 'higher'}} xScale="log" xFormat={dollars} format={percent} title="Score by cost" caption="Dollars a task" palette="iris" /></Card>
        <Card><ScatterChart {...shared} data={COSTS} x="score" y="cost" name="model" better={{x: 'higher', y: 'lower'}} format={dollars} title="Turned round" caption="Cost by score" palette="ember" /></Card>
        <Card><MatrixChart {...shared} data={BENCHES} x="model" y={['coding', 'browsing', 'maths', 'research']} names={{coding: 'Coding', browsing: 'Browsing', maths: 'Maths', research: 'Research'}} min={20} title="By benchmark" caption="Press one to rank by it" palette="moss" /></Card>
        <Card><MatrixChart {...shared} data={TRIES} x="task" y={['heron', 'otter', 'newt']} names={lines} variant="counted" of={5} title="Five tries each" caption="Tasks passed" palette="ember" /></Card>
        <Card wide><TraceChart {...shared} data={RUN} x="step" start="start" end="end" kind="kind" lane="agent" failed="failed" title="One agent run" caption="Three agents, 15 steps" /></Card>
        <Card><MultiLineChart {...shared} data={HORIZON} x="length" y={['heron', 'otter', 'newt']} names={lines} format={percent} title="Tasks finished" caption="By how long they take a person" defaultSelected="heron/1 h" /></Card>
        <Card><MultiLineChart {...shared} data={HORIZON} x="length" y={['heron', 'otter', 'newt']} names={lines} format={percent} title="Nothing picked" caption="At rest" palette="tide" /></Card>
        <Card wide><TraceChart {...shared} data={RUN} x="step" start="start" end="end" kind="kind" lane="agent" failed="failed" variant="waterfall" title="One agent run" caption="Waterfall" palette="ember" /></Card>
        <Card><IntervalChart {...shared} data={SCORES} x="model" y="score" low="low" high="high" variant="range" title="Range" palette="riso" /></Card>
      </div>
    </main>
  );
}
