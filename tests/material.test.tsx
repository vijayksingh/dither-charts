import assert from 'node:assert/strict';
import test from 'node:test';
import {BAYER} from '../src/dither';

// dither-icons' matrix, as written in registry/default/dither-shader.tsx (M-1).
const ICONS_BAYER = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21];

test('charts dither with exactly the icons\' Bayer 8x8 matrix', () => {
  assert.deepEqual([...BAYER], ICONS_BAYER);
});
