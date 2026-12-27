/** Keys of T whose values fit V. */
export type KeysOf<T, V> = {[K in keyof T]-?: T[K] extends V ? K : never}[keyof T];
/** A key of the datum, or a function that reads it. */
export type Accessor<T, V> = KeysOf<T, V> | ((datum: T, index: number) => V);

export type Label = string | number;
export type Day = string | number | Date;
export type Amount = number | null | undefined;

export function read<T>(from: Accessor<T, any>, datum: T, index: number): unknown {
  return typeof from === 'function' ? (from as (d: T, i: number) => unknown)(datum, index) : datum[from as keyof T];
}

/** The number a datum holds; null when there is none, which is not the same as 0. */
export function amount<T>(from: Accessor<T, Amount>, datum: T, index: number): number | null {
  const v = read(from, datum, index);
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Decimal places the values use, two at most. */
export const decimalsOf = (values: readonly (number | null)[]) => Math.min(2, Math.max(0, ...values.map((v) => (String(v ?? 0).split('.')[1] ?? '').length)));

/** Show every nth label, so labels `chars` long never touch when they are `step` px apart. */
export const labelEvery = (chars: number, step: number) => Math.max(1, Math.ceil((chars * 6.1 + 18) / Math.max(1, step)));
