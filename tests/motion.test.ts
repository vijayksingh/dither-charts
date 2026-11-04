import assert from 'node:assert/strict';
import test from 'node:test';
import {createTravel, DATA_TRAVEL} from '../src/engine/travel';
import {MOTION, staggerOf} from '../src/engine/motion';
import {GOOEY} from '../src/material/gooey';

const FRAME = 1 / 60;
const bars = 14;

/** Run a travel to rest, recording every frame. */
function run(from: number[], to: number[]) {
  const travel = createTravel(DATA_TRAVEL, false);
  travel.set(from, {cut: true});
  travel.set(to);
  const frames: number[][] = [];
  let t = 0;
  while (travel.step(FRAME)) {
    frames.push([...travel.x]);
    t += FRAME;
    if (t > 5) break;
  }
  return {frames, ms: t * 1000};
}

test('data never draws past its value, growing or shrinking', () => {
  const low = Array.from({length: bars}, (_, i) => 10 + i);
  const high = Array.from({length: bars}, (_, i) => 150 - i);
  for (const [from, to] of [[low, high], [high, low]]) {
    for (const frame of run(from, to).frames) {
      frame.forEach((x, i) => {
        const [lo, hi] = [Math.min(from[i], to[i]), Math.max(from[i], to[i])];
        assert.ok(x >= lo - 1e-9 && x <= hi + 1e-9, `bar ${i} drew ${x} outside ${lo}..${hi}`);
      });
    }
  }
});

test('a data change settles within the motion budget, stagger included, and stagger stays capped', () => {
  const grow = run(Array(bars).fill(0), Array(bars).fill(100));
  assert.ok(grow.ms <= MOTION.budget, `took ${grow.ms.toFixed(0)}ms`);
  assert.ok(staggerOf(bars) * (bars - 1) <= MOTION.staggerTotal + 1e-9);
});

test('closes are faster than opens', () => {
  const up = run(Array(bars).fill(0), Array(bars).fill(100));
  const down = run(Array(bars).fill(100), Array(bars).fill(0));
  assert.ok(down.ms < up.ms, `close ${down.ms.toFixed(0)}ms vs open ${up.ms.toFixed(0)}ms`);
});

test('a retarget mid-flight continues from where the bar is: no jump, no new wait', () => {
  const travel = createTravel(DATA_TRAVEL, false);
  travel.set([0], {cut: true});
  travel.set([100]);
  for (let i = 0; i < 6; i++) travel.step(FRAME);
  const mid = travel.x[0];
  travel.set([200]);
  travel.step(FRAME);
  assert.ok(travel.x[0] >= mid, 'no jump back');
  assert.ok(travel.x[0] > mid, 'keeps moving at once');
});

test('gooey selection and slosh fit their budgets', () => {
  const melt = Math.max(GOOEY.blob.trail + GOOEY.blob.duration, GOOEY.blob.duration * GOOEY.blob.fillAt + GOOEY.blob.fill, GOOEY.blob.drain);
  assert.ok(melt <= 400, `melt takes ${melt}ms`);
  // The body lags but lands with the head, so data arrives within budget; the beat is decoration inside the tail.
  assert.ok(MOTION.staggerTotal + MOTION.grow.duration <= MOTION.budget, 'data arrives within budget');
  assert.ok(3 * GOOEY.slosh.calm * 1000 <= MOTION.tail, 'the surface calms within the decoration tail');
});
