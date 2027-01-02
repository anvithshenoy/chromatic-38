import test from 'node:test';
import assert from 'node:assert/strict';
import { runAudit, STANDARD, type TextPair, type Theme } from '../src/audit.ts';
import { contrastRatio } from '../src/colorEngine.ts';
import { fixesFor, selectorOf } from '../src/fix.ts';

const pair = (t: Partial<TextPair>): TextPair => ({ text: '#999999', background: '#FFFFFF', size: 16, weight: 400, kind: 'text', at: 'p.note', sample: 'Hello', count: 1, faded: false, ...t });
const theme = (t: Partial<Theme>): Theme => ({ mode: 'light', how: '', evidence: [], canvas: '#FFFFFF', viewport: { width: 1280, height: 800 }, elements: 1, colors: [], cover: [], texts: [], missed: { count: 0, at: [] }, fields: [], surfaces: [], statuses: [], focus: [], tokens: [], notes: [], ...t });
const fix = (t: Theme, name = '') => fixesFor(t, runAudit(t, [t], STANDARD).flatMap(r => r.findings), name);
const hexes = (css: string) => [...css.matchAll(/(?:color:|solid) (#[\dA-F]{6})/g)].map(m => m[1]);

test('selectors are escaped, and words that cannot be one are refused', () => {
  assert.equal(selectorOf('a#top'), 'a#top');
  assert.equal(selectorOf('div.md:flex.p-1.5'), 'div.md\\:flex.p-1\\.5');
  assert.equal(selectorOf('div.2xl:p-4'), 'div.\\32 xl\\:p-4');
  assert.equal(selectorOf('div.card > p.md:dim'), 'div.card > p.md\\:dim');
  assert.equal(selectorOf('p.x{}*/<b>'), 'p.x\\{\\}\\*\\/\\<b\\>');
  for (const bad of ['', '</code><script>', 'p.a b', 'p.a\n', `p.${'a'.repeat(118)}`]) assert.equal(selectorOf(bad), null, bad);
});

test('a fix reaches every place, and its colour passes on every background there', () => {
  const made = fix(theme({ texts: [pair({ also: ['li.meta'] }), pair({ background: '#EEEEEE' })], tokens: [{ name: '--muted', value: '#999', hex: '#999999' }] }));
  assert.match(made.css, /p\.note,\nli\.meta|li\.meta/); assert.match(made.css, /--muted has the old colour/);
  const note = made.css.match(/p\.note[^{]*\{\s*color: (#\w+)/)![1];
  assert.ok(contrastRatio(note, '#EEEEEE') >= 4.5 && contrastRatio(note, '#FFFFFF') >= 4.5);
  assert.equal(made.css.match(/p\.note/g)!.length, 1);
});

test('a rule that would recolour something else, or not work, is left to a person', () => {
  const left = (texts: TextPair[]) => { const made = fix(theme({ texts })); assert.equal(made.css, ''); return [...made.by.values()].flatMap(f => f.left); };
  assert.deepEqual(left([pair({ at: 'span' }), pair({ at: 'span.badge', text: '#FFFFFF', background: '#1144AA' })]), ['span']); // a bare tag reaches the badge too
  assert.deepEqual(left([pair({ at: 'div.a > p' }), pair({ at: 'div.a.b > p.c', text: '#000000' })]), ['div.a > p']);
  assert.deepEqual(left([pair({ at: 'div.a > p' }), pair({ at: 'p#lead', text: '#000000' })]), ['div.a > p']); // its parent and classes are not known
  assert.match(fix(theme({ texts: [pair({ at: 'div.a > p' }), pair({ at: 'div.b > p', text: '#000000' })] })).css, /div\.a > p \{/);
  assert.deepEqual(left([pair({ faded: true })]), ['p.note']);
  assert.deepEqual(left([pair({}), pair({ background: '#777777' }), pair({ background: '#000000' })]).slice(0, 1), ['p.note']); // no grey works on all three
  assert.equal(fix(theme({ texts: [pair({ doubt: 'gradient' })] })).by.size, 0);
});

test('fields, placeholders and focus rings get their own kind of rule', () => {
  const made = fix(theme({ texts: [pair({ kind: 'placeholder', at: 'input#q' })], fields: [{ edges: ['#DDDDDD'], outside: '#FFFFFF', at: 'div.field', count: 1 }], focus: [{ at: 'a.nav', changed: true, native: false, marks: [['#DDDDDD', '#FFFFFF']] }] }), 'Dark');
  assert.match(made.css, /input#q::placeholder \{\n  color: #/); assert.match(made.css, /div\.field \{\n  border: 1px solid #/); assert.match(made.css, /a\.nav:focus-visible \{\n  outline: 2px solid #/);
  assert.match(made.css, /for the dark theme only/); assert.equal(made.steps.length, 3);
  for (const hex of hexes(made.css)) assert.ok(contrastRatio(hex, '#FFFFFF') >= 3, hex);
});
