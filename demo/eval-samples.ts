/* Models: published results. Read on 27 Dec 2026. */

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
