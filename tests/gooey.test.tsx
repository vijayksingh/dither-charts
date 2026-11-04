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

test('bars are liquid in one lit goo: blur, threshold, and a light rim on the merged silhouette', () => {
  const html = chart();
  assert.match(html, /<feGaussianBlur in="SourceGraphic" stdDeviation="6"/);
  assert.match(html, /0 0 0 18 -7/);
  assert.match(html, new RegExp(`<feFlood flood-color="${palettes.iris[4]}" flood-opacity="0.85">`));
  assert.match(html, /<g fill="[^"]+" filter="url\(#[^)]+-goo-face\)"/);
});

test('the value edge is crisp: drawn outside the goo, exactly at each value', () => {
  const html = chart();
  const crisp = html.split('-goo-face)"')[1].split('</g></g>')[1];
  assert.equal(crisp.match(/data-dc-value-edge="true"/g)?.length, 3);
});

test('merge puts the bars in one pool; without it there is none', () => {
  assert.match(chart(), /<rect x="[^"]+" y="[^"]+" width="[^"]+" height="6" rx="3"/);
  assert.ok(!/height="6" rx="3"/.test(chart(gooey({merge: false}))));
});

test('a selected bar rises in the signal palette, in its own goo', () => {
  const html = chart(gooey(), {defaultSelected: 2});
  assert.match(html, /filter="url\(#[^)]+-goo-signal\)"/);
  assert.ok(html.includes(palettes.moss[2]), 'iris selects in moss');
});

test('under reduced motion there is no filter; the liquid is plain shapes', () => {
  const html = chart(gooey(), {motion: 'reduced'});
  assert.ok(!html.includes('<filter'));
  assert.match(html, /data-dc-value-edge/);
});
