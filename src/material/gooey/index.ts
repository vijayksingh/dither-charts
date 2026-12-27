import {compose} from '../compose';
import {base, tuned, type GooeyOptions} from './base';
import {bars} from './bars';
import {calendar} from './calendar';
import {donut} from './donut';
import {line} from './line';
import {ranked} from './ranked';

export {GOOEY} from './base';
export type {GooeyOptions, GooeyTune} from './base';

const t = /* @__PURE__ */ tuned();

/** Gooey for one chart: import only the slice a chart draws. */
export const gooeyBars = /* @__PURE__ */ compose('gooey', base, [/* @__PURE__ */ bars(t)]);
export const gooeyLine = /* @__PURE__ */ compose('gooey', base, [/* @__PURE__ */ line(t)]);
export const gooeyCalendar = /* @__PURE__ */ compose('gooey', base, [/* @__PURE__ */ calendar(t)]);
export const gooeyRanked = /* @__PURE__ */ compose('gooey', base, [/* @__PURE__ */ ranked(t)]);
export const gooeyDonut = /* @__PURE__ */ compose('gooey', base, [/* @__PURE__ */ donut(t)]);

/** Gooey with your own options, for every shape. Make it once, outside your component. */
export function createGooey(options?: GooeyOptions) {
  const own = tuned(options);
  return compose('gooey', base, [bars(own), line(own), calendar(own), ranked(own), donut(own)]);
}
/** Every shape. */
export const gooey = /* @__PURE__ */ createGooey();
