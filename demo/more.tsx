import {type ReactNode} from 'react';
import {gooey} from '../src/material/gooey';
import {pixel} from '../src/material/pixel';
import {solid} from '../src/material/solid';
import {GaugeChart} from '../src/charts/GaugeChart';
import {RadarChart} from '../src/charts/RadarChart';
import {ScatterChart} from '../src/charts/ScatterChart';
import {StackedChart} from '../src/charts/StackedChart';

/** #more: stacked bars, scatter, radar and the gauge, in every look and material. */
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SCREEN = days.map((day, i) => ({day, reading: [42, 35, 51, 28, 20, 64, 73][i], video: [30, 44, 26, 52, 71, 95, 80][i], chat: [25, 31, 38, 29, 46, 22, 18][i]}));
const names = {reading: 'Reading', video: 'Video', chat: 'Chat'};
const Card = ({children, wide}: {children: ReactNode; wide?: boolean}) => <article className="card" data-wide={wide || undefined}><div className="stage">{children}</div></article>;

/* Walks: steps are gathered round a stroll and a hike, with a few between. */
const noise = (i: number) => ((Math.sin(i * 127.1) * 43758.5453) % 1 + 1) % 1 + ((Math.sin(i * 311.7) * 24634.6345) % 1 + 1) % 1 - 1;
const WALKS = Array.from({length: 74}, (_, i) => {
  const hike = i % 5 < 2;
  return {walk: `Walk ${i + 1}`, kind: hike ? 'Hike' : 'Stroll', minutes: Math.round((hike ? 118 : 46) + noise(i + 1) * (hike ? 62 : 38)), km: +((hike ? 8.4 : 3.6) + noise(i + 1) * (hike ? 2.2 : 1.4) + noise(i + 200) * (hike ? 3.4 : 2)).toFixed(1)};
});

const COFFEE = [['Body', 7, 5], ['Sweet', 8, 6], ['Acid', 5, 8], ['Bitter', 3, 6], ['Fruit', 6, 7], ['Finish', 9, 6]].map(([note, mine, house]) => ({note: String(note), mine: Number(mine), house: Number(house)}));

export function MorePage() {
  const shared = {data: SCREEN, x: 'day', y: ['reading', 'video', 'chat'], names, unit: 'min'} as const;
  return (
    <main className="gallery">
      <div className="cards">
        <Card><GaugeChart value={353} max={500} unit="GB" target={400} targetName="Plan" title="Storage used" caption="This month" /></Card>
        <Card><GaugeChart value={8240} max={10000} target={8000} title="Steps" caption="Ticks" variant="ticks" palette="ember" /></Card>
        {[pixel, gooey, solid].map((material) => <Card key={material.name}><GaugeChart value={72} title={material.name} material={material} palette="iris" /></Card>)}
        <Card><GaugeChart value={9} title="Barely started" palette="moss" target={60} /></Card>
        <Card><RadarChart data={COFFEE} x="note" y="mine" title="Ethiopia, washed" caption="Tasting notes out of 10" max={10} /></Card>
        <Card><RadarChart data={COFFEE} x="note" y="mine" against="house" againstName="House blend" title="Against the house blend" max={10} palette="ember" defaultSelected="Finish" /></Card>
        <Card><RadarChart data={COFFEE} x="note" y="mine" title="Counted" variant="counted" max={10} palette="moss" /></Card>
        {[pixel, gooey, solid].map((material) => <Card key={material.name}><RadarChart data={COFFEE} x="note" y="mine" against="house" title={material.name} material={material} palette="riso" max={10} /></Card>)}
        <Card><ScatterChart data={WALKS} x="minutes" y="km" name="walk" xUnit="min" unit="km" title="Walks" caption="Distance by time" /></Card>
        <Card><ScatterChart data={WALKS} x="minutes" y="km" name="walk" group="kind" palette="ember" xUnit="min" unit="km" title="Strolls and hikes" caption="Grouped" defaultSelected="Walk 12" /></Card>
        {[pixel, gooey, solid].map((material) => <Card key={material.name}><ScatterChart data={WALKS} x="minutes" y="km" name="walk" xUnit="min" unit="km" title={material.name} material={material} palette="riso" /></Card>)}
        <Card><ScatterChart data={WALKS} x="minutes" y="km" name="walk" variant="points" title="Points" palette="moss" /></Card>
        <Card><StackedChart {...shared} title="Screen time" caption="Minutes a day" /></Card>
        <Card><StackedChart {...shared} title="Video on the axis" caption="Picked in the legend" defaultSeries="video" defaultSelected="Fri" /></Card>
        <Card><StackedChart {...shared} title="Side by side" caption="Grouped" variant="grouped" palette="tide" /></Card>
        <Card><StackedChart {...shared} title="Shares" caption="Of each day" variant="share" palette="ember" /></Card>
        {[pixel, gooey, solid].map((material) => <Card key={material.name}><StackedChart {...shared} title={material.name} material={material} /></Card>)}
      </div>
    </main>
  );
}
