'use client';
/* The public surface (docs/API.md). Everything here is a promise; hooks, scales and painters stay private. */

export {BarChart, type BarChartProps} from './charts/BarChart';
export {LineChart, type LineChartProps} from './charts/LineChart';
export {RankedChart, type RankedChartProps} from './charts/RankedChart';
export {DonutChart, type DonutChartProps, type DonutVariant} from './charts/DonutChart';
export {CalendarChart, type CalendarChartProps} from './charts/CalendarChart';
export {ForecastChart, type ForecastChartProps} from './charts/ForecastChart';
export {StackedChart, type StackedChartProps, type StackedVariant} from './charts/StackedChart';
export {ScatterChart, type ScatterChartProps, type ScatterVariant} from './charts/ScatterChart';
export {RadarChart, type RadarChartProps, type RadarVariant} from './charts/RadarChart';
export {GaugeChart, type GaugeChartProps, type GaugeVariant} from './charts/GaugeChart';
export {MultiLineChart, type MultiLineChartProps} from './charts/MultiLineChart';
export {IntervalChart, type IntervalChartProps, type IntervalVariant} from './charts/IntervalChart';
export {MatrixChart, type MatrixChartProps, type MatrixVariant} from './charts/MatrixChart';
export {TraceChart, type TraceChartProps, type TraceVariant} from './charts/TraceChart';
export type {ChartVariant, Picture} from './charts/looks';

export {ChartHeader, ChartTitle, ChartCaption, ChartValue, ChartPlot, ChartNote, ChartReference} from './chart';
export type {ChartProps, SelectionProps, ChartTitleProps, ChartPlotProps, ChartReferenceProps} from './chart';
export {ChartDefs, type ChartDefsProps} from './material/defs';
export type {Accessor} from './accessor';
export type {MotionMode} from './engine/motion-mode';

export {dither, ditherBars, ditherLine, ditherRanked, ditherDonut, ditherCalendar} from './material/dither';
export {pixel, pixelBars, pixelLine, pixelRanked, pixelDonut, pixelCalendar} from './material/pixel';
export {gooey, gooeyBars, gooeyLine, gooeyRanked, gooeyDonut, gooeyCalendar, createGooey, type GooeyOptions} from './material/gooey';
export {solid, solidBars, solidLine, solidRanked, solidDonut, solidCalendar} from './material/solid';
export type {Material} from './material/types';

export {palettes, type PaletteName} from './palettes';
export type {Palette, PaletteColors} from './material/ramp';
