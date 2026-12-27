import {BarChart, ChartCaption, ChartHeader, ChartPlot, ChartReference, ChartTitle, ChartValue, LineChart} from '../src';

/** #api: the parts, and what happens at the edges. */
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => ({day, cups: [3, 5, 4, null, 6, 2, 1][i], spent: [12.5, 18, 15.25, 9, 24, 6.5, 4][i]}));
const none: typeof days = [];
const money = (v: number) => `£${v.toFixed(2)}`;

export function ApiPage() {
  return (
    <main className="gallery">
      <div className="cards">
        <article className="card"><div className="stage">
          <BarChart data={days} x="day" y="spent" format={money} palette="ember" aria-label="Spent on coffee" className="mine" max={30}>
            <ChartHeader>
              <div>
                <ChartTitle asChild><h3>Coffee money</h3></ChartTitle>
                <ChartCaption>With a goal line and pounds</ChartCaption>
              </div>
              <ChartValue />
            </ChartHeader>
            <ChartPlot grid={false}><ChartReference value={20}>Budget</ChartReference></ChartPlot>
          </BarChart>
        </div></article>
        <article className="card"><div className="stage">
          <LineChart data={days} x="day" y="cups" unit="cups" title="Cups" caption="Thursday is missing" defaultSelected="Fri" palette="tide" />
        </div></article>
        <article className="card"><div className="stage"><BarChart data={days} x="day" y="cups" title="Loading" loading height={120} /></div></article>
        <article className="card"><div className="stage"><LineChart data={none} x="day" y="cups" title="Empty" empty="No cups this week" height={120} /></div></article>
        <article className="card" data-wide><div className="stage"><BarChart data={Array.from({length: 40}, (_, i) => ({name: `Station ${i + 1}`, riders: 20 + ((i * 37) % 61)}))} x="name" y="riders" title="Forty long names" variant="counted" palette="moss" selectedPalette={['#3b0f2a', '#8a1c5c', '#d6409f', '#f29ccb', '#fde6f2']} defaultSelected="Station 9" /></div></article>
      </div>
    </main>
  );
}
