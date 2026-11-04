import assert from 'node:assert/strict';
import test from 'node:test';
import {renderToStaticMarkup} from 'react-dom/server';
import {App} from '../demo/App';

const html = renderToStaticMarkup(<App />);

test('the bar chart page shows a titled fortnight with its total', () => {
  assert.match(html, /<h2 class="bar-title">Lessons completed<\/h2>/);
  assert.match(html, /9 – 22 Nov/);
  assert.equal(html.match(/<g data-dc-mark="true"/g)?.length, 14);
  assert.match(html, /<span class="bar-readout-label">total lessons<\/span>/);
});

test('the plot is one keyboard stop that explains its keys', () => {
  assert.match(html, /class="bar-plot" tabindex="0" role="group" aria-label="Lessons completed\. Use arrow keys to move between days, Enter to select\."/);
  assert.match(html, /aria-live="polite"/);
});

test('bars are lit material: a light field front, a highlight cap and a shadow side', () => {
  const bar = html.split('<g data-dc-mark="true">')[1].split('</g>')[0];
  assert.match(bar, /fill="var\(--px-shadow\)"/);
  assert.match(bar, /fill="var\(--px-highlight\)"/);
  // Several distinct field bands: higher cells are lit more.
  const bands = new Set([...bar.matchAll(/fill="url\(#m[^"]*-(\d+-\d+)\)"/g)].map((m) => m[1]));
  assert.ok(bands.size >= 3, `expected a graded light field, got ${[...bands]}`);
});
