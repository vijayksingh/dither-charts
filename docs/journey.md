# Journey

## Forecasts

### A forecast drawn in dust (2026-12-26)

- **The itch:** the owner asked to "try again and build something cool".
- **How we found it:** the ideas notebook in dither-icons (`docs/components/DITHER-IDEAS.md`, section 13) had a chart idea nobody had built: draw the probability of a forecast as dither density.
- **The system behind it:** a forecast usually gets a dashed line or a shaded band. A band has an edge, and the edge suggests more certainty than the forecast has. Dither can thin out without an edge.
- **What we chose:** the known days are the lit dither slab from the line chart, ending at today. After today the values turn to dust, and dust past the storage limit turns orange. Dragging the day back recomputes the forecast from the days before it, and a thin line shows what happened next.
- **Media hook:** a clip of the day being dragged back while the dust swings after it. Page: `demo/prototypes/forecast.html`.

### The dust stopped being a cone (2026-12-26)

- **The itch:** "the dust falling off goes way too linear if we can have the dust thing bit more expressive".
- **The system behind it:** the first version lit each dot by its plain probability. That is always a smooth cone, so no tuning of the dots would have helped.
- **What we chose:** 30 wisps of different weight and width, curling tightly near the day and in longer sweeps far from it. On each day their centres are scaled to the forecast's middle and spread. The curls themselves are drawn, not simulated.
- **Motion:** the dust moves only when the day or the limit moves. The far end trails the near end, the cloud billows, then it settles.
- **What we dropped:** a sharper, curlier version that looked like tangled string.
- **The proof:** looked at in the browser at rest, mid-drag and settled, at desktop and phone width. A frame took about 2 ms to compute on the laptop, measured before the final tuning.

### The forecast joins the library, and the charts join dithered.dev (2026-12-26)

- **The itch:** "add it to the charts library and show me all components and also lets bring it into the dither dev platform".
- **The system behind it:** the library drew charts but left their type and layout styles in its demo, so no other site could use it without copying them.
- **What we chose:** `ForecastChart` paints the known days with whichever material is picked, and draws the dust on that material's own grid. Pixel gets 8px dust (4px since 2026-12-27). The day and the limit are sliders that work with a pointer or the keyboard. The shared styles moved into the library.
- **The site:** a Charts page shows all four charts in four materials and six palettes. The package isn't on npm, so a script copies the source into the site's repository and records the commit it came from.
- **What looking caught:** after a theme switch the dust kept the old theme's tones, because a canvas holds painted colours. It repaints now.
- **The proof:** both sliders dragged with a mouse, the keyboard reading checked, all four materials photographed, plus the light theme and a 390px screen. Both projects type-checked and built without errors in the 16:00 batch, and the built page was opened in the browser. No tests were run.
- **What the review caught:** neon read the code cold and found ten problems. The worst was in the maths: "reaches 500 GB around" used the chance of being over the limit on one day, which is lower than the chance of having reached it by that day. It also found a crash on empty data, small numbers flattened by the scale, and labels running off a phone's edge.
- **Media hook:** the Charts page with the material switched while the forecast is dragged back.

### The gallery took the site's look (2026-12-27)

- **The itch:** "what is this dumbass page make it carry the visual style of dithered platform so that we can integrate it there".
- **The system behind it:** the gallery kept the retro look of the first kit specimen while the charts moved on, so charts were being judged on a surface they never ship on.
- **The fix:** the gallery uses dithered.dev's background, type, controls and framed cards. The site's own Charts page got the same cards. The bench and filmstrip pages keep their plain look.
- **The proof:** looked at in the browser at 1440px in dark. No tests were run.

### Ranked bars and a donut (2026-12-27)

- **The itch:** "lets add few more stuff". The owner picked the donut and ranked bars, whose prototypes were waiting.
- **What we chose:** each chart got its own painter in all four materials, so the kit's promise that every material draws every chart still holds. Donut segments use one palette, a tone each, because a color per segment would look like a second set of data.
- **What looking caught:** the prototype's pixel ring left out whole pixels between segments, and the gaps read as breaks. Segments now part along the pixels' own edges.
- **What measuring caught:** on a phone the ranked bars started at desktop length and ran out of the card before they shrank. Lengths now travel as a share of the scale, so a new width applies at once.
- **The proof:** both charts were looked at in four materials, with a row and a segment selected, before and after a change of data. No tests were run, and the code hasn't been type-checked yet.
- **Media hook:** pin Trees, then step from October to November and watch it climb from fourth to second.

### The donut got four looks (2026-12-27)

