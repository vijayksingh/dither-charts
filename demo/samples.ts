/* Made-up data for the demo and the site, the same on every load so a review is repeatable. */

export interface Day {
  label: string;
  short: string;
  value: number;
}

/* Two deterministic fortnights of lessons completed, so review is repeatable. */
const NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
function fortnight(seed: number, startDate: number, month: string): Day[] {
  return Array.from({length: 14}, (_, i) => {
    const weekday = i % 7;
    const weekend = weekday >= 5 ? 0.45 : 1;
    const wave = 0.55 + 0.35 * Math.sin((i + seed) * 0.9) * Math.cos((i - seed) * 0.37);
    return {
      label: `${NAMES[weekday]} ${startDate + i} ${month}`,
      short: NAMES[weekday][0],
      value: Math.max(2, Math.round(58 * wave * weekend)),
    };
  });
}
export const PERIODS = [
  {caption: '26 Oct – 8 Nov', days: fortnight(1, 26, 'Oct').map((d, i) => (i >= 6 ? {...d, label: d.label.replace(/\d+ Oct/, `${i - 5} Nov`)} : d))},
  {caption: '9 – 22 Nov', days: fortnight(4, 9, 'Nov')},
];

/*
 * Twenty weeks of lessons per day, Mon 22 Jun to Thu 5 Nov 2026, from the
 * calendar prototype's generator (demo/prototypes/heatmap.html): a habit that
 * grows, quieter weekends, a week away in August, a denser October streak.
 */
export const CALENDAR_MAX = 8;
function lessonsPerDay() {
  let seed = 1105;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const poisson = (l: number) => {
    const L = Math.exp(-l);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= rand();
    } while (p > L);
    return k - 1;
  };
  const rate = [3.4, 3.8, 3.6, 3.2, 2.4, 1.6, 2.0];
  return Array.from({length: 19 * 7 + 4}, (_, d) => {
    const w = Math.floor(d / 7);
    const wd = d % 7;
    const date = new Date(2026, 5, 22 + d);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    let lessons: number;
    if (w === 7) lessons = wd === 6 ? 1 : 0;
    else if (rand() < (w > 13 ? 0.03 : 0.08)) lessons = 0;
    else lessons = poisson(rate[wd] * (0.7 + 0.8 * (w / 19)));
    return {date: key, lessons};
  });
}
export const CALENDAR = lessonsPerDay();

/*
 * Seventy-six days of storage, 12 Oct to 26 Dec 2026: steady growth on
 * weekdays, almost none at weekends, one clean-up in November.
 */
function storagePerDay() {
  let a = 11;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  let gb = 186;
  return Array.from({length: 76}, (_, i) => {
    const d = new Date(2026, 9, 12 + i);
    if (i) gb += (d.getDay() % 6 === 0 ? 0.6 : 4.6) + gauss() * 5.2 + (i === 33 ? -34 : 0);
    return {date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, gb};
  });
}
export const STORAGE = storagePerDay();

/* Lessons per topic in two months, for a ranking that changes. */
const TOPICS = ['Arrays', 'Strings', 'Hashing', 'Trees', 'Sorting', 'Recursion', 'Graphs', 'Dynamic'];
const topics = (lessons: number[]) => TOPICS.map((topic, i) => ({topic, lessons: lessons[i]}));
export const RANKINGS = [
  {caption: 'October', topics: topics([46, 41, 37, 33, 28, 22, 17, 9])},
  {caption: 'November', topics: topics([35, 18, 26, 39, 12, 24, 44, 31])},
];

/* Hours per subject in two weeks. */
const SUBJECTS = ['Reading', 'Maths', 'Science', 'History', 'Languages'];
const subjects = (hours: number[]) => SUBJECTS.map((subject, i) => ({subject, hours: hours[i]}));
export const WEEKS = [
  {caption: '9 – 15 Nov', subjects: subjects([6.5, 4.5, 3, 2.5, 1.5])},
  {caption: '16 – 22 Nov', subjects: subjects([4.5, 5.5, 2, 3.5, 2.5])},
];
