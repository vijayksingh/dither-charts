import assert from 'node:assert/strict';
import test from 'node:test';
import {renderToStaticMarkup} from 'react-dom/server';
import {LineChart} from '../src/charts/LineChart';
import {dither} from '../src/material/dither';
import {solid} from '../src/material/solid';
import {gooGeometric} from '../demo/spikes/gooey';
import {palettes} from '../src/palettes';
import type {Material} from '../src/material/types';

const days = [
  {day: 'Mon 9 Nov', lessons: 31},
  {day: 'Tue 10 Nov', lessons: 23},
  {day: 'Wed 11 Nov', lessons: 48},
  {day: 'Thu 12 Nov', lessons: 12},
];
const chart = (material: Material<any>, extra = {}) =>
  renderToStaticMarkup(<LineChart data={days} x="day" y="lessons" title="Lessons" unit="lessons" material={material} palette="tide" {...extra} />);

test('a line chart is one keyboard stop with a point per datum', () => {
  const html = chart(dither);
  assert.match(html, /aria-label="Lessons\. Use arrow keys to move between points, Enter to select\."/);
  assert.equal(html.match(/<g data-dc-mark="true"/g)?.length, 4);
  assert.match(html, /<span class="bar-readout-label">total lessons<\/span>/);
});

test('in dither, the area under the line is a window onto the light field and the stroke is the lit edge', () => {
  const html = chart(dither);
  assert.match(html, /<clipPath id="[^"]+-field-0"><path d="M/);
  assert.match(html, new RegExp(`<path d="M[^"]+" fill="none" stroke="${palettes.tide[4]}"`));
});

test('solid draws a flat area and a light stroke', () => {
  const html = chart(solid);
  assert.ok(!html.includes('clipPath'));
  assert.match(html, new RegExp(`fill="${palettes.tide[1]}"`));
  assert.match(html, new RegExp(`stroke="${palettes.tide[3]}"`));
});

test('a material without line shapes falls back to solid, and draws none of its own group paint', () => {
  const html = chart(gooGeometric);
  assert.match(html, /data-material="goo-geometric"/);
  assert.match(html, new RegExp(`stroke="${palettes.tide[3]}"`));
  assert.ok(!html.includes('height="6"'), 'no liquid pool without goo marks');
});

test('a selected point is marked in the signal palette', () => {
  const html = chart(solid, {defaultSelected: 2});
  assert.match(html, /data-selected="true"/);
  assert.ok(html.includes(palettes.ember[4]));
});
