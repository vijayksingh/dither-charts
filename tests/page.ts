import './dom';
import type {ReactElement} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';

export const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Puts a chart on a page and uses it the way a person does: keys, presses, and what is read out. */
export async function open(chart: ReactElement) {
  const box = document.body.appendChild(document.createElement('div'));
  const root = createRoot(box);
  const show = async (next: ReactElement) => {
    flushSync(() => root.render(next));
    await sleep(0);
  };
  await show(chart);
  const find = (selector: string) => {
    const found = box.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`Nothing on the page matches ${selector}`);
    return found;
  };
  const after = async (act: () => void) => {
    act();
    await sleep(0);
  };
  return {
    find,
    all: (selector: string) => [...box.querySelectorAll<HTMLElement>(selector)],
    show,
    /** Presses a key on the plot, or on another element. */
    key: (key: string, on = '.dc-plot') => after(() => find(on).dispatchEvent(new KeyboardEvent('keydown', {key, bubbles: true, cancelable: true}))),
    press: (button: string) => after(() => [...box.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent!.startsWith(button))!.click()),
    /** What a screen reader is told. */
    said: () => find('[aria-live]').textContent!.trim(),
    /** The large number and the words under it. */
    value: () => [find('.dc-number').textContent!, find('.dc-value-label').textContent!],
    close: () => {
      root.unmount();
      box.remove();
    },
  };
}
