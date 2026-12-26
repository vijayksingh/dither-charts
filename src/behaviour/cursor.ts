import {useEffect, useRef, useState, type FocusEvent, type KeyboardEvent} from 'react';

/**
 * Shared chart behaviour: which datum the pointer or keyboard is on, and
 * which one is selected. Every chart uses this, so keys and selection mean
 * the same thing in every chart and every material.
 *
 *   ←/→       move between data       Home/End  first, last
 *   ↑/↓       on a grid: up and down a column (±1)
 *   ←/→       on a grid: across columns (±rows), as the eye sees it
 *   Enter/Space  toggle selection     pointer   hover moves the cursor
 */
export interface CursorOptions<T> {
  data: readonly T[];
  selected?: number | null;
  defaultSelected?: number | null;
  onSelectedChange?: (index: number | null) => void;
  /** Data laid out in columns of `rows` (a calendar's weeks): ↑ ↓ move within a column, ← → across columns. */
  grid?: {rows: number};
}

export function useCursor<T>({data, selected: selectedProp, defaultSelected = null, onSelectedChange, grid}: CursorOptions<T>) {
  const [ownSelected, setOwnSelected] = useState<number | null>(defaultSelected);
  const selected = selectedProp !== undefined ? selectedProp : ownSelected;
  const select = (i: number | null) => {
    if (selectedProp === undefined) setOwnSelected(i);
    onSelectedChange?.(i);
  };
  // A selection names a datum; new data has different ones.
  const first = useRef(data);
  useEffect(() => {
    if (first.current !== data && selectedProp === undefined) setOwnSelected(null);
    first.current = data;
  }, [data, selectedProp]);

  // A ref as well as state, so key repeat reads it between renders.
  const [active, setActive] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const ref = useRef<number | null>(null);
  const point = (i: number | null) => {
    ref.current = i;
    setActive(i);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const last = data.length - 1;
    const at = ref.current;
    const rows = grid?.rows;
    // On a grid the arrows move as the eye sees it: data run down each column.
    const step = (rows ? {ArrowDown: 1, ArrowUp: -1, ArrowRight: rows, ArrowLeft: -rows} : {ArrowRight: 1, ArrowLeft: -1})[e.key as 'ArrowRight'];
    if (step) {
      e.preventDefault();
      point(at === null ? (step > 0 ? 0 : last) : Math.max(0, Math.min(last, at + step)));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      point(e.key === 'Home' ? 0 : last);
    } else if ((e.key === 'Enter' || e.key === ' ') && at !== null) {
      e.preventDefault();
      select(selected === at ? null : at);
    }
  };

  /** Props for the plot element: the chart's single keyboard stop. */
  const plotProps = {
    tabIndex: 0,
    role: 'group' as const,
    onKeyDown,
    // Only the plot's own focus: a slider inside it has keys of its own.
    onFocus: (e: FocusEvent) => {
      if (e.target === e.currentTarget) setFocused(true);
    },
    onBlur: () => {
      setFocused(false);
      point(null);
    },
    onPointerLeave: () => point(null),
  };

  return {active, focused, selected, point, select, toggle: (i: number) => select(selected === i ? null : i), plotProps};
}
