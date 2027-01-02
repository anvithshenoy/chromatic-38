import assert from 'node:assert/strict';
import test from 'node:test';
import { duration } from '../src/duration.ts';

test('seconds are put in words, with minutes once there are any', () => {
  assert.deepEqual([0, 1, 9.4, 59.6, 61, 120, 122].map(duration), ['0 seconds', '1 second', '9 seconds', '1 min', '1 min 1 second', '2 mins', '2 mins 2 seconds']);
});
