import assert from 'node:assert/strict';
import test from 'node:test';
import {renderToStaticMarkup} from 'react-dom/server';
import {App} from '../demo/App';
import {BarChart} from '../src/charts/BarChart';
import {dither} from '../src/material/dither';
import {solid} from '../src/material/solid';
import {palettes} from '../src/palettes';

const page = renderToStaticMarkup(<App />);

const days = [
  {day: 'Mon 9 Nov', lessons: 31},
  {day: 'Tue 10 Nov', lessons: 23},
  {day: 'Wed 11 Nov', lessons: 48},
];
const chart = (material: typeof dither | typeof solid, extra = {}) =>
  renderToStaticMarkup(<BarChart data={days} x="day" y="lessons" title="Lessons" unit="lessons" material={material} palette="tide" {...extra} />);

test('the page shows a titled fortnight with its total and material switches', () => {
  assert.match(page, /<h2 class="bar-title">Lessons completed<\/h2>/);
  assert.match(page, /9 – 22 Nov/);
  assert.equal(page.match(/<g data-dc-mark="true"/g)?.length, 14);
  assert.match(page, /<button aria-pressed="true">dither<\/button>/);
  assert.match(page, /<button aria-pressed="false">solid<\/button>/);
});

test('the plot is one keyboard stop that explains its keys', () => {
  assert.match(chart(dither), /class="bar-plot" tabindex="0" role="group" aria-label="Lessons\. Use arrow keys to move between bars, Enter to select\."/);
  assert.match(chart(dither), /aria-live="polite"/);
});

test('swapping the material keeps data, layout and labels; only the paint changes', () => {
  const hits = (html: string) => [...html.matchAll(/<g data-dc-mark="true"><rect x="([\d.]+)"[^>]*><\/rect><text[^>]*>([^<]+)<\/text>/g)].map(([, x, label]) => `${x}:${label}`);
  assert.equal(hits(chart(dither)).length, 3);
  assert.deepEqual(hits(chart(dither)), hits(chart(solid)));
  assert.match(chart(dither), /data-material="dither"/);
  assert.match(chart(solid), /data-material="solid"/);
});

test('dither paints a clipped light field in the chosen palette; solid paints flat fills', () => {
  const d = chart(dither);
  assert.match(d, /<clipPath id="[^"]+-field-0">/);
  assert.match(d, /fill="url\(#dc-dither-tide-2-\d-\d+\)"/);
  assert.ok(!chart(solid).includes('clipPath'));
  assert.ok(chart(solid).includes(palettes.tide[2]));
});

test('a selected bar takes the contrasting signal palette', () => {
  const selected = chart(solid, {defaultSelected: 2});
  assert.match(selected, /data-selected="true"/);
  assert.ok(selected.includes(palettes.ember[2]), 'tide selects in ember');
});

test('without a ChartDefs provider a chart draws its own patterns', () => {
  assert.match(chart(dither), /<pattern id="dc-dither-tide-2-0-4"/);
});
