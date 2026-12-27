import type {Palette} from '../material/ramp';
import type {PaletteName} from '../palettes';

/** Palettes for marks side by side, ordered so neighbours differ in hue. */
const HUES: readonly PaletteName[] = ['iris', 'tide', 'moss', 'phosphor', 'ember', 'riso'];

/** One palette per series: the ones given, or the chart's own and then the rest of the wheel after it. A stride of 2 sets three or fewer further apart, for marks too small to carry a pattern. */
export function seriesPalettes(count: number, palette: Palette, palettes?: readonly Palette[], stride = 1): Palette[] {
  const start = typeof palette === 'string' ? HUES.indexOf(palette as PaletteName) : -1;
  const wheel: readonly Palette[] = palettes?.length ? palettes : start >= 0 ? Array.from({length: HUES.length / stride}, (_, i) => HUES[(start + i * stride) % HUES.length]) : [palette, ...HUES];
  return Array.from({length: count}, (_, i) => wheel[i % wheel.length]);
}

export interface LegendItem {
  key: string;
  name: string;
  /** Any SVG fill. */
  fill: string;
  value?: string;
}

/** The series by name. Pressing one isolates it; pressing it again brings the rest back. */
export function Legend({items, picked, onPick, label}: {items: readonly LegendItem[]; picked: string | null; onPick: (key: string | null) => void; label: string}) {
  return (
    // The plot around it reads the arrow keys and Enter; these are the buttons' own.
    <div className="dc-legend" role="group" aria-label={label} onKeyDown={(e) => e.stopPropagation()}>
      {items.map(({key, name, fill, value}) => (
        <button key={key} type="button" aria-pressed={picked === key} data-dimmed={(picked !== null && picked !== key) || undefined} onClick={() => onPick(picked === key ? null : key)}>
          <svg width={12} height={12} aria-hidden>
            <rect width={12} height={12} fill={fill} />
          </svg>
          <span>{name}</span>
          {value !== undefined && <span className="dc-legend-value">{value}</span>}
        </button>
      ))}
    </div>
  );
}
