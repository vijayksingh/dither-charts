import {compose} from '../compose';
import {base} from './base';
import {bars} from './bars';
import {calendar} from './calendar';
import {donut} from './donut';
import {line} from './line';
import {ranked} from './ranked';

export {PIXEL} from './base';

/** Pixel for one chart: import only the slice a chart draws. Each call is a fresh material. */
export const pixelBars = () => compose('pixel', base, [bars]);
export const pixelLine = () => compose('pixel', base, [line]);
export const pixelCalendar = () => compose('pixel', base, [calendar]);
export const pixelRanked = () => compose('pixel', base, [ranked]);
export const pixelDonut = () => compose('pixel', base, [donut]);
/** Every shape. */
export const pixel = () => compose('pixel', base, [bars, line, calendar, ranked, donut]);
