import {compose} from '../compose';
import {base} from './base';
import {bars} from './bars';
import {calendar} from './calendar';
import {donut} from './donut';
import {line} from './line';
import {ranked} from './ranked';

export {SOLID} from './base';

/** Solid for one chart: import only the slice a chart draws. */
export const solidBars = /* @__PURE__ */ compose('solid', base, [bars]);
export const solidLine = /* @__PURE__ */ compose('solid', base, [line]);
export const solidCalendar = /* @__PURE__ */ compose('solid', base, [calendar]);
export const solidRanked = /* @__PURE__ */ compose('solid', base, [ranked]);
export const solidDonut = /* @__PURE__ */ compose('solid', base, [donut]);
/** Every shape: the fallback reference for any chart. */
export const solid = /* @__PURE__ */ compose('solid', base, [bars, line, calendar, ranked, donut]);
