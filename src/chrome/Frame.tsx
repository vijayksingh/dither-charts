import type {HTMLAttributes, ReactNode} from 'react';
import {TickNumber} from '../tick-number';
import type {LinearScale} from '../scales';

/**
 * The chart frame every chart shares: title, score-counter readout, the plot
 * as one keyboard stop, and a live region. Charts supply only the SVG.
 */
export interface FrameProps {
  title: string;
  caption?: ReactNode;
  material: string;
  kind: string;
  readout: {value: number; digits: number; decimals?: number; label: string};
  plotProps: HTMLAttributes<HTMLDivElement>;
  /** How the keys work, appended to the plot's label. */
  keys: string;
  live: string;
  children: ReactNode;
}

export function Frame({title, caption, material, kind, readout, plotProps, keys, live, children}: FrameProps) {
  return (
    <figure className={`dc bar-chart ${kind}-chart`} data-material={material}>
      <header className="bar-head">
        <div>
          <h2 className="bar-title">{title}</h2>
          {caption && <p className="bar-caption">{caption}</p>}
        </div>
        <div className="bar-readout">
          <TickNumber className="bar-value" value={readout.value} digits={readout.digits} decimals={readout.decimals} />
          <span className="bar-readout-label">{readout.label}</span>
        </div>
      </header>
      <div className="bar-plot" {...plotProps} aria-label={`${title}. ${keys}`}>
        {children}
      </div>
      <p className="visually-hidden" aria-live="polite">
        {live}
      </p>
    </figure>
  );
}

/** Horizontal gridlines with value labels; the zero line is the baseline rule. */
export function YGrid({scale, x, width}: {scale: LinearScale; x: number; width: number}) {
  return (
    <>
      {scale.ticks.map((t) => (
        <g key={t}>
          <rect x={x} y={Math.round(scale(t))} width={width} height={1} fill={t === 0 ? 'var(--dc-rule)' : 'var(--dc-grid)'} />
          <text x={x - 8} y={scale(t) + 3} textAnchor="end" className="bar-tick">
            {t}
          </text>
        </g>
      ))}
    </>
  );
}
