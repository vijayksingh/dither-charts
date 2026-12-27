/** Calendar days and their labels, shared by every chart with a date axis. */

/** A local calendar day: 'YYYY-MM-DD' is read as that day, not as UTC midnight. */
export function dayOf(v: unknown): Date {
  const iso = typeof v === 'string' && /^(\d{4})-(\d\d)-(\d\d)$/.exec(v);
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3]);
  const d = new Date(v as string | number | Date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** A day's key, whatever form its date came in: 'YYYY-MM-DD'. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const made = /* @__PURE__ */ new Map<string, ReturnType<typeof make>>();
function make(locale: string) {
  const of = (options: Intl.DateTimeFormatOptions) => {
    const f = new Intl.DateTimeFormat(locale, options);
    return (d: Date) => f.format(d);
  };
  return {
    month: of({month: 'short'}),
    dayMonth: of({day: 'numeric', month: 'short'}),
    dayMonthLong: of({day: 'numeric', month: 'long'}),
    weekday: of({weekday: 'short'}),
    short: of({weekday: 'short', day: 'numeric', month: 'short'}),
    long: of({weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}),
  };
}
/** The date labels of one locale. */
export function datesIn(locale: string) {
  let f = made.get(locale);
  if (!f) made.set(locale, (f = make(locale)));
  return f;
}
