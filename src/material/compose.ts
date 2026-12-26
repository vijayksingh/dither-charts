import {createElement, Fragment, type ReactNode} from 'react';
import type {Mark, Material, MaterialBase, Painter, ShapeKind} from './types';

/**
 * Builds an ordinary `Material` from per-shape painters (ARCHITECTURE.md,
 * per-shape painters), so a chart pays only for the painters it imports.
 * Each mark goes to the painter that owns its `kind`; group memory is one
 * slot per painter, and each painter's group hooks run over only its own
 * marks, states, memories and nodes. Group output is concatenated in painter
 * order. A painter with no marks this frame is not stepped or painted.
 */
export function compose(name: string, base: MaterialBase, painters: readonly Painter<any, any>[]): Material<unknown, unknown[]> {
  const owner = new Map<ShapeKind, Painter<any, any>>();
  for (const p of painters) for (const kind of p.shapes) if (!owner.has(kind)) owner.set(kind, p);
  const legend = painters.find((p) => p.legend)?.legend;

  /** For each painter, the indices of the marks it owns. */
  const split = (marks: readonly Mark[]) => painters.map((p) => marks.flatMap((m, i) => (owner.get(m.kind) === p ? [i] : [])));
  const pick = <T>(items: readonly T[], at: readonly number[]) => at.map((i) => items[i]);

  return {
    name,
    shapes: new Set(owner.keys()),
    defs: base.defs,
    motion: base.motion,
    grain: base.grain,
    ...(legend && {legend}),
    init: (mark) => owner.get(mark.kind)?.init?.(mark) ?? null,
    step: (mark, state, memory, ctx) => owner.get(mark.kind)?.step?.(mark, state, memory, ctx) ?? false,
    paint: (mark, state, memory, ctx) => owner.get(mark.kind)?.paint?.(mark, state, memory, ctx) ?? null,
    initGroup: () => painters.map((p) => p.initGroup?.()),
    stepGroup(marks, states, memories, group, ctx) {
      let animating = false;
      split(marks).forEach((at, k) => {
        const p = painters[k];
        if (at.length && p.stepGroup?.(pick(marks, at), pick(states, at), pick(memories, at), group[k], ctx)) animating = true;
      });
      return animating;
    },
    paintGroup(marks, states, memories, nodes, ctx, group) {
      // usePaint (and the filmstrip) pass every mark's paint result as an array, index-aligned with `marks`.
      const all = nodes as readonly ReactNode[];
      const out = split(marks).map((at, k) => {
        const p = painters[k];
        if (!at.length) return null;
        const own = pick(all, at);
        return p.paintGroup ? p.paintGroup(pick(marks, at), pick(states, at), pick(memories, at), own, ctx, group[k]) : own;
      });
      return createElement(Fragment, null, ...out);
    },
  };
}