- **The itch:** "the donut chart just doesn't feel that good to me, like everything looks the same".
- **The system behind it:** a rule carried over from bars said a second color means a second set of data. In a donut each segment is its own thing, so one palette in five shades only made five subjects look alike. It was also the one flat chart in the library.
- **What we tried:** five directions drawn side by side with the current one, in `demo/prototypes/donut-r2.html`. The owner liked four: "allow to choose few of these variations natively i liked 1 , 3, 4 and 5".
- **The fix:** `variant` takes flat, raised, stepped or textured, in every material. Color or pattern names the segments, so a selected one slides out of the ring instead of changing color.
- **What looking caught:** the pink palette's shadow is blue, which gave the last segment a wall that belonged to another color. Orange took its place.
- **The proof:** all sixteen combinations of variant and material were looked at on one sheet. No tests were run, and the code hasn't been type-checked yet.
- **Media hook:** one ring stepping through the four variants.

### Looking past the dotted fade (2026-12-27)

- **The itch:** "i would like to polish this as well, as this is the same reigerated look that every one implements for dithered experiences", about the ranked bars.
- **The system behind it:** every bar is a light-to-dark fade in the same dot pattern. The dots decorate the bar and say nothing about the value.
- **What we tried:** eight directions beside the current one, in `demo/prototypes/ranked-r2.html`. In each one the dots have a job: showing a picture, crumbling at the newest end, counting, or gathering at the value. The owner's answer: "halftone is the and counted is the only one which looks like something we can ship , window is good too but other ones feels like you are forcing".
- **What we built:** halftone, counted and window, as variants. Halftone is the default because it suits any numbers. The old fade stays as `shaded` and is no longer on the site.
- **The move between orders:** "hey the ranked bar transition animation isn't really good". Every bar resized and moved at the same time, and rows showed through each other's dots as they crossed. It has two beats now. Lengths change in place with their numbers counting along, then rows change lanes: climbers pass in front on the page's own background, and the others fade and pass behind.
- **What looking caught:** gooey's melting effect dropped the small dots, so its bars seemed to start halfway along and the shortest one lost its end. In the move, a lower climber could cover the new leader.
- **The proof:** every look and material on one sheet, the three looks in dark and light with a row selected, and the move as nine captured frames. Its speed hasn't been judged live, and no tests were run.
- **Media hook:** the sheet of nine.

### Bars and lines got the same looks (2026-12-27)

- **The itch:** "yes make both bar and line have the same varients".
- **What we chose:** each idea kept its meaning in a new shape. A bar is a ranked row stood on its end. Under a line, dots hang from the line and shrink toward the axis, each unit is a layer, and the area opens onto the picture.
- **What looking caught:** the picture made for ranked rows put a small, stretched sun off to one side of standing bars, so upright charts have a picture of their own.
- **The proof:** both charts were looked at in three looks and four materials with a day selected, and in light theme for one material. No tests were run.
- **Media hook:** the halftone line, with its dots following the curve.

### An API people can stay on (2026-12-27)

- **The itch:** "can you ensure our api quality is upto the bar of high quality libraries like radix and this https://evilcharts.com/docs/echarts/line-chart/static".
- **How we found it:** read Radix's slider and composition pages and EvilCharts' line chart, then checked every prop of ours against them.
- **What was wrong:** no `ref`, `className` or custom colors. Selection was an index in five charts and a name in one. Some materials were values and some were functions. A missing value was drawn as 0. Bars and lines ignored the width they were given. About sixty internals were exported.
- **What we chose:** one line still makes a finished chart, and children replace its layout. The parts have flat names such as `ChartTitle`, because `Chart.Title` can't be read in a React Server Component. The rules are in `docs/API.md`.
- **The proof:** a page of edge cases at `#api` in the gallery: a goal line, pounds, a gap in a line, loading, empty and forty long names. No type-check, build or test has run on it yet.

### Colors for paper (2026-12-27)

- **The itch:** "also the colors look horrible on white we have to nail the aesthetic as much as we nail motion and the behaviour , the aesthetic is what make people click".
- **The system behind it:** the palettes were made for a dark page. On a light one the bright ends were mixed with black text to keep them visible, so dots went purple, pale, then grey-brown.
- **What we tried:** one ink, two inks and an overprint, for six palettes on white and black, in `demo/prototypes/inks-r1.html`. The colors are Radix Colors steps.
- **The fix:** every palette has inks for each kind of page. The hue turns as the value rises, pink into violet or amber into red. Charts read the page's text color to know which to use. Dark pages improved too, because the tips no longer wash out to white.
- **What came back:** "too much contrast on the right side", about the forecast. Past half density the dust filled every cell, so the guess was a solid shape and louder than the known days. It now always leaves gaps, and its ink thins where a value is less likely and further away.
- **Media hook:** the row of six palettes on white, before and after.

## Four more standard charts

### Stacked bars, scatter, radar and a gauge (2026-12-27)

