/* Models and agents: published results, and one run from this project's own logs. Read on 27 Dec 2026. */

/** The length of task each model finishes half the time, in hours of human work, with 95% ranges. METR, Time Horizon 1.1, CC BY 4.0: https://metr.org/time-horizons/ */
export const HORIZONS = ([['Claude Opus 4.6', 718.8, 316.7, 3633.8], ['Gemini 3.1 Pro', 384.1, 233.5, 694.8], ['GPT-5.2', 352.2, 198.1, 815.2], ['GPT-5.4', 341.7, 186.6, 768.8], ['Claude Opus 4.5', 293, 161.7, 623.7], ['Gemini 3 Pro', 224.3, 139.6, 379.2], ['o3', 119.7, 74.6, 190.9], ['GPT-4o', 7, 4, 12.9]] as const).map(([model, ...minutes]) => {
  const [hours, low, high] = minutes.map((m) => Number((m / 60).toPrecision(2)));
  return {model, hours, low, high};
});

/** The same study's fitted chance of finishing a task, by how long it takes a person. */
const chance = (slope: number, start: number, minutes: number) => Math.round(100 / (1 + Math.exp(-(slope * Math.log2(minutes) + start))));
export const LENGTHS = ([['1 min', 1], ['4 min', 4], ['15 min', 15], ['1 h', 60], ['4 h', 240], ['8 h', 480], ['16 h', 960]] as const).map(([length, m]) => ({length, opus: chance(-0.412, 3.912, m), gpt5: chance(-0.576, 4.417, m), sonnet: chance(-0.597, 3.535, m), gpt4o: chance(-0.563, 1.578, m)}));

/** Runs that succeeded out of six, on six tasks from the same study. */
export const TRIES = ([['Fix checkpointing', 5, 5, 3], ['Speed up inference', 6, 4, 6], ['Deduplicate data', 5, 0, 5], ['Route a network', 6, 0, 5], ['Exploit a contract', 3, 6, 1], ['Recover files', 0, 3, 0]] as const).map(([task, opus, gpt, gemini]) => ({task, opus, gpt, gemini}));

/** Coding Agent Index 2.1 and dollars a task, each model in its maker's or a partner's harness. Artificial Analysis: https://artificialanalysis.ai/agents/coding-agents */
export const COSTS = ([['Claude Opus 5.6', 10.92, 60], ['Gemini 4 Neon', 9.96, 59], ['Claude Fable 5.2', 15.47, 58], ['Claude Sonnet 5.6', 3.93, 57], ['Gemini 4 Carbon', 9.75, 55], ['GPT-6.3 Astra', 6.2, 55], ['MAI Code 2.1', 0.52, 53], ['SubQ Savant 1.5', 0.5, 51], ['Gemini Helium', 1.72, 50], ['GPT-6.2 Sol', 0.9, 50], ['DeepSeek V4.1 Flash', 0.43, 49], ['Kimi K3.1 Pro', 2.94, 49], ['Mistral 5 Flash', 0.63, 47], ['Muse Ember 1.1', 0.08, 46], ['Muse Wonder', 7.59, 44], ['Mistral 5 Nano', 0.42, 42], ['Grok 4.7', 15.35, 42], ['GLM-5.3', 5.41, 40], ['Muse Glimmer 1.5', 2.25, 36]] as const).map(([model, cost, score]) => ({model, cost, score}));

/** Average minutes of work a task, from the same page. */
export const MINUTES = ([['Claude Fable 5.2', 53.3], ['Claude Sonnet 5.6', 42.1], ['Kimi K3.1 Pro', 41.8], ['MAI Code 2.1', 37.2], ['Grok 4.7', 36.6], ['Gemini 4 Neon', 30.5], ['GPT-6.3 Astra', 22.7], ['GPT-6.2 Sol', 12.6]] as const).map(([model, minutes]) => ({model, minutes}));

/** Accuracy and reliability on GAIA and τ-bench, out of 100. Princeton HAL: https://hal.cs.princeton.edu/reliability/ */
export const RELIABILITY = ([['Claude Opus 4.7', 79, 84, 80, 95], ['Claude Opus 4.5', 75, 82, 84, 94], ['Gemini 3.5 Flash', 80, 77, 81, 97], ['Gemini 3.1 Pro', 79, 78, 80, 94], ['GPT-5.5', 71, 72, 82, 96], ['Claude Sonnet 4', 67, 77, 79, 95]] as const).map(([model, accuracy, consistent, predictable, robust]) => ({model, accuracy, consistent, predictable, robust}));

/*
 * A real run: 4 Nov 2026, from this library's own session logs. A lead agent
 * gave four agents one chart each to prototype, reviewed what came back and
 * sent three of them round again. Seconds from the moment the four started.
 * Calls of one kind in a row are one step. The time an agent spent writing a
 * call belongs to that step, and long gaps before a call are Thinking.
 */
