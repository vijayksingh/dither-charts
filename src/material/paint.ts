import {createElement, Fragment, useEffect, useReducer, useRef, type ReactNode} from 'react';
import {onFrame, useTicks} from '../clock';
import type {Mark, MarkState, Material, PaintContext} from './types';

const MAX_DT = 1 / 30;

/**
 * Runs a material over a chart's marks: per-mark and group memory, step,
 * paint and group paint. A shape the material doesn't declare is painted by
 * `fallback` (each chart passes its own solid slice), so every material works
 * on every chart (review §1); without a fallback it is not drawn. The fallback
 * paints statelessly: no memory, no group.
 * While anything animates the chart redraws on the material's clock: the
 * 15fps tick for retro payoffs, every frame for liquids and springs.
 */
export function usePaint(material: Material<any, any>, marks: readonly Mark[], states: readonly MarkState[], base: Omit<PaintContext, 'dt'>, fallback?: Material<any, any>): ReactNode {
  const memory = useRef<{material: Material<any, any>; byId: Map<string, unknown>; group: unknown; last: number}>({material, byId: new Map(), group: undefined, last: 0});
  if (memory.current.material !== material) memory.current = {material, byId: new Map(), group: material.initGroup?.(), last: 0};
  if (memory.current.group === undefined && material.initGroup) memory.current.group = material.initGroup();
  const byId = memory.current.byId;
  if (byId.size > marks.length) {
    const live = new Set(marks.map((m) => m.id));
    for (const id of byId.keys()) if (!live.has(id)) byId.delete(id);
  }

  // dt between paints, for frame-clocked materials. The first paint is the rest frame.
  const now = typeof performance === 'undefined' ? 0 : performance.now();
  const dt = memory.current.last ? Math.min(MAX_DT, (now - memory.current.last) / 1000) : 0;
  memory.current.last = now;
  const ctx: PaintContext = {...base, dt};

  const own: Mark[] = [];
  const ownStates: MarkState[] = [];
  const ownMemories: unknown[] = [];
  const standIns: ReactNode[] = [];
  let animating = false;

  marks.forEach((mark, i) => {
    if (!material.shapes.has(mark.kind)) {
      if (fallback?.shapes.has(mark.kind)) standIns.push(fallback.paint(mark, states[i], null, ctx));
      return;
    }
    if (!byId.has(mark.id)) byId.set(mark.id, material.init?.(mark) ?? null);
    const m = byId.get(mark.id);
    if (material.step?.(mark, states[i], m, ctx)) animating = true;
    own.push(mark);
    ownStates.push(states[i]);
    ownMemories.push(m);
  });
  if (material.stepGroup?.(own, ownStates, ownMemories, memory.current.group, ctx)) animating = true;

  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const perFrame = material.motion.clock === 'frame';
  useTicks(animating && !perFrame, redraw);
  useEffect(() => {
    if (!animating || !perFrame) return;
    return onFrame(redraw);
  }, [animating, perFrame]);
  // Resting: the next paint after a pause must not integrate the pause.
  if (!animating) memory.current.last = 0;

  const nodes = own.map((mark, i) => material.paint(mark, ownStates[i], ownMemories[i], ctx));
  const painted = material.paintGroup && own.length ? material.paintGroup(own, ownStates, ownMemories, nodes, ctx, memory.current.group) : nodes;
  return createElement(Fragment, null, standIns, painted);
}
