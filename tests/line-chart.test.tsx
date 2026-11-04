import assert from 'node:assert/strict';
import test from 'node:test';
import {renderToStaticMarkup} from 'react-dom/server';
import {LineChart} from '../src/charts/LineChart';
import {dither} from '../src/material/dither';
import {solid} from '../src/material/solid';
import {gooey} from '../src/material/gooey';
import {pixel, PIXEL} from '../src/material/pixel';
import {palettes} from '../src/palettes';
import type {Material} from '../src/material/types';

const days = [
  {day: 'Mon 9 Nov', lessons: 31},
  {day: 'Tue 10 Nov', lessons: 23},
  {day: 'Wed 11 Nov', lessons: 48},
  {day: 'Thu 12 Nov', lessons: 12},
];
const t = palettes.tide;
const chart = (material: Material<any, any>, extra = {}) =>
  renderToStaticMarkup(<LineChart data={days} x="day" y="lessons" title="Lessons" unit="lessons" material={material} palette="tide" {...extra} />);

test('a line chart is one keyboard stop with a point per day', () => {
  const html = chart(solid);
  assert.match(html, /aria-label="Lessons\. Use arrow keys to move between points, Enter to select\."/);
  assert.equal(html.match(/<g data-dc-mark="true"/g)?.length, 4);
  assert.match(html, /<span class="bar-readout-label">total lessons<\/span>/);
});

test('dither: the area is a window onto the light field; its lit edge is a band inside it, and it has a shadow side', () => {
  const html = chart(dither);
  assert.match(html, /<clipPath id="[^"]+-field-0"><path d="M/);
  // The lit edge is drawn inside the window's clip, never as a stroke on top.
  assert.match(html, new RegExp(`<g clip-path="url\\(#[^)]+-line\\)"><path d="M[^"]+" fill="none" stroke="${t[4]}" stroke-width="6"`));
  assert.match(html, new RegExp(`<path d="M[^"]+l6 -6V[^"]+" fill="${t[1]}"`), 'shadow side at the right end');
});

test('pixel: the line is a stair-stepped path of whole 8px pixels, four columns per day', () => {
  const html = chart(pixel());
  const px = [...html.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="8" height="8" fill="([^"]+)"/g)].map((m) => ({x: +m[1], y: +m[2], fill: m[3]}));
  assert.ok(px.length > 40, `${px.length} pixels`);
  const x0 = Math.min(...px.map((p) => p.x));
  assert.ok(px.every((p) => (p.x - x0) % PIXEL.size === 0), 'every pixel on the 8px grid');
  assert.equal(new Set(px.map((p) => p.x)).size, 3 * 4 + 1, 'four pixel columns per day');
  assert.ok(px.some((p) => p.fill === t[3]), 'the line is lit');
});

test('gooey: the area is liquid lit from above; its surface is the line, with no line drawn on top', () => {
  const html = chart(gooey());
  assert.match(html, /<linearGradient id="[^"]+-liquid-body"/);
  assert.match(html, /fill="url\(#[^"]+-liquid-body\)"/);
  // The glint is faint and sits inside the surface: never a lid.
  assert.match(html, new RegExp(`stroke="${t[4]}" stroke-width="1.25" stroke-linecap="round" opacity="0.32"`));
  assert.ok(!html.includes('-liquid-goo'), 'nothing merges on a line');
});

test('solid: a flat area and a light edge', () => {
  const html = chart(solid);
  assert.match(html, new RegExp(`fill="${t[1]}"`));
  assert.match(html, new RegExp(`stroke="${t[3]}"`));
});

test('a selected day is marked in the signal palette', () => {
  const html = chart(solid, {defaultSelected: 2});
  assert.match(html, /data-selected="true"/);
  assert.ok(html.includes(palettes.ember[4]));
});
