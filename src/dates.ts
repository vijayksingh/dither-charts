/** Calendar days and their labels, shared by every chart with a date axis. */

/** A local calendar day: 'YYYY-MM-DD' is read as that day, not as UTC midnight. */
export function dayOf(v: unknown): Date {
  const iso = typeof v === 'string' && /^(\d{4})-(\d\d)-(\d\d)$/.exec(v);
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3]);
  const d = new Date(v as string | number | Date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export const monthName = /* @__PURE__ */ new Intl.DateTimeFormat('en-GB', {month: 'short'});
export const dayMonth = /* @__PURE__ */ new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'short'});
export const dayMonthLong = /* @__PURE__ */ new Intl.DateTimeFormat('en-GB', {day: 'numeric', month: 'long'});
