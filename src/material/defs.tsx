import {createContext, useContext, type ReactNode} from 'react';
import type {Material, Ramp} from './types';

/**
 * Shared defs (review §2): patterns and filters are keyed by (material,
 * palette, pitch), not by chart, so twenty charts in one palette share one set.
 * `url(#id)` resolves across SVGs in one document; shadow DOM breaks that,
 * so each shadow root needs its own <ChartDefs>.
 */
export const defsPrefix = (material: Material, ramp: Ramp, pitch: number) => `dc-${material.name}-${ramp.name}-${pitch}`;

const Provided = createContext<ReadonlySet<string>>(new Set());

/** Render once near the page root with the materials and palettes in use. */
export function ChartDefs({materials, ramps, pitch = 2, children}: {materials: Material[]; ramps: Ramp[]; pitch?: number; children?: ReactNode}) {
  const keys = new Set<string>();
  const defs: ReactNode[] = [];
  for (const material of materials) {
    if (!material.defs) continue;
    for (const ramp of ramps) {
      const prefix = defsPrefix(material, ramp, pitch);
      keys.add(prefix);
      defs.push(<g key={prefix}>{material.defs(ramp, pitch, prefix)}</g>);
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
