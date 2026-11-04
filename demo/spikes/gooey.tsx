import type {Material, Mark, PaintContext} from '../../src/material/types';

/* ─────────────────────────────────────────────────────────
 * GOOEY SPIKE (ARCHITECTURE.md plan step 3) — decision, not product code.
 *
 * Personality: bars are drops rising out of one liquid pool along the
 * baseline. They travel on a viscous spring (overshoot, a slow wobble),
 * their heads are round, and their feet flow into the pool.
 *
 * Two ways to draw the same idea:
 *   geometric  each bar is one path: round head, concave fillets into
 *              the pool. Crisp, cheap, canvas-portable.
 *   filter     plain rects + pool inside a blur→alpha-threshold filter.
 *              Neighbours bridge on their own; costs a CPU raster per
 *              frame and blurs the value edge.
 * ───────────────────────────────────────────────────────── */

export const GOO = {
  pool: 6,       // px liquid floor along the baseline
  fillet: 8,     // px concave radius where a foot meets the pool
  blur: 5,       // px, filter variant
  viscous: {stiffness: 120, damping: 9, mass: 1},
};

const hueOf = (selected: boolean, ctx: PaintContext) => (selected ? ctx.signal : ctx.ramp);

function dropPath({x, y, width: w, base}: Mark) {
  const r = Math.min(GOO.fillet, w / 2);
  const head = Math.min(w / 2, Math.max(0, base - GOO.pool - y));
  const foot = base - GOO.pool;
  const top = Math.min(foot - r, y + head);
  return `M${x - r} ${foot}Q${x} ${foot} ${x} ${foot - r}V${top}A${w / 2} ${head} 0 0 1 ${x + w} ${top}V${foot - r}Q${x + w} ${foot} ${x + w + r} ${foot}Z`;
}

function pool(ctx: PaintContext, fill: string) {
  const {plot} = ctx;
  return <rect x={plot.x - GOO.fillet} y={plot.y + plot.height - GOO.pool} width={plot.width + 2 * GOO.fillet} height={GOO.pool} fill={fill} />;
}

export const gooGeometric: Material = {
  name: 'goo-geometric',
  shapes: new Set(['column']),
  motion: {travel: GOO.viscous},
  paint(mark, state, _m, ctx) {
    const hue = hueOf(state.selected, ctx);
    const head = Math.min(mark.width / 2, mark.height);
    return (
      <g key={mark.id}>
        <path d={dropPath(mark)} fill={state.active ? hue.light : state.dimmed ? hue.shadow : hue.body} />
        {/* One light, top-left (M-4): a specular glint on the head. */}
        {mark.height > mark.width && <path d={`M${mark.x + 4} ${mark.y + head}A${mark.width / 2 - 4} ${head - 4} 0 0 1 ${mark.x + mark.width / 2} ${mark.y + 4}`} fill="none" stroke={hue.highlight} strokeWidth={2} strokeLinecap="round" />}
      </g>
    );
  },
  paintGroup(_marks, _states, _memories, nodes, ctx) {
    return (
      <>
        {pool(ctx, ctx.ramp.body)}
        {nodes}
      </>
    );
  },
};

export const gooFilter: Material = {
  name: 'goo-filter',
  shapes: new Set(['column']),
  motion: {travel: GOO.viscous},
  paint(mark, state, _m, ctx) {
    const hue = hueOf(state.selected, ctx);
    return <rect key={mark.id} x={mark.x} y={mark.y} width={mark.width} height={mark.height} fill={state.active ? hue.light : hue.body} />;
  },
  paintGroup(_marks, _states, _memories, nodes, ctx) {
    const id = `${ctx.id}-goo`;
    const {plot} = ctx;
    return (
      <>
        <filter id={id} filterUnits="userSpaceOnUse" x={plot.x - 20} y={plot.y - 20} width={plot.width + 40} height={plot.height + 40}>
          <feGaussianBlur in="SourceGraphic" stdDeviation={GOO.blur} result="blur" />
          <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" result="goo" />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
        <g filter={`url(#${id})`} shapeRendering="auto">
          {pool(ctx, ctx.ramp.body)}
          {nodes}
        </g>
      </>
    );
  },
};
