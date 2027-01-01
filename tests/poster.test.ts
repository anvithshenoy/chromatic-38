import test from 'node:test';
import assert from 'node:assert/strict';
import { fitText } from '../src/poster.ts';

test('a headline fits its box at any length and keeps every word', () => {
  const measure = (text: string) => text.length * .55;
  for (const text of ['Go', 'Paint the town on Sunday', 'x'.repeat(80), 'a '.repeat(40)]) for (const [w, h] of [[900, 500], [300, 900], [2000, 80]]) {
    const { size, lines } = fitText(text, w, h, 200, 1.04, measure);
    assert.ok(size > 0 && size <= 200 && lines.length * size * 1.04 <= h && lines.every(l => measure(l) * size <= w), text);
    assert.equal(lines.join(' '), text.trim());
  }
  assert.deepEqual(fitText('   ', 100, 100, 50, 1, measure), { size: 0, lines: [] });
});
