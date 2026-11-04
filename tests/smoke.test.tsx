import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from '../demo/App';

test('the demo renders its heading', () => {
  const html = renderToStaticMarkup(<App />);
  assert.match(html, /<h1>Dither Charts<\/h1>/);
});
