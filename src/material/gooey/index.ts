import {compose} from '../compose';
import {base, tuned, type GooeyOptions} from './base';
import {bars} from './bars';
import {calendar} from './calendar';
import {line} from './line';

export {GOOEY} from './base';
export type {GooeyOptions, GooeyTune} from './base';

/** Gooey for one chart: import only the slice a chart draws. Each call is a fresh material. */
export const gooeyBars = (options?: GooeyOptions) => compose('gooey', base, [bars(tuned(options))]);
export const gooeyLine = (options?: GooeyOptions) => compose('gooey', base, [line(tuned(options))]);
export const gooeyCalendar = (options?: GooeyOptions) => compose('gooey', base, [calendar(tuned(options))]);
/** Every shape. */
export function gooey(options?: GooeyOptions) {
  const t = tuned(options);
  return compose('gooey', base, [bars(t), line(t), calendar(t)]);
}

/** The default gooey material: every behaviour on. */
export const goo = /* @__PURE__ */ gooey();
