import test from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio } from '../src/colorEngine.ts';

test('contrastRatio matches WCAG reference values', () => {
  assert.equal(contrastRatio('#000000', '#FFFFFF').toFixed(2), '21.00');
  assert.equal(contrastRatio('#767676', '#FFFFFF').toFixed(2), '4.54');
  assert.equal(contrastRatio('#FF0000', '#FFFFFF').toFixed(2), '4.00');
});
