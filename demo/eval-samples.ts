/* Made-up models and scores. None of these is a real model or a real result. */

/** Tasks solved, with a 95% range: a normal interval on a few hundred tasks. */
export const SCORES = [['Heron', 71.4, 3.9], ['Otter', 69.8, 4], ['Wren', 68.1, 4.1], ['Badger', 61.5, 4.2], ['Newt', 59.9, 4.3], ['Moth', 48.2, 4.4]].map(([model, score, off]) => ({model: String(model), score: Number(score), low: +(Number(score) - Number(off)).toFixed(1), high: +(Number(score) + Number(off)).toFixed(1)}));

/** Score by what a task costs, in dollars. */
export const COSTS = ([['Heron', 4.1, 71.4], ['Heron mini', 0.52, 61.8], ['Otter', 1.7, 69.8], ['Otter fast', 0.94, 58.2], ['Wren', 6.8, 68.1], ['Badger', 2.6, 61.5], ['Newt', 0.24, 48.9], ['Newt nano', 0.06, 37.4], ['Moth', 0.18, 33.2], ['Moth XL', 3.3, 55], ['Stoat', 11.5, 72.6], ['Vole', 0.11, 34.8], ['Crake', 1.4, 53.1], ['Pika', 0.45, 46.5]] as const).map(([model, cost, score]) => ({model, cost, score}));

/** Models by benchmark, out of 100. Newt has not run the last one. */
export const BENCHES = ([['Heron', 71, 64, 88, 42], ['Otter', 70, 72, 81, 38], ['Wren', 68, 59, 91, 51], ['Badger', 62, 66, 74, 29], ['Newt', 53, 48, 79, null]] as const).map(([model, coding, browsing, maths, research]) => ({model, coding, browsing, maths, research}));

/** Tasks passed out of five tries. */
export const TRIES = ([['Fix a failing test', 5, 5, 4], ['Rename across files', 5, 4, 5], ['Add a migration', 4, 5, 2], ['Find a race', 2, 4, 0], ['Upgrade a library', 3, 1, 1]] as const).map(([task, heron, otter, newt]) => ({task, heron, otter, newt}));

/** Tasks finished, by how long they take a person. */
export const HORIZON = ([['1 min', 99, 98, 94], ['5 min', 97, 95, 83], ['15 min', 93, 88, 66], ['30 min', 87, 78, 45], ['1 h', 76, 63, 27], ['2 h', 61, 44, 12], ['4 h', 42, 25, 4], ['8 h', 24, 11, 1]] as const).map(([length, heron, otter, newt]) => ({length, heron, otter, newt}));

/** One agent run, in seconds. */
export const RUN = ([
  ['Read the task', 'Thinking', 'Lead', 0, 6],
  ['Search the repo', 'Tool', 'Lead', 6, 11],
  ['Plan', 'Thinking', 'Lead', 11, 22],
  ['Wait for both', 'Waiting', 'Lead', 22, 64],
  ['Read the parser', 'Tool', 'Explorer', 22, 29],
  ['Trace the bug', 'Thinking', 'Explorer', 29, 47],
  ['Read the lexer', 'Tool', 'Explorer', 24, 34],
  ['Read the fixtures', 'Tool', 'Explorer', 26, 31],
  ['Write a test', 'Thinking', 'Tester', 23, 38],
  ['Run the tests', 'Tool', 'Tester', 38, 49, true],
  ['Fix the import', 'Thinking', 'Tester', 49, 54],
  ['Run the tests', 'Tool', 'Tester', 54, 64],
  ['Edit the parser', 'Tool', 'Lead', 64, 69],
  ['Run every test', 'Tool', 'Lead', 69, 86],
  ['Write it up', 'Thinking', 'Lead', 86, 94],
] as const).map(([step, kind, agent, start, end, failed]) => ({step: step as string, kind: kind as string, agent: agent as string, start: start as number, end: end as number, failed: !!failed}));
