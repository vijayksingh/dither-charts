import assert from 'node:assert/strict';
import test from 'node:test';
import {renderToStaticMarkup} from 'react-dom/server';
import {CalendarChart} from '../src/charts/CalendarChart';
import {dither} from '../src/material/dither';
import {solid} from '../src/material/solid';
import {gooey} from '../src/material/gooey';
import {pixel, PIXEL} from '../src/material/pixel';
import {palettes} from '../src/palettes';
import type {Material} from '../src/material/types';

// Two weeks from Wednesday 4 Nov, so the first column starts mid-week. Fri 6 and Tue 10 are empty.
const values = [1, 3, 0, 5, 8, 2, 0, 4, 6, 7, 1, 3, 2, 8];
const days = values.map((lessons, i) => ({day: `2026-11-${String(4 + i).padStart(2, '0')}`, lessons}));
const t = palettes.tide;
const e = palettes.ember;
const chart = (material: Material<any, any>, extra = {}) =>
  renderToStaticMarkup(<CalendarChart data={days} x="day" y="lessons" max={8} title="Lessons" unit="lessons" material={material} palette="tide" {...extra} />);

test('a calendar is one keyboard stop with a mark per day, empty days included', () => {
  const html = chart(solid);
  assert.equal(html.match(/tabindex="0"/g)?.length, 1);
  assert.match(html, /aria-label="Lessons\. Use up and down arrow keys to move by day, left and right by week, Enter to select\."/);
  assert.equal(html.match(/data-dc-mark="true"/g)?.length, days.length);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /<span class="bar-readout-label">total lessons<\/span>/);
  assert.match(html, />Mon<\/text>/);
  assert.match(html, />Nov<\/text>/);
});

test('weeks are columns and weekdays rows: Wednesday 4 Nov sits on the third row', () => {
  const html = chart(solid);
  const hits = [...html.matchAll(/data-dc-mark="true" x="([\d.]+)" y="([\d.]+)"/g)].map((m) => [+m[1], +m[2]]);
  assert.equal(hits[0][0], hits[4][0], 'Wed to Sun share a column');
  assert.equal(hits[5][1], hits[0][1] - 2 * 32, 'Mon 9 Nov starts the next column, two rows above Wednesday');
  assert.ok(hits[5][0] > hits[0][0]);
});

test('the legend runs less → more, drawn by the material', () => {
  for (const material of [dither, solid, gooey(), pixel()]) {
    const html = chart(material);
    assert.match(html, /<g data-dc-legend="true"><text[^>]*>less<\/text><g transform="translate\([\d.]+ [\d.]+\)">/, material.name);
    assert.match(html, />more<\/text><\/g>/, material.name);
  }
});

test('dither: density is the value, each day a flat tone under a lit cap, no shadow side', () => {
  const html = chart(dither);
  const patterns = new Set([...html.matchAll(/fill="url\(#(dc-dither-tide-2-\d-\d+)\)"/g)].map((m) => m[1]));
  assert.ok(patterns.size >= 5, `${patterns.size} densities`);
  // The cap: a pitch-tall row on top of every non-empty day.
  const caps = [...html.matchAll(/<rect x="[\d.]+" y="[\d.]+" width="24" height="2" fill="([^"]+)"/g)];
  assert.equal(caps.length, values.filter(Boolean).length);
  assert.ok(!html.includes('l6 -6V'), 'no oblique shadow side');
  // Highs stay below near-white: the top tone never reaches the highlight stop.
  assert.ok(!new RegExp(`<rect[^>]*fill="${t[4]}"`).test(html));
});

test('pixel: 3×3 tiles of 8px pixels, one lit pixel from step 2 up, empty days a socket pixel', () => {
  const html = chart(pixel());
  const P = PIXEL.size;
  const tiles = [...html.matchAll(/<rect x="[\d.]+" y="[\d.]+" width="24" height="24" fill="([^"]+)"/g)];
  assert.equal(tiles.length, values.filter(Boolean).length);
  const sockets = html.match(/width="8" height="8" fill="color-mix\(in oklab, currentColor 9%, transparent\)"/g) ?? [];
  assert.equal(sockets.length, values.filter((v) => !v).length + 1, 'two empty days and the legend’s empty swatch');
  const lit = html.match(new RegExp(`width="${P}" height="${P}" fill="color-mix\\(in oklab, [^"]+, ${t[4]} 30%\\)"`, 'g')) ?? [];
  assert.equal(lit.length, values.filter((v) => v > 2).length);
});

test('solid: five flat steps', () => {
  const html = chart(solid);
  const fills = new Set([...html.matchAll(/<rect x="[\d.]+" y="[\d.]+" width="24" height="24" rx="3" fill="([^"]+)"/g)].map((m) => m[1]));
  assert.equal(fills.size, 5);
  assert.ok(fills.has(t[1]) && fills.has(t[2]) && fills.has(t[3]));
});

test('gooey: each day a vessel; the liquid level is the value, in one light field per row', () => {
  const html = chart(gooey());
  const wells = html.match(/<rect x="[\d.]+" y="[\d.]+" width="23" height="23" rx="4"/g) ?? [];
  assert.equal(wells.length, days.length);
  const liquids = [...html.matchAll(/<path d="(M[^"]+Z)" fill="url\(#[^"]+-liquid-r([\d.]+)\)"/g)];
  assert.equal(liquids.length, values.filter(Boolean).length);
  assert.equal(html.match(/<linearGradient id="[^"]+-liquid-r[\d.]+" gradientUnits="userSpaceOnUse"/g)?.length, 7);
  // A fuller vessel has a higher surface: compare an 8 with a 1 on the same row.
  const top = (d: string) => Math.min(...[...d.matchAll(/L[\d.]+ ([\d.]+)/g)].map((m) => +m[1]));
  const [, eight, eightRow] = liquids[3]; // Sun 8 Nov
  const [, one, oneRow] = liquids[0]; // Wed 4 Nov
  assert.ok(top(eight) - +eightRow < top(one) - +oneRow);
});

test('a selected day takes the signal palette at the same value', () => {
  // Sun 8 Nov, 8 lessons: the top of the scale.
  const signal: [Material<any, any>, RegExp][] = [
    [dither, /<rect[^>]*fill="url\(#dc-dither-ember-2-/],
    [solid, new RegExp(`width="24" height="24" rx="3" fill="${e[3]}"`)],
    [pixel(), new RegExp(`width="24" height="24" fill="${e[3]}"`)],
    [gooey(), /fill="url\(#[^"]+-liquid-s[\d.]+\)"/],
  ];
  for (const [material, mark] of signal) {
    const html = chart(material, {defaultSelected: 4});
    assert.match(html, /data-selected="true"/, material.name);
    assert.match(html, mark, `${material.name} draws the selected day in ember`);
    assert.doesNotMatch(chart(material), mark, `${material.name} uses no ember at rest`);
  }
});
