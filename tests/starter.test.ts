import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePalette } from '../src/colorEngine.ts';
import { DEFAULTS, SHAPES, toolCss } from '../src/css.ts';
import { starterPage } from '../src/starter.ts';
import { brandSheet } from '../src/sheet.ts';
import { FONTS, fontImport, fontOf, PAIRS, pairNote } from '../src/pairs.ts';
import { existsSync } from 'node:fs';
import { describePalette, HARMONIES } from '../src/colorEngine.ts';

test('the starter page is complete, needs nothing from outside, and cannot be broken into', () => {
  const palette = generatePalette('#C2410C', 'triadic', 3), link = 'https://chromatic-38.vercel.app/tools?v=2&tools=a--><script>x</script>';
  for (const [style] of SHAPES) for (const dark of ['device', 'attribute'] as const) for (const show of [undefined, 'dark'] as const) {
    const page = starterPage({ ...DEFAULTS, dark, shape: { ...DEFAULTS.shape, style }, fonts: { heading: 'playfair', body: 'inter' } }, palette, { name: '</style><b>', link, show });
    assert.doesNotMatch(page, /undefined|NaN|<b>|<script>x/);
    assert.doesNotMatch(page.replace(/<!--.*?-->/gs, '').replaceAll('http://www.w3.org/2000/svg', ''), /https?:|@import| src=/);
    for (const tag of ['html', 'head', 'style', 'body', 'main', 'section', 'div', 'a', 'article', 'script', 'button']) assert.equal(page.match(new RegExp(`<${tag}[ >]`, 'g'))?.length, page.match(new RegExp(`</${tag}>`, 'g'))?.length, tag);
    for (const [, name] of page.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(page.includes(`${name}: `), name);
    assert.equal(page.includes('id="theme"'), dark === 'attribute' && !show);
  }
});

test('font pairs get along, have their files and licences, and every palette mood has one', () => {
  for (const p of PAIRS) { assert.ok(pairNote(p).good, p.name); assert.ok(fontOf(p.body).reads, p.name); }
  assert.equal(pairNote({ heading: 'inter', body: 'work-sans' }).good, false); assert.equal(pairNote({ heading: 'playfair', body: 'lora' }).good, false);
  for (const f of FONTS) if ('file' in f) { assert.ok(existsSync(`src/fonts/${f.file}.woff2`), f.name); assert.ok(f.id === 'instrument-sans' || existsSync(`src/fonts/OFL-${f.file}.txt`), f.name); }
  const moods = new Set<string>(); for (let i = 0; i < 3000; i++) moods.add(describePalette(generatePalette(`#${((i * 5591) % 0xffffff).toString(16).padStart(6, '0')}`, HARMONIES[i % 7].id, 5).map(c => c.hex)).word);
  for (const mood of moods) assert.ok(PAIRS.some(p => p.suits.includes(mood)), mood);
  assert.ok(moods.size > 5);
});

test('copied fonts load first, once each, and only when needed', () => {
  const css = (heading: 'lora' | 'sedgwick' | 'system', body: 'lora' | 'inter' | 'system') => toolCss('all', { ...DEFAULTS, fonts: { heading, body } }, generatePalette('#2477F2', 'chromatic38', 4));
  assert.ok(css('sedgwick', 'inter').startsWith('@import url("https://fonts.googleapis.com/css2?family=Sedgwick+Ave+Display&family=Inter:wght@400..700&display=swap");'));
  assert.equal(fontImport({ heading: 'lora', body: 'lora' }).match(/family=/g)!.length, 1);
  assert.ok(!css('system', 'system').includes('@import'));
});

test('the brand sheet lists every colour, needs nothing from outside, and cannot be broken into', () => {
  const palette = generatePalette('#C2410C', 'triadic', 8);
  for (const [style] of SHAPES) for (const mode of ['light', 'dark'] as const) {
    const sheet = brandSheet({ ...DEFAULTS, shape: { ...DEFAULTS.shape, style }, fonts: { heading: 'playfair', body: 'inter' } }, palette, { name: '</title><script>x', mood: '<b>', link: 'https://x.test/--><script>x', mode });
    assert.doesNotMatch(sheet, /undefined|NaN|<b>|<script/);
    assert.doesNotMatch(sheet.replace(/<!--.*?-->/gs, '').replaceAll('http://www.w3.org/2000/svg', ''), /https?:|@import| src=/);
    for (const { hex } of palette) assert.ok(sheet.includes(`<li style="background:${hex}`));
    for (const [, name] of sheet.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(sheet.includes(`${name}: `), name);
  }
});
