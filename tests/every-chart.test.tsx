import assert from 'node:assert/strict';
import test from 'node:test';
import type {ReactElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {
  BarChart, CalendarChart, ChartPlot, ChartReference, ChartTitle, DonutChart, ForecastChart, GaugeChart, IntervalChart, LineChart, MatrixChart, MultiLineChart, RadarChart, RankedChart,
  ScatterChart, StackedChart, dither, gooey, pixel, solid, type Material,
} from '../src';

/* Every chart, in every material, as a server draws it. */

const cups = [{day: 'Mon', cups: 31, tea: 12}, {day: 'Tue', cups: 23, tea: 19}, {day: 'Wed', cups: 48, tea: 7}, {day: 'Thu', cups: 12, tea: 22}];
const dated = Array.from({length: 30}, (_, i) => ({date: `2026-11-${String(i + 1).padStart(2, '0')}`, gb: 100 + i * 3 + (i % 7)}));
const scores = [{model: 'A', score: 61, low: 57, high: 65, cost: 2}, {model: 'B', score: 58, low: 52, high: 63, cost: 1}, {model: 'C', score: 40, low: 36, high: 45, cost: 3}];

type Shared = {title?: string; material?: Material<any, any>; loading?: boolean; variant?: 'shaded'};
/** These have a look on top of the material: dots are dots in solid too, and `shaded` is where the material shows. */
const looks = ['bar', 'line', 'ranked', 'forecast'];
/** Lines at rest are only round or square. Their jelly comes with a touch. */
const least: Record<string, number> = {multiline: 2};
const charts: Record<string, (p: Shared) => ReactElement> = {
  bar: (p) => <BarChart data={cups} x="day" y="cups" {...p} />,
  line: (p) => <LineChart data={cups} x="day" y="cups" {...p} />,
  ranked: (p) => <RankedChart data={cups} x="day" y="cups" {...p} />,
  donut: ({variant: _, ...p}) => <DonutChart data={cups} x="day" y="cups" {...p} />,
  calendar: ({variant: _, ...p}) => <CalendarChart data={dated} x="date" y="gb" {...p} />,
  forecast: (p) => <ForecastChart data={dated} x="date" y="gb" defaultLimit={300} {...p} />,
  stacked: ({variant: _, ...p}) => <StackedChart data={cups} x="day" y={['cups', 'tea']} {...p} />,
  scatter: ({variant: _, ...p}) => <ScatterChart data={scores} x="cost" y="score" name="model" {...p} />,
  radar: ({variant: _, ...p}) => <RadarChart data={cups} x="day" y="cups" against="tea" {...p} />,
  gauge: ({variant: _, ...p}) => <GaugeChart value={353} max={500} target={400} {...p} />,
  multiline: ({variant: _, ...p}) => <MultiLineChart data={cups} x="day" y={['cups', 'tea']} {...p} />,
  interval: ({variant: _, ...p}) => <IntervalChart data={scores} x="model" y="score" low="low" high="high" {...p} />,
  matrix: ({variant: _, ...p}) => <MatrixChart data={cups} x="day" y={['cups', 'tea']} {...p} />,
};
const html = (chart: ReactElement) => renderToStaticMarkup(chart);

for (const [kind, chart] of Object.entries(charts)) {
  test(`${kind}: draws in every material`, () => {
    const drawings = [dither, pixel, gooey, solid].map((material) => {
      const page = html(chart({title: 'Cups', material, variant: looks.includes(kind) ? 'shaded' : undefined}));
      assert.match(page, new RegExp(`<figure[^>]*data-chart="${kind}"`));
      assert.match(page, new RegExp(`<figure[^>]*data-material="${material.name}"`));
      assert.match(page, /<svg/);
      const broken = /="[^"]*(NaN|Infinity|undefined)[^"]*"/.exec(page);
      assert.equal(broken, null, `${material.name}: ${broken?.[0]}`);
      return page.slice(page.indexOf('<svg'));
    });
    const own = new Set(drawings).size;
    assert.ok(own >= (least[kind] ?? 4), `${own} different drawings for 4 materials`);
  });

  test(`${kind}: has a name, and says when it is loading`, () => {
    assert.match(html(chart({title: 'Cups'})), /class="dc-plot"[^>]*/);
    assert.match(html(chart({title: 'Cups'})), /aria-label="Cups"/);
    const loading = html(chart({title: 'Cups', loading: true}));
    assert.match(loading, /aria-busy="true"/);
    assert.match(loading, />Loading</);
    assert.doesNotMatch(loading, /<svg/);
  });
}

test('gooey is one body and never the halftone dots', () => {
  for (const kind of ['bar', 'line', 'ranked', 'forecast']) {
    assert.match(html(charts[kind]({material: gooey})), /data-variant="shaded"/, kind);
    assert.match(html(charts[kind]({material: dither})), /data-variant="halftone"/, kind);
  }
});

test('nothing to draw shows the words the app gave', () => {
  const page = html(<BarChart data={[] as typeof cups} x="day" y="cups" title="Cups" empty="No cups yet" />);
  assert.match(page, /No cups yet/);
  assert.match(page, /data-empty="true"/);
});

test('children replace the layout, and a reference line stands at its value', () => {
  const page = html(
    <BarChart data={cups} x="day" y="cups" title="Cups">
      <ChartTitle asChild><h4>My own heading</h4></ChartTitle>
      <ChartPlot><ChartReference value={40}>Goal</ChartReference></ChartPlot>
    </BarChart>,
  );
  assert.match(page, /<h4[^>]*>My own heading<\/h4>/);
  assert.match(page, />Goal<\/text>/);
  assert.doesNotMatch(page, /dc-value/);
});

test('a gauge is a meter with its value in words', () => {
  const page = html(<GaugeChart value={353} max={500} unit="GB" title="Storage" />);
  assert.match(page, /role="meter"/);
  assert.match(page, /aria-valuenow="353"/);
  assert.match(page, /aria-valuetext="353 GB"/);
});
