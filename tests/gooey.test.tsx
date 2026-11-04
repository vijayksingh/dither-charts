import assert from 'node:assert/strict';
import test from 'node:test';
import {renderToStaticMarkup} from 'react-dom/server';
import {BarChart} from '../src/charts/BarChart';
import {gooey} from '../src/material/gooey';
import {palettes} from '../src/palettes';

const days = [
  {day: 'Mon', lessons: 31},
  {day: 'Tue', lessons: 23},
  {day: 'Wed', lessons: 48},
];
const chart = (material = gooey(), extra = {}) =>
  renderToStaticMarkup(<BarChart data={days} x="day" y="lessons" title="Lessons" material={material} palette="iris" {...extra} />);

test('bars are jelly: one goo silhouette painted inward, a deep rim, a body, a core glowing toward the light', () => {
  const html = chart();
  assert.match(html, /<feGaussianBlur in="SourceGraphic" stdDeviation="6"/);
  assert.match(html, /0 0 0 18 -7/);
  assert.match(html, /<feMorphology in="goo" operator="erode" radius="4"/);
  assert.match(html, new RegExp(`<feFlood flood-color="${palettes.iris[3]}" flood-opacity="0.8"`), 'the core glows in the light stop');
  assert.match(html, new RegExp(`<feFlood flood-color="${palettes.iris[1]}"`), 'the rim is the shadow stop');
  assert.match(html, /<g style="filter:drop-shadow[^"]*" opacity="0.92"/, 'slightly translucent');
});

test('no value line is drawn on top of the liquid', () => {
  assert.ok(!chart().includes('data-dc-value-edge'));
});

test('at rest the bars stand apart: no pool, feet flat on the baseline', () => {
  const html = chart();
  assert.ok(!/<rect key="pool"|width="[3-9]\d\d[^"]*" height="\d+(\.\d+)?" rx=/.test(html));
  assert.match(html, /<clipPath id="[^"]+-goo-floor">/);
});

test('a selected bar is the signal palette, in its own goo, with no face underneath', () => {
  const html = chart(gooey(), {defaultSelected: 2});
  assert.match(html, /filter="url\(#[^)]+-goo-signal\)"/);
  assert.ok(html.includes(palettes.moss[2]), 'iris selects in moss');
  const face = html.split('-goo-face)">')[1].split('</g>')[0];
  assert.equal(face.match(/<rect /g)?.length, 4, 'two bars × body and head; the selected bar is not in the face');
});

test('under reduced motion there is no filter; the liquid is plain shapes', () => {
  const html = chart(gooey(), {motion: 'reduced'});
  assert.ok(!html.includes('<filter'));
  assert.match(html, /-goo-face|<rect/);
});
