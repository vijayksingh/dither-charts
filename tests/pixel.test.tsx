import assert from 'node:assert/strict';
import test from 'node:test';
import {renderToStaticMarkup} from 'react-dom/server';
import {BarChart} from '../src/charts/BarChart';
import {pixel, PIXEL} from '../src/material/pixel';
import {palettes} from '../src/palettes';

const days = [
  {day: 'Mon', lessons: 30},
  {day: 'Tue', lessons: 21},
  {day: 'Wed', lessons: 47},
];
const material = pixel();
const chart = (extra = {}) => renderToStaticMarkup(<BarChart data={days} x="day" y="lessons" title="Lessons" material={material} palette="tide" {...extra} />);
const pixels = (html: string) => [...html.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="8" height="([\d.]+)" fill="([^"]+)"( opacity="([\d.]+)")?/g)].map((m) => ({x: +m[1], y: +m[2], h: +m[3], fill: m[4], opacity: m[6] ? +m[6] : 1}));

test('bars are drawn in visible 8px pixels, three across', () => {
  const px = pixels(chart());
  assert.ok(px.length > 30);
  assert.ok(px.every((p) => p.h <= PIXEL.size));
  const xs = [...new Set(px.map((p) => p.x))].sort((a, b) => a - b);
  // The first bar: three columns exactly one pixel apart, then a gap to the next bar.
  assert.deepEqual([xs[1] - xs[0], xs[2] - xs[1]], [PIXEL.size, PIXEL.size]);
  assert.ok(xs[3] - xs[2] > PIXEL.size);
});

test('shaded like a sprite: lighter left column, darker right, lit top with softened corners', () => {
  const html = chart();
  const t = palettes.tide;
  assert.ok(html.includes(`color-mix(in oklab, ${t[2]}, ${t[3]} 30%)`), 'left column a step lighter');
  assert.ok(html.includes(`color-mix(in oklab, ${t[2]}, ${t[1]} 45%)`), 'right column a step darker');
  const lit = pixels(html).filter((p) => p.fill === `color-mix(in oklab, ${t[2]}, ${t[3]} 60%)`);
  assert.ok(lit.some((p) => p.opacity === 0.5), 'top corners softened');
  assert.ok(lit.some((p) => p.opacity === 1), 'top middle fully lit');
});

test('a value between pixels shows its remainder as a shorter pixel, never rounded away', () => {
  assert.ok(pixels(chart()).some((p) => p.h > 0 && p.h < PIXEL.size));
});

test('a selected bar is drawn in the signal palette', () => {
  assert.ok(chart({defaultSelected: 1}).includes(palettes.ember[2]));
});

test('at rest, with no pointer, there is no light over the pixels', () => {
  assert.ok(!chart().includes('pointer-events="none"><rect'));
});
