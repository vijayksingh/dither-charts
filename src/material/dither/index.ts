import {compose} from '../compose';
import {base} from './base';
import {bars} from './bars';
import {calendar} from './calendar';
import {line} from './line';

export {DITHER} from './base';
export type {DitherMemory} from './bars';
export type {DitherGroup} from './line';

/** Dither for one chart: import only the slice a chart draws. */
export const ditherBars = /* @__PURE__ */ compose('dither', base, [bars]);
export const ditherLine = /* @__PURE__ */ compose('dither', base, [line]);
export const ditherCalendar = /* @__PURE__ */ compose('dither', base, [calendar]);
/** Every shape. */
export const dither = /* @__PURE__ */ compose('dither', base, [bars, line, calendar]);