- **The itch:** "lets go back to adding a few more standard charts item".
- **What we chose:** charts people expect in any library, each with a drawing that does a job. Earlier feedback on the ranked bars was "the same reiterated look that every one implements for dithered experiences", so dots alone weren't enough.
- **Stacked bars:** only the lowest part of a stack can be compared from bar to bar. Picking a series in the legend moves it down to the axis. Each series has a pattern as well as a palette, so it can be read without color.
- **Scatter:** dots on a grid behind the points swell where points crowd together.
- **Radar:** dots swell toward the value's edge, and a dashed outline holds a second profile.
- **Gauge:** dots swell along the arc and stop at the exact value, with a mark for a target.
- **What looking caught:** gooey's cloud vanished because its filter drops see-through dots. Two groups in the scatter were yellow and orange in the dark. Both are fixed.
- **Also fixed:** the 10:00 build's only type error, in the ranked bars.
- **Not checked:** the four charts haven't been type-checked or built.
- **Media hook:** picking Video in the stacked chart's legend, with the parts changing places. Page: `#more` in the demo.

## Models and agents

### Pixel got finer (2026-12-27)

- **The itch:** "in the pixel mode the pixel size in bar chart and all is way too big like it start loosing the aesthetic and start looking like large blob".
- **The system behind it:** every pixel chart drew in 8px squares, a size chosen for pixel art at poster scale. A bar is 24px wide, so it was three squares across, and the change in dot size had no room to show.
- **The fix:** 4px everywhere, set in two places instead of nine. A bar is six across. Dots come in three sizes, and an ordered pattern mixes one size into the next so there is no hard band.
- **The proof:** every pixel chart in the gallery looked at in the dark. No tests were run.
- **Media hook:** one bar chart at 8px and at 4px.

### Comparing models and reading agent runs (2026-12-27)

- **The itch:** "think about the agents performance and benchmarks and how the models comparison is shown add some items from that perspective".
- **How we chose:** we looked at how METR, Artificial Analysis and Princeton's agent leaderboard show results, and listed the questions a reader has. Then we built only the forms the library couldn't draw.
- **Is this one really better?** `IntervalChart` draws each score inside a cloud of dots that thins out where the true value is unlikely. Point at a model and its range runs down the plot. Models it touches stay lit and the rest step back. Overlap is a quick guide, not a significance test, so the label says "overlaps 4 others" and not "tied".
- **What does better cost?** `ScatterChart` takes `better` and a log axis. It joins the models nothing beats on both score and cost, and names them.
- **Better at what?** `MatrixChart` shows models by benchmark. Press a benchmark and the rows move into its order.
- **Does it work every time?** The same chart, counted: five blocks for five tries.
- **Where does it stop working?** `MultiLineChart`, for success by length of task. It also closes the oldest gap in the library, a chart with several lines.
- **What did the agent do?** `TraceChart` lays steps along time, one lane per agent, stacked where they ran at once. A failed step is hollow with a cross.
- **What looking caught:** names on the cost frontier ran into each other, so one that would touch another now waits for the pointer. Rows changing places in the matrix showed through each other's dots.
- **Not checked:** not type-checked or built, and neon hasn't reviewed it.
- **Media hook:** pressing Predictability in the matrix and watching the rows change places. Page: `#evals` in the demo.

### A real run, played back (2026-12-27)

- **The itch:** "make the example carry real name and semantically real tasks", "dont confuse them with random names", and "animate the agent runs ... show it across time", with an offer: "you can go through my logs to simulate a real agent run".
- **The system behind it:** the first examples had models called Heron and Otter, because we didn't want to print scores we had made up beside real names. Real names needed real scores, so the answer was to go and get them.
- **The models:** task lengths, success curves and runs per task are METR's published data (CC BY 4.0). Scores, costs and minutes are Artificial Analysis's. Reliability is Princeton HAL's. All were read on 27 December 2026, and the sources are in `demo/eval-samples.ts`.
- **The run:** no simulation was needed. On 4 November a lead agent gave four agents one chart each to prototype for this library, reviewed the drafts and sent three round again. The session logs had every call with its time. 88 steps in 12 minutes and 2 seconds, two of them failed calls.
- **What we did to it:** calls of one kind in a row became one step, and we wrote the steps' names. The time spent writing a call belongs to that step. Long gaps before a call are shown as Thinking.
- **Playback:** steps appear when they start and grow until they end, and each agent's current step is written over its bar. The whole run plays in 14 seconds, with a slider to stop anywhere. It plays once when first seen, and not at all for visitors who ask for less motion.
- **What looking caught:** waiting was the loudest pattern on the chart, because it is the longest step. It is faint dots now, and the lead's twelve minutes read as what they were: mostly waiting, then a burst of reviews.
- **Where it went:** the owner said it "goes more into component category rather than chart", and it does. It left this library the same day, before any release, and is `DitherAgentRun` on dithered.dev's Components page.
- **Media hook:** the lanes playing from start to finish.

## Open gaps

- The tests were written for the old props and need rewriting.
- Neon hasn't reviewed the API or the inks: its quota was used up that day.
- The tests for bar and line charts were written for the shaded look, which is no longer the default. Some of them will fail until they are updated.
- `ForecastChart`, `RankedChart` and `DonutChart` have no tests.
- The forecast expects one value per day with no gaps, and a limit that is approached from below.
- Reduced motion is written but hasn't been watched.

## Shipped · 2026-W52

- Nothing released.
