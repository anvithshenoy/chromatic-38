import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePalette } from '../src/colorEngine.ts';
import { DEFAULTS, SHAPES } from '../src/css.ts';
import { starterPage } from '../src/starter.ts';

test('the starter page is complete, needs nothing from outside, and cannot be broken into', () => {
  const palette = generatePalette('#C2410C', 'triadic', 3), link = 'https://chromatic-38.vercel.app/tools?v=2&tools=a--><script>x</script>';
  for (const [style] of SHAPES) for (const dark of ['device', 'attribute'] as const) for (const show of [undefined, 'dark'] as const) {
    const page = starterPage({ ...DEFAULTS, dark, shape: { ...DEFAULTS.shape, style } }, palette, { name: '</style><b>', link, show });
    assert.doesNotMatch(page, /undefined|NaN|<b>|<script>x/);
    assert.doesNotMatch(page.replace(/<!--.*?-->/gs, '').replaceAll('http://www.w3.org/2000/svg', ''), /https?:|@import| src=/);
    for (const tag of ['html', 'head', 'style', 'body', 'main', 'section', 'div', 'a', 'article', 'script', 'button']) assert.equal(page.match(new RegExp(`<${tag}[ >]`, 'g'))?.length, page.match(new RegExp(`</${tag}>`, 'g'))?.length, tag);
    for (const [, name] of page.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(page.includes(`${name}: `), name);
    assert.equal(page.includes('id="theme"'), dark === 'attribute' && !show);
  }
});
