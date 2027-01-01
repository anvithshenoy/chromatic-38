import test from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, generatePalette, HARMONIES } from '../src/colorEngine.ts';
import { DEFAULTS, LIMITS, partColours, PARTS, readTools, SCALES, PRESETS, shadow, SHADOWS, sizeAt, spaceSteps, textSteps, toolCss, type Tools } from '../src/css.ts';

const palette = generatePalette('#2477F2', 'chromatic38', 5);

test('component text and edges are readable for any base, light and dark', () => {
  for (const base of ['#2477F2', '#000000', '#FFFFFF', '#808080', '#FFFF00', '#00FF00', '#FF00FF', '#7F3300', '#0000FF']) for (const { id } of HARMONIES) for (const mode of ['light', 'dark'] as const) {
    const c = partColours(generatePalette(base, id, 5), mode), at = (a: string, b: string, need: number) => assert.ok(contrastRatio(a, b) >= need, `${base} ${id} ${mode}: ${a} on ${b}`);
    at(c['on-primary'], c.primary, 4.5); at(c['on-primary'], c['primary-hover'], 4.5);
    at(c['on-soft'], c.soft, 4.5); at(c['on-soft'], c['soft-hover'], 4.5);
    for (const ground of [c.background, c.surface, c.soft]) at(c.link, ground, 4.5);
    for (const ground of [c.background, c.surface]) { at(c['field-line'], ground, 3); at(c.focus, ground, 3); at(c.text, ground, 4.5); }
  }
});

test('shadows fall away from the light', () => {
  const at = (angle: number) => shadow({ style: 'crisp', depth: 20, strength: 50, angle }, '#2477F2', 'light').split(' ').slice(0, 2).join(' ');
  assert.equal(at(0), '0 10px'); assert.equal(at(90), '-10px 0'); assert.equal(at(-90), '10px 0'); assert.equal(at(180), '0 -10px');
});

test('sizes never shrink up the scale, and phones never get the larger size', () => {
  for (const [style] of SCALES) for (const ratio of [LIMITS.ratio[0], PRESETS[style].ratio, LIMITS.ratio[1]]) for (const size of LIMITS.size) {
    const type = { style, ...PRESETS[style], ratio, size }, steps = textSteps(type);
    for (const s of [...steps, ...spaceSteps(type)]) assert.ok(s.min <= s.max);
    steps.slice(1).forEach((s, i) => assert.ok(s.min >= steps[i].min && s.max >= steps[i].max));
    assert.equal(sizeAt(steps[6], 200), steps[6].min); assert.equal(sizeAt(steps[6], 5000), steps[6].max);
  }
});

test('the CSS is complete: every variable it uses is defined, in every mode', () => {
  for (const [style] of SHADOWS) for (const [part] of PARTS) for (const hover of ['shade', 'lift', 'none'] as const) for (const dark of ['device', 'attribute'] as const) {
    const tools: Tools = { ...DEFAULTS, shadow: { ...DEFAULTS.shadow, style }, parts: { ...DEFAULTS.parts, style: part, hover }, dark };
    for (const piece of ['shadow', 'type', 'parts', 'all'] as const) {
      const css = toolCss(piece, tools, palette), root = css.slice(0, css.indexOf('}'));
      assert.equal(css.split('{').length, css.split('}').length);
      assert.doesNotMatch(css, /NaN|undefined|null/);
      for (const [, name] of css.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(root.includes(`${name}:`), `${piece} uses ${name}`);
      if (piece !== 'type') assert.ok(css.includes(dark === 'device' ? 'prefers-color-scheme: dark' : '[data-theme="dark"]'));
    }
  }
});

test('damaged settings fall back one by one', () => {
  for (const bad of [null, '', '{', '[]', '7', 'null', '{"shadow":5,"type":null}']) assert.deepEqual(readTools(bad), DEFAULTS);
  const mine: Tools = { shadow: { style: 'glow', depth: 30, strength: 80, angle: -45 }, type: { style: 'compact', size: 15, ratio: 1.3, room: 1.2 }, parts: { style: 'soft', corner: 0, line: 2, ring: 4, hover: 'lift' }, dark: 'attribute' };
  assert.deepEqual(readTools(JSON.stringify(mine)), mine);
  assert.equal(readTools(JSON.stringify({ ...mine, shadow: { ...mine.shadow, depth: 9999, style: 'x}body{' } })).shadow.depth, DEFAULTS.shadow.depth);
});
