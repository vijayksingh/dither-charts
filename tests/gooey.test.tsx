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

/** The liquid body paths: start at a bottom corner, end closed. */
const bodies = (html: string) => [...html.matchAll(/<path d="(M[^"]+Z)" fill="url\(#[^"]+-liquid-(face|signal|lift\d+)\)"/g)].map((m) => m[1]);

test('each column is a liquid level: a square-shouldered body, no round head', () => {
  const html = chart();
  assert.equal(bodies(html).length, 3);
  assert.ok(!/<rect[^>]*rx="1[0-9]"/.test(html), 'no pill-shaped bars');
  // Only the two small foot corners are arcs; the top is a surface line.
  for (const d of bodies(html)) assert.equal(d.match(/A/g)?.length, 2);
});

test('the surface meets the walls exactly at the value and only dips between them', () => {
  for (const d of bodies(chart())) {
    const ys = [...d.matchAll(/L([\d.]+) ([\d.]+)/g)].map((m) => Number(m[2]));
    const surface = ys.slice(0, 11); // the eleven surface points, wall to wall
    const wall = surface[0];
    assert.equal(surface[10], wall, 'both walls at the same level');
    assert.ok(surface.every((y) => y >= wall - 1e-9), 'never above the value');
  }
});

test('the liquid is lit from above: light under the surface, deepening to the base', () => {
  const html = chart();
  assert.match(html, new RegExp(`<stop offset="0" stop-color="${palettes.iris[3]}"></stop><stop offset="0.3" stop-color="${palettes.iris[2]}"></stop><stop offset="1" stop-color="${palettes.iris[1]}">`));
});

test('no value line is drawn on top of the liquid', () => {
  assert.ok(!chart().includes('data-dc-value-edge'));
});

test('a selected column holds the signal liquid', () => {
  const html = chart(gooey(), {defaultSelected: 2});
  assert.match(html, /fill="url\(#[^"]+-liquid-signal\)"/);
  assert.ok(html.includes(palettes.moss[2]), 'iris selects in moss');
});

test('at rest nothing uses the goo filter', () => {
  assert.ok(!chart().includes('<filter'));
});
