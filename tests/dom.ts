// A browser page for the tests. Import it before React: React looks for a document when it loads.
import {after} from 'node:test';
import {JSDOM} from 'jsdom';

const {window} = new JSDOM('<!doctype html><body></body>', {pretendToBeVisual: true, url: 'http://localhost'});
for (const name of ['window', 'document', 'navigator', 'HTMLElement', 'Element', 'Node', 'Event', 'KeyboardEvent', 'MouseEvent', 'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  const value = name === 'window' ? window : (window as unknown as Record<string, unknown>)[name];
  Object.defineProperty(globalThis, name, {configurable: true, writable: true, value});
}

// Its clock would keep the run from ending.
after(() => window.close());
