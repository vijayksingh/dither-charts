import {open, sleep} from './page';
import assert from 'node:assert/strict';
import test from 'node:test';
import {BarChart, CalendarChart, DonutChart, ForecastChart, MatrixChart, StackedChart, gooey} from '../src';

/* What a person meets: the keys, what is read out, what an app is told, and how jelly moves. */

const cups = [{day: 'Mon', cups: 30}, {day: 'Tue', cups: null}, {day: 'Wed', cups: 50}, {day: 'Thu', cups: 20}];
const say = (v: number) => `${v}`;

test('the arrow keys read each value, and a missing one is not a zero', async () => {
  const page = await open(<BarChart data={cups} x="day" y="cups" unit="cups" title="Cups" format={say} appearance="dark" />);
  assert.deepEqual(page.value(), ['100', 'total cups']);
  await page.key('ArrowRight');
  assert.equal(page.said(), 'Mon: 30 cups');
  assert.deepEqual(page.value(), ['30', 'Mon']);
  await page.key('ArrowRight');
  assert.equal(page.said(), 'Tue: no data');
  await page.key('End');
  assert.equal(page.said(), 'Thu: 20 cups');
  await page.key('ArrowRight');
  assert.equal(page.said(), 'Thu: 20 cups');
  await page.key('Home');
  assert.equal(page.said(), 'Mon: 30 cups');
  page.close();
});

test('Enter selects and lets go again, and the app is told the name and the row', async () => {
  const told: unknown[] = [];
  const page = await open(<BarChart data={cups} x="day" y="cups" title="Cups" appearance="dark" onSelectedChange={(key, row) => told.push([key, row])} />);
  await page.key('End');
  await page.key('Enter');
  assert.match(page.said(), /, selected$/);
  await page.key('Enter');
  assert.doesNotMatch(page.said(), /selected/);
  assert.deepEqual(told, [['Thu', cups[3]], [null, null]]);
  page.close();
});

test('a selection the app controls changes only when the app changes it', async () => {
  const chart = (selected: string | null) => <BarChart data={cups} x="day" y="cups" title="Cups" format={say} appearance="dark" selected={selected} />;
  const page = await open(chart('Wed'));
  assert.deepEqual(page.value(), ['50', 'Wed']);
  await page.key('Home');
  await page.key('Enter');
  assert.doesNotMatch(page.said(), /selected/);
  await page.show(chart('Mon'));
  assert.match(page.said(), /, selected$/);
  page.close();
});

test('a calendar moves by day up and down, and by week left and right', async () => {
  const days = Array.from({length: 14}, (_, i) => ({date: `2026-11-${String(4 + i).padStart(2, '0')}`, lessons: i}));
  const page = await open(<CalendarChart data={days} x="date" y="lessons" unit="lessons" title="Lessons" appearance="dark" />);
  await page.key('Home');
  assert.match(page.said(), /^Wednesday,? 4 November 2026: 0 lessons$/);
  await page.key('ArrowDown');
  assert.match(page.said(), /^Thursday,? 5 November 2026: 1 lessons$/);
  await page.key('ArrowRight');
  assert.match(page.said(), /^Thursday,? 12 November 2026: 8 lessons$/);
  page.close();
});

test('a donut reads a value with its share', async () => {
  const page = await open(<DonutChart data={[{kind: 'Tea', n: 1}, {kind: 'Coffee', n: 3}]} x="kind" y="n" title="Drinks" appearance="dark" />);
  await page.key('End');
  assert.equal(page.said(), 'Coffee: 3, 75%');
  page.close();
});

test('a series is picked in the legend, and pressed again it lets go', async () => {
  const picked: (string | null)[] = [];
  const page = await open(<StackedChart data={[{day: 'Mon', read: 10, watch: 30}, {day: 'Tue', read: 20, watch: 5}]} x="day" y={['read', 'watch']} names={{read: 'Reading', watch: 'Video'}} title="Screen time" format={say} appearance="dark" onSeriesChange={(key) => picked.push(key)} />);
  assert.equal(page.value()[0], '65');
  await page.press('Video');
  assert.deepEqual(page.value(), ['35', 'Video, total']);
  await page.press('Video');
  assert.equal(page.value()[0], '65');
  assert.deepEqual(picked, ['watch', null]);
  page.close();
});

test('pressing a column of a matrix ranks by it', async () => {
  const page = await open(<MatrixChart data={[{model: 'A', code: 50, maths: 90}, {model: 'B', code: 70, maths: 60}]} x="model" y={['code', 'maths']} title="Scores" format={say} appearance="dark" />);
  await page.press('code');
  assert.deepEqual(page.value(), ['70', 'B, code']);
  await page.press('maths');
  assert.deepEqual(page.value(), ['90', 'A, maths']);
  page.close();
});

test('a forecast has sliders for the limit and for the day it starts from', async () => {
  const data = Array.from({length: 30}, (_, i) => ({date: `2026-11-${String(i + 1).padStart(2, '0')}`, gb: 100 + i * 3}));
  const limits: number[] = [], from: string[] = [];
  const page = await open(<ForecastChart data={data} x="date" y="gb" unit="GB" title="Storage" defaultLimit={300} onLimitChange={(v) => limits.push(v)} onFromChange={(day) => from.push(day)} appearance="dark" />);
  await page.key('ArrowUp', '.dc-forecast-limit');
  assert.equal(limits.length, 1);
  assert.ok(limits[0] > 300, `${limits[0]} is above 300`);
  assert.equal(Number(page.find('.dc-forecast-limit').getAttribute('aria-valuenow')), limits[0]);
  await page.key('ArrowLeft', '.dc-forecast-day');
  assert.deepEqual(from, ['2026-11-29']);
  page.close();
});

/* ── Jelly ─────────────────────────────────────────────── */

/** The outline of the first bar: its points, and the height its top reaches. */
const outline = (page: Awaited<ReturnType<typeof open>>) => {
  const d = page.all('.dc-plot svg path').map((p) => p.getAttribute('d')!).find((each) => each.endsWith('Z'))!;
  const points = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  return {d, top: Math.min(...points.map((p) => p[1]))};
};

test('a touched bar sways, its top stays on the value, and it comes to rest as it was', async () => {
  const page = await open(<BarChart data={cups} x="day" y="cups" title="Cups" material={gooey} appearance="dark" motion="full" />);
  const rest = outline(page);
  await page.key('Home');
  let moved = 0;
  for (let i = 0; i < 20; i++) {
    await sleep(20);
    const now = outline(page);
    if (now.d !== rest.d) moved++;
    assert.ok(Math.abs(now.top - rest.top) < 0.05, `the top moved from ${rest.top} to ${now.top}`);
  }
  assert.ok(moved > 3, `it moved in ${moved} of 20 looks`);
  await sleep(1800);
  assert.equal(outline(page).d, rest.d);
  page.close();
});

test('with reduced motion a touched bar holds still', async () => {
  const page = await open(<BarChart data={cups} x="day" y="cups" title="Cups" material={gooey} appearance="dark" motion="reduced" />);
  const rest = outline(page);
  await page.key('Home');
  for (let i = 0; i < 5; i++) {
    await sleep(20);
    assert.equal(outline(page).d, rest.d);
  }
  page.close();
});
