import {useRef, useState, type CSSProperties} from 'react';
import {useTicks} from './clock';
import {useMotionMode} from './engine/motion-mode';

/* ─────────────────────────────────────────────────────────
 * TICK NUMBER STORYBOARD (Time layer, handheld score counter)
 *
 * Time is in clock ticks (15fps). Example: 0412 → 0587.
 *
 *  tick 0   ones column starts stepping: 2 → 3 → … → 7
 *  tick 1   tens column starts: 1 → 2 → … → 8
 *  tick 2   hundreds column starts: 4 → 5
 *  tick 7   the last column lands; the clock is released
 *
 * Each column steps one digit per tick in the direction of the change,
 * wrapping like an odometer (8 → 9 → 0 → 1 when counting up). Columns
 * start TICKER.stagger ticks apart, so the roll travels right to left.
 * Digits swap in place: no slide, no blur. Leading zeros stay, dimmed.
 * ───────────────────────────────────────────────────────── */

export const TICKER = {
  stagger: 1, // ticks between neighbouring columns starting
};

export interface TickNumberOptions {
  /** Minimum digit columns, zero padded (a score counter's fixed width). */
  digits?: number;
  /** Fixed decimal places. */
  decimals?: number;
}

export interface TickFrame {
  /** Characters to show, left to right. */
  chars: string[];
  /** Per character: a leading zero, drawn dimmed. */
  dim: boolean[];
  done: boolean;
}

function digitsOf(value: number, width: number, decimals: number) {
  const n = Math.round(Math.abs(value) * 10 ** decimals);
  return String(n).padStart(width, '0').split('').map(Number);
}

/** The readout at `tick` of a count from `from` to `to`. Pure. */
export function tickFrame(from: number, to: number, tick: number, {digits = 1, decimals = 0}: TickNumberOptions = {}): TickFrame {
  const width = Math.max(digits, digitsOf(from, 1, decimals).length, digitsOf(to, 1, decimals).length, decimals + 1);
  const a = digitsOf(from, width, decimals);
  const b = digitsOf(to, width, decimals);
  const up = to >= from;
  let done = true;
  const shown = a.map((d, i) => {
    const column = width - 1 - i; // 0 = rightmost
    const steps = up ? (b[i] - d + 10) % 10 : (d - b[i] + 10) % 10;
    const taken = Math.min(steps, Math.max(0, tick - column * TICKER.stagger));
    if (taken < steps) done = false;
    return (d + (up ? taken : -taken) + 10) % 10;
  });
  const intDigits = width - decimals;
  let lead = 0;
  while (lead < intDigits - 1 && shown[lead] === 0) lead++;
  const chars = shown.map(String);
  const dim = shown.map((_, i) => i < lead);
  if (decimals) {
    chars.splice(intDigits, 0, '.');
    dim.splice(intDigits, 0, false);
  }
  if (to < 0) {
    chars.unshift('−');
    dim.unshift(false);
  }
  return {chars, dim, done};
}

/** Steps a readout on the shared clock whenever `value` changes; a cut under reduced motion. */
export function useTickNumber(value: number, options: TickNumberOptions = {}): TickFrame {
  const reduced = useMotionMode() === 'reduced';
  const run = useRef({from: value, to: value, tick: 0});
  const [, render] = useState(0);
  if (run.current.to !== value) {
    const shown = tickFrame(run.current.from, run.current.to, run.current.tick, options);
    const current = Number(shown.chars.join('').replace('−', '-'));
    run.current = {from: reduced ? value : current, to: value, tick: 0};
  }
  const frame = tickFrame(run.current.from, run.current.to, run.current.tick, options);
  useTicks(!frame.done, () => {
    run.current.tick++;
    render((n) => n + 1);
    return !tickFrame(run.current.from, run.current.to, run.current.tick, options).done;
  });
  return frame;
}

export interface TickNumberProps extends TickNumberOptions {
  value: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * A score-counter readout. Screen readers get the final value at once;
 * the rolling digits are presentation only (B-5).
 */
export function TickNumber({value, digits, decimals, className, style}: TickNumberProps) {
  const frame = useTickNumber(value, {digits, decimals});
  const label = value.toFixed(decimals ?? 0);
  return (
    <span className={className} style={{fontVariantNumeric: 'tabular-nums', whiteSpace: 'pre', ...style}} role="img" aria-label={label}>
      {frame.chars.map((c, i) => (
        <span key={i} aria-hidden style={frame.dim[i] ? {color: 'var(--dc-rule)'} : undefined}>
          {c}
        </span>
      ))}
    </span>
  );
}