type Entry = readonly [step: string, kind: 'Reading' | 'Thinking' | 'Writing' | 'Looking' | 'Waiting', start: number, end: number, failed?: boolean];
const LEAD: Entry[] = [
  ['Commit the brief', 'Writing', 0, 9],
  ['Wait for the drafts', 'Waiting', 9, 421],
  ['Review the line chart', 'Looking', 421, 446],
  ['Review the calendar', 'Looking', 446, 464],
  ['Wait for two more', 'Waiting', 464, 569],
  ['Review the ranked bars', 'Looking', 569, 584],
  ['Send two reviews', 'Writing', 584, 601],
  ['Review the donut', 'Looking', 601, 612],
  ['Send the third review', 'Writing', 612, 625],
  ['Wait for round two', 'Waiting', 625, 664],
  ['Check the calendar', 'Looking', 664, 675],
  ['Check the ranked bars', 'Looking', 675, 684],
  ['Wait for the donut', 'Waiting', 684, 700],
  ['Check the donut', 'Looking', 700, 706],
  ['Commit four prototypes', 'Writing', 706, 722],
];
const DONUT: Entry[] = [
  ['Read the brief', 'Reading', 0, 11],
  ['Think', 'Thinking', 11, 215],
  ['Write donut.html', 'Writing', 215, 350],
  ['Look at the page', 'Looking', 350, 379],
  ['Compare ring edges', 'Looking', 379, 437],
  ['Revise three materials', 'Writing', 437, 448],
  ['Check the seams', 'Looking', 448, 466],
  ['Fix the pixel grid', 'Writing', 466, 473],
  ['Look again', 'Looking', 473, 477],
  ['Soften the gooey gap', 'Writing', 477, 488],
  ['Look again', 'Looking', 488, 499],
  ['Widen the hover lift', 'Writing', 499, 509],
  ['Look again', 'Looking', 509, 529],
  ['Move the gooey pipe', 'Writing', 529, 544],
  ['Look again', 'Looking', 544, 566],
  ['Hand over the draft', 'Writing', 566, 590],
  ['Wait for the review', 'Waiting', 590, 621],
  ['Revise after the review', 'Writing', 621, 668],
  ['Look at the revision', 'Looking', 668, 687],
  ['Hand over round two', 'Writing', 687, 700],
];
const RANKED: Entry[] = [
  ['Read the brief', 'Reading', 0, 11],
  ['Think', 'Thinking', 11, 225],
  ['Write ranked.html', 'Writing', 225, 350],
  ['Look at the page', 'Looking', 350, 378],
  ['Revise the bars', 'Writing', 378, 393],
  ['Look again', 'Looking', 393, 397],
  ['Revise the bars', 'Writing', 397, 417],
  ['Look again', 'Looking', 417, 426],
  ['Use the approved pixels', 'Writing', 426, 450],
  ['Look again', 'Looking', 450, 473],
  ['Fade names that cross', 'Writing', 473, 490],
  ['Look again', 'Looking', 490, 508],
  ['Hover without a screenshot', 'Looking', 508, 512, true],
  ['Take one and look', 'Looking', 512, 527],
  ['Fix keyboard and layout', 'Writing', 527, 552],
  ['Look again', 'Looking', 552, 559],
  ['Hand over the draft', 'Writing', 559, 569],
  ['Wait for the review', 'Waiting', 569, 601],
  ['Revise after the review', 'Writing', 601, 640],
  ['Look at the revision', 'Looking', 640, 658],
  ['Hand over round two', 'Writing', 658, 675],
];
const CALENDAR_RUN: Entry[] = [
  ['Read the brief', 'Reading', 0, 9],
  ['Think', 'Thinking', 9, 163],
  ['Write heatmap.html', 'Writing', 163, 273],
  ['Look at the page', 'Looking', 273, 285],
  ['Tune the density', 'Writing', 285, 291],
  ['Look again', 'Looking', 291, 324],
  ['Soften the pixels', 'Writing', 324, 348],
  ['Look at every material', 'Looking', 348, 406],
  ['Write down what changed', 'Writing', 406, 426],
  ['Look again', 'Looking', 426, 430],
  ['Hand over the draft', 'Writing', 430, 440],
  ['Wait for the review', 'Waiting', 440, 601],
  ['Simplify the tiles', 'Writing', 601, 620],
  ['Look again', 'Looking', 620, 626],
  ['Try one lit pixel', 'Writing', 626, 636],
  ['Reload the page', 'Looking', 636, 642, true],
  ['Look again', 'Looking', 642, 650],
  ['Hand over round two', 'Writing', 650, 664],
];
const LINE: Entry[] = [
  ['Read the brief', 'Reading', 0, 13],
  ['Think', 'Thinking', 13, 160],
  ['Write line.html', 'Writing', 160, 283],
  ['Look at the page', 'Looking', 283, 291],
  ['Redraw the lit edge', 'Writing', 291, 305],
  ['Look again', 'Looking', 305, 312],
  ['Drop the extra row', 'Writing', 312, 322],
  ['Tighten the gooey surface', 'Writing', 322, 340],
  ['Look again', 'Looking', 340, 344],
  ['Add a glow on hover', 'Writing', 344, 358],
  ['Look at every material', 'Looking', 358, 381],
  ['Move the value label', 'Writing', 381, 391],
  ['Look again', 'Looking', 391, 401],
  ['Hand over the draft', 'Writing', 401, 421],
];
const entries = (agent: string, list: readonly Entry[]) => list.map(([step, kind, start, end, failed]) => ({step, kind, agent, start, end, failed}));
/** The whole team. */
export const RUN = [...entries('Lead', LEAD), ...entries('Line', LINE), ...entries('Calendar', CALENDAR_RUN), ...entries('Ranked bars', RANKED), ...entries('Donut', DONUT)];
/** The donut's agent on its own. */
export const DONUT_RUN = entries('Donut', DONUT);
