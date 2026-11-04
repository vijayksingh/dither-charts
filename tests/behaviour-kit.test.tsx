import assert from 'node:assert/strict';
import test from 'node:test';
import {renderToStaticMarkup} from 'react-dom/server';
import {KitSpecimen as App} from '../demo/KitSpecimen';

const html = renderToStaticMarkup(<App />);

/** Filmstrip frames as the reader sees them: each mark's rects as {top row, fill level or 'edge'}. */
function frames(strip: number) {
  const svg = html.split('class="specimen film"')[strip + 1].split('</svg>')[0];
  return svg
    .split('<g data-dc-mark="true">')
    .slice(1)
    .map((g) =>
      [...g.split("</g>")[0].matchAll(/y="([\d.]+)"[^>]*fill="([^"]+)"/g)].map(([, y, fill]) => ({
        top: (120 - Number(y)) / 2,
        level: fill === 'var(--dc-edge)' ? 'edge' : Number(fill.match(/-(\d+)\)$/)?.[1]),
      })),
    );
}

test('the specimen renders the clock and both dissolve views', () => {
  assert.match(html, /Dither Charts · behaviour kit/);
  assert.match(html, /stepClock/);
  assert.match(html, /Grow · \d+ ticks/);
  assert.match(html, /Shrink · \d+ ticks/);
});

test('a growing value: the edge leads and density fills in behind it', () => {
  const grow = frames(0);
  assert.deepEqual(grow[0], [{top: 12, level: 44}, {top: 12, level: 'edge'}]);
  assert.deepEqual(grow.at(-1), [{top: 44, level: 44}, {top: 44, level: 'edge'}]);

  const mid = grow[6];
  const edge = mid.at(-1)!;
  const dissolving = mid.slice(1, -1);
  assert.equal(edge.level, 'edge');
  // The edge is above every dissolving row, and rows thin out toward it.
  assert.ok(dissolving.every((r) => r.top < edge.top));
  const levels = dissolving.map((r) => r.level as number);
  assert.ok(levels.length > 1);
  assert.deepEqual([...levels].sort((a, b) => b - a), levels);
});

test('a shrinking value takes as long and ends at the lower value', () => {
  const shrink = frames(1);
  assert.equal(shrink.length, frames(0).length);
  assert.deepEqual(shrink[0], [{top: 44, level: 44}, {top: 44, level: 'edge'}]);
  assert.deepEqual(shrink.at(-1), [{top: 12, level: 44}, {top: 12, level: 'edge'}]);
});

test('afterglow lights a mark at once and falls back one band per tick', () => {
  const steps = frames(2).map((f) => f[0].level);
  // rest, held, then release +1..+4; held stays below solid fill, which belongs to selection.
  assert.deepEqual(steps, [44, 60, 56, 52, 48, 44]);
  assert.match(html, /rest · held · \+1 · \+2 · \+3 · \+4/);
});

test('live marks are keyboard reachable phosphor targets with their value as a label', () => {
  assert.match(html, /<g data-dc-mark="true" data-glow="0"[^>]*tabindex="0" role="img" aria-label="Column 1: \d+%"/);
});

test('tick number rolls like a score counter, ones column first', () => {
  const rows = [...html.split('class="specimen film ticks"')[1].matchAll(/<li>(.*?)<\/li>/g)].map(([, li]) => li.replace(/<[^>]+>/g, ''));
  assert.deepEqual(rows, ['0412', '0413', '0424', '0535', '0546', '0557', '0567', '0577', '0587']);
  // The leading zero stays, dimmed.
  assert.match(html, /<li><span class="dim">0<\/span>/);
});

test('readouts announce the final value, not the rolling digits', () => {
  assert.match(html, /class="score">total <span class="num"[^>]*role="img" aria-label="0"/);
});
