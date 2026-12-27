import {compose} from '../compose';
import {base} from './base';
import {bars} from './bars';
import {calendar} from './calendar';
import {donut} from './donut';
import {line} from './line';
import {ranked} from './ranked';

export {PIXEL} from './base';

/** Pixel for one chart: import only the slice a chart draws.  */
export const pixelBars = /* @__PURE__ */ compose('pixel', base, [bars]);
export const pixelLine = /* @__PURE__ */ compose('pixel', base, [line]);
export const pixelCalendar = /* @__PURE__ */ compose('pixel', base, [calendar]);
export const pixelRanked = /* @__PURE__ */ compose('pixel', base, [ranked]);
export const pixelDonut = /* @__PURE__ */ compose('pixel', base, [donut]);
/** Every shape. */
export const pixel = /* @__PURE__ */ compose('pixel', base, [bars, line, calendar, ranked, donut]);
