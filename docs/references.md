# References

| Date | What | Shared by | Why | Used in |
| --- | --- | --- | --- | --- |
| 2026-12-27 | [EvilCharts, ECharts line chart](https://evilcharts.com/docs/echarts/line-chart/static) | the owner | "ensure our api quality is upto the bar of high quality libraries like radix and this" | `docs/API.md`: composing a chart from parts, one set of props for every chart |
| 2026-12-27 | [Radix Primitives, slider](https://www.radix-ui.com/primitives/docs/components/slider) and [composition](https://www.radix-ui.com/primitives/docs/guides/composition) | the owner named Radix, we chose the pages | The bar for the API | `docs/API.md`: `ref` and props passed through, `asChild`, controlled state, data attributes |
| 2026-12-27 | [Radix Colors](https://www.radix-ui.com/colors) | found by us, from the owner's rule to borrow color systems | Colors that work on a light page | `src/inks.ts` |
| 2026-12-27 | [METR, time horizons](https://metr.org/time-horizons/) | found by us | How long a task an agent can finish, on a log scale with ranges | `IntervalChart`, `MultiLineChart` and `MatrixChart` samples. Data under CC BY 4.0 |
| 2026-12-27 | [Artificial Analysis, coding agents](https://artificialanalysis.ai/agents/coding-agents) | found by us | Score against cost per task, with a Pareto line | `ScatterChart`'s `better`, and the cost and minutes samples |
| 2026-12-27 | [Princeton HAL, reliability](https://hal.cs.princeton.edu/reliability/) | found by us | A leaderboard with a column for each measure | `MatrixChart`, and its reliability sample |
| 2026-12-27 | This project's session logs, 4 November 2026 | the owner | "you can go through my logs to simulate a real agent run" | The run in `DitherAgentRun`'s demo, in dither-icons |
| 2026-12-27 | [Agent swimlane card, by Flo](https://x.com/flohoeller/status/2135661345726947384) | the owner | "check this for agent interaction" | `DitherAgentRun` in dither-icons: now holds still, planned steps in grey, handoff lines, marks that move while agents work |
