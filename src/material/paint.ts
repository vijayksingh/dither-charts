import {useReducer, useRef, type ReactNode} from 'react';
import {useTicks} from '../clock';
import {solid} from './solid';
import type {Mark, MarkState, Material, PaintContext} from './types';

/**
 * Runs a material over a chart's marks: per-mark memory, step, paint and group
 * paint. A shape the material doesn't declare is painted by `solid`, so every
 * material works on every chart (review §1: the explicit shape table).
 * Material payoffs run on the 15fps tick until every mark is at rest.
 */
export function usePaint(material: Material<any>, marks: readonly Mark[], states: readonly MarkState[], ctx: PaintContext): ReactNode {
  const memory = useRef<{material: Material<any>; byId: Map<string, unknown>}>({material, byId: new Map()});
  if (memory.current.material !== material) memory.current = {material, byId: new Map()};
  const byId = memory.current.byId;
  if (byId.size > marks.length) {
    const live = new Set(marks.map((m) => m.id));
    for (const id of byId.keys()) if (!live.has(id)) byId.delete(id);
  }

  const own: Mark[] = [];
  const ownStates: MarkState[] = [];
  const ownMemories: unknown[] = [];
  const fallback: ReactNode[] = [];
  let animating = false;

  marks.forEach((mark, i) => {
    if (!material.shapes.has(mark.kind)) {
      fallback.push(solid.paint(mark, states[i], null, ctx));
      return;
    }
    if (!byId.has(mark.id)) byId.set(mark.id, material.init?.(mark) ?? null);
    const m = byId.get(mark.id);
    if (material.step?.(mark, states[i], m, ctx)) animating = true;
    own.push(mark);
    ownStates.push(states[i]);
    ownMemories.push(m);
  });

  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useTicks(animating, redraw);

  const nodes = own.map((mark, i) => material.paint(mark, ownStates[i], ownMemories[i], ctx));
  const painted = material.paintGroup && own.length ? material.paintGroup(own, ownStates, ownMemories, nodes, ctx) : nodes;
  return [fallback, painted];
}
