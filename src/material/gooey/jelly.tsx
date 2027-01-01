import type {Ramp} from '../types';

/* ─────────────────────────────────────────────────────────
 * JELLY: the one body every gooey mark is made of
 *
 * A set jelly on a plate. The foot is held, the head is free, so a touch
 * sways it and a fall squashes it, and both ring down (SPRING). The end that
 * states the value slides sideways and never along its own length: the
 * drawing wobbles, the number does not.
 *
 * Light is painted inward from the silhouette, so it follows any shape: a
 * shine on the shoulder nearest the light, shade on the far side.
 * ───────────────────────────────────────────────────────── */

export const JELLY = {
  spring: {k: 300, c: 7.5}, // rings about three times, still within 0.7s
  touch: 15,                // the push a touch gives, in sways a second
  leave: 0.45,              // the share of it given back on leaving
  speed: 700,               // px/s of level speed that squashes it fully
  sway: 7,                  // px the free end moves at a full sway
  bulge: 3,                 // px each side swells at a full squash
  most: 1.2,                // no push takes it further than this
};

/** Two springs: `sway` side to side, `bulge` fat and thin. 0 at rest. */
export interface Wobble {
  sway: number;
  vs: number;
  bulge: number;
  vb: number;
}
export const still = (): Wobble => ({sway: 0, vs: 0, bulge: 0, vb: 0});

const held = (n: number) => Math.max(-JELLY.most, Math.min(JELLY.most, n));
/** A touch. Many at once are no harder than one. */
export const push = (w: Wobble, on: boolean) => {
  w.vs = Math.max(-JELLY.touch, Math.min(JELLY.touch, w.vs + JELLY.touch * (on ? 1 : -JELLY.leave)));
};

/** One frame. `press` is where the bulge is being pushed, -1 to 1. True while it moves. */
export function wobble(w: Wobble, dt: number, press = 0) {
  const {k, c} = JELLY.spring;
  // Short steps keep a stiff spring steady when a frame is late.
  const n = Math.max(1, Math.ceil(dt / 0.012));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    w.vs += (-k * w.sway - c * w.vs) * h;
    w.sway = held(w.sway + w.vs * h);
    w.vb += (k * (press - w.bulge) - c * w.vb) * h;
    w.bulge = held(w.bulge + w.vb * h);
  }
  if (Math.abs(w.sway) + Math.abs(w.bulge) + (Math.abs(w.vs) + Math.abs(w.vb)) / 20 > 0.02) return true;
  Object.assign(w, still());
  return false;
}

const f = (n: number) => +n.toFixed(2);

/**
 * A bar of jelly from its foot to the value. `to` places a point given how far
 * along the bar and how far across it is; `end` ripples the free end.
 */
export function jellyBar(length: number, thick: number, foot: number, w: Pick<Wobble, 'sway' | 'bulge'>, to: (along: number, across: number) => readonly [number, number], end: (u: number) => number = () => 0) {
  const round = Math.min(9, thick * 0.4, length * 0.45);
  const heel = Math.min(foot, thick / 2, length / 2);
  // A short bar has little to swing.
  const free = Math.min(1, length / 60);
  // A thin bar swells less, or its two sides would cross.
  const fat = Math.min(JELLY.bulge, thick * 0.2);
  const side = (u: number, s: 1 | -1) => (s > 0 ? thick : 0) + w.sway * JELLY.sway * free * u * u + s * w.bulge * fat * free * Math.sin(Math.PI * u);
  const at = (along: number, across: number) => to(along, across).map(f).join(' ');
  const steps = 8;
  const wall = (s: 1 | -1) => Array.from({length: steps + 1}, (_, i) => heel + ((length - round - heel) * i) / steps).map((a) => at(a, side(a / length, s)));
  const left = wall(-1);
  const right = wall(1).reverse();
  const l = side(1, -1);
  const r = side(1, 1);
  const top = Array.from({length: 9}, (_, i) => i / 8).map((u) => at(length + end(u), l + round + (r - l - 2 * round) * u));
  return `M${at(0, heel)}Q${at(0, 0)} ${left.join('L')}Q${at(length, l)} ${top.join('L')}Q${at(length, r)} ${right.join('L')}Q${at(0, thick)} ${at(0, thick - heel)}Z`;
}

/** The color a body reaches at its foot: light passes through jelly, so it never goes as dark as the shade. */
export const footOf = (r: Ramp) => `color-mix(in oklab, ${r.body}, ${r.shadow} 40%)`;

/** The light in one color. `box` is needed when the shape is a stroke or when `melt` px of blur joins several shapes into one. */
export function JellyLight({id, ramp, melt = 0, shine = 1, soft = 1, box}: {id: string; ramp: Ramp; melt?: number; shine?: number; /** Below 1 for thin shapes, whose shade would meet in the middle. */ soft?: number; box?: {x: number; y: number; width: number; height: number}}) {
  return (
    <filter id={id} {...(box ? {filterUnits: 'userSpaceOnUse', ...box} : {x: '-2%', y: '-2%', width: '104%', height: '104%'})} colorInterpolationFilters="sRGB">
      {melt > 0 && <feGaussianBlur in="SourceGraphic" stdDeviation={melt} />}
      <feColorMatrix values={melt > 0 ? '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7' : '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0'} result="body" />
      {/* Depth: the edges away from the light fall into shade, and light gathers at the foot, as it does in set jelly. */}
      <feGaussianBlur in="body" stdDeviation={5 * soft} result="dome" />
      <feOffset in="dome" dx={-3 * soft} dy={-4 * soft} result="away" />
      <feFlood floodColor={ramp.shadow} floodOpacity={0.55} />
      <feComposite in2="body" operator="in" />
      <feComposite in2="away" operator="out" result="shade" />
      {/* Shine: the shape as a rounded dome, lit from the top left. */}
      <feGaussianBlur in="body" stdDeviation={3 * soft} />
      <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
      <feSpecularLighting surfaceScale={5} specularConstant={1.1 * shine} specularExponent={48} lightingColor="#fff" result="lit">
        <feDistantLight azimuth={238} elevation={48} />
      </feSpecularLighting>
      <feMorphology in="body" operator="erode" radius={1.5} />
      <feGaussianBlur stdDeviation={0.8} result="inside" />
      <feComposite in="lit" in2="inside" operator="in" result="shine" />
      <feMerge>
        <feMergeNode in="body" />
        <feMergeNode in="shade" />
        <feMergeNode in="shine" />
      </feMerge>
    </filter>
  );
}
