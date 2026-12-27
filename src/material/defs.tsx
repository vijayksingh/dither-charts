import {createContext, useContext, type ReactNode} from 'react';
import {rampFor, SIGNAL, type Palette} from './ramp';
import type {Material, Ramp} from './types';

/**
 * Shared defs (review §2): patterns and filters are keyed by (material,
 * palette, pitch), not by chart, so twenty charts in one palette share one set.
 * `url(#id)` resolves across SVGs in one document; shadow DOM breaks that,
 * so each shadow root needs its own <ChartDefs>.
 */
export const defsPrefix = (material: Material, ramp: Ramp, pitch: number) => `dc-${material.name}-${ramp.name}-${pitch}`;
const PITCH = 2;

const Provided = /* @__PURE__ */ createContext<ReadonlySet<string>>(new Set());

export interface ChartDefsProps {
  materials: readonly Material<any, any>[];
  /** The palettes your charts use. Their selection colors are included. */
  palettes: readonly Palette[];
  children?: ReactNode;
}
/** Optional. Wrap a page that has many charts, and they share one set of patterns instead of drawing one each. */
export function ChartDefs({materials, palettes, children}: ChartDefsProps) {
  const keys = new Set<string>();
  const defs: ReactNode[] = [];
  // For both kinds of page: a chart's own background decides which it uses.
  const ramps = palettes.flatMap((p) => [p, typeof p === 'string' ? SIGNAL[p] : ('ember' as const)]).flatMap((p) => [rampFor(p), rampFor(p, true)]);
  for (const material of materials) {
    if (!material.defs) continue;
    for (const ramp of ramps) {
      const prefix = defsPrefix(material, ramp, PITCH);
      if (keys.has(prefix)) continue;
      keys.add(prefix);
      defs.push(<g key={prefix}>{material.defs(ramp, PITCH, prefix)}</g>);
    }
  }
  return (
    <Provided.Provider value={keys}>
      <svg aria-hidden width={0} height={0} style={{position: 'absolute'}}>
        <defs>{defs}</defs>
      </svg>
      {children}
    </Provided.Provider>
  );
}

/**
 * The defs a chart must draw itself: those no <ChartDefs> above it provides.
 * Without a provider every chart draws its own, which is correct but heavier.
 */
export function useMissingDefs(material: Material, ramps: Ramp[], pitch: number): ReactNode {
  const provided = useContext(Provided);
  if (!material.defs) return null;
  const missing = ramps.filter((r) => !provided.has(defsPrefix(material, r, pitch)));
  if (!missing.length) return null;
  return <defs>{missing.map((r) => <g key={r.name}>{material.defs!(r, pitch, defsPrefix(material, r, pitch))}</g>)}</defs>;
}
