import test from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, generatePalette, HARMONIES } from '../src/colorEngine.ts';
import { decodeTools, DEFAULTS, encodeTools, LIMITS, partColours, PARTS, PATTERNS, patternColours, readTools, SCALES, PRESETS, shadow, SHADOWS, SHAPES, shapeSvg, sizeAt, spaceSteps, textSteps, toolCss, toolTailwind, type Tools } from '../src/css.ts';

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
  for (const [i, [style]] of SHADOWS.entries()) for (const [part] of PARTS) for (const hover of ['shade', 'lift', 'none'] as const) for (const dark of ['device', 'attribute'] as const) {
    const tools: Tools = { ...DEFAULTS, shadow: { ...DEFAULTS.shadow, style }, parts: { ...DEFAULTS.parts, style: part, hover }, pattern: { ...DEFAULTS.pattern, style: PATTERNS[i][0] }, shape: { ...DEFAULTS.shape, style: SHAPES[i % 3][0] }, dark };
    for (const piece of ['shadow', 'fonts', 'type', 'parts', 'pattern', 'shape', 'motion', 'all'] as const) {
      const css = toolCss(piece, tools, palette), root = css.slice(0, css.indexOf('}'));
      assert.equal(css.split('{').length, css.split('}').length);
      assert.doesNotMatch(css, /NaN|undefined|null/);
      for (const [, name] of css.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(root.includes(`${name}:`), `${piece} uses ${name}`);
      if (!['type', 'fonts', 'motion'].includes(piece) && piece !== 'shape') assert.ok(css.includes(dark === 'device' ? 'prefers-color-scheme: dark' : '[data-theme="dark"]'));
    }
  }
});

test('damaged settings fall back one by one', () => {
  for (const bad of [null, '', '{', '[]', '7', 'null', '{"shadow":5,"type":null}']) assert.deepEqual(readTools(bad), DEFAULTS);
  const mine: Tools = { shadow: { style: 'glow', depth: 30, strength: 80, angle: -45 }, type: { style: 'compact', size: 15, ratio: 1.3, room: 1.2 }, parts: { style: 'soft', corner: 0, line: 2, ring: 4, hover: 'lift' }, pattern: { style: 'grid', gap: 40, thick: 10, turn: 0, strength: 30, colour: 2 }, shape: { style: 'layers', bends: 4, swing: 80, tall: 90, seed: 123, colour: 1 }, fonts: { heading: 'playfair', body: 'inter' }, motion: { style: 'bouncy', speed: 400, travel: 30, bounce: 80, stagger: 0 }, dark: 'attribute' };
  assert.deepEqual(readTools(JSON.stringify(mine)), mine);
  // A link carries every setting. A damaged or shortened one falls back the same way, and a palette link has none.
  const link = (tools: string) => decodeTools(`?v=2&base=2477F2&tools=${tools}`);
  assert.deepEqual(link(encodeTools(mine)), mine); assert.deepEqual(link(encodeTools(DEFAULTS)), DEFAULTS);
  assert.equal(encodeURIComponent(encodeTools(mine)), encodeTools(mine));
  assert.equal(decodeTools('?v=2&base=2477F2'), null);
  for (const bad of ['x', '____', '<b>_1e9_%zz', '9'.repeat(5000)]) assert.deepEqual(link(bad), DEFAULTS);
  assert.deepEqual(link(encodeTools(mine).split('_').slice(0, 5).join('_')), { ...DEFAULTS, dark: mine.dark, shadow: mine.shadow });
  assert.equal(encodeTools(DEFAULTS), 'device_soft_18_55_0_comfortable_16_1.22_1_solid_10_1_3_shade_stripes_24_50_45_20_0_blob_6_50_140_7_0_system_system_swift_220_16_50_60'); // changing the order breaks shared links
  assert.equal(readTools(JSON.stringify({ ...mine, shadow: { ...mine.shadow, depth: 9999, style: 'x}body{' } })).shadow.depth, DEFAULTS.shadow.depth);
});

test('shapes stay inside their box, repeat for a seed, and change with it', () => {
  for (const [style] of SHAPES) for (const bends of LIMITS.bends) for (const swing of LIMITS.swing) for (let seed = 0; seed < 40; seed++) {
    const shape = { ...DEFAULTS.shape, style, bends, swing, seed }, svg = shapeSvg(shape), wide = style === 'blob' ? 200 : 1200;
    assert.equal(svg, shapeSvg(shape)); assert.notEqual(svg, shapeSvg({ ...shape, seed: seed + 1 }));
    for (const [, d] of svg.matchAll(/ d="([^"]+)"/g)) {
      const all = d.match(/-?[\d.]+/g)!.map(Number); assert.equal(all.length % 2, 0);
      const [x, y, ...rest] = all, curves = d.split('C').length - 1; let a = [x, y];
      for (let i = 0; i < curves; i++) {
        const q = rest.slice(i * 6, i * 6 + 6);
        for (let t = 0; t <= 1; t += .05) [0, 1].forEach(k => { const u = 1 - t, v = u ** 3 * a[k] + 3 * u * u * t * q[k] + 3 * u * t * t * q[k + 2] + t ** 3 * q[k + 4]; assert.ok(v >= 0 && v <= [wide, 200][k], `${style} ${bends} ${swing} ${seed}: ${v}`); });
        a = q.slice(4);
      }
    }
  }
});

test('patterns and shapes work with a smaller palette, and full strength is the exact colour', () => {
  const small = palette.slice(0, 3), pattern = { ...DEFAULTS.pattern, colour: 7, strength: 100 };
  assert.equal(patternColours(pattern, small, 'dark')['pattern-ink'], small[1].hex);
  assert.ok(toolCss('shape', { ...DEFAULTS, shape: { ...DEFAULTS.shape, colour: 7 } }, small).includes(small[1].hex));
});

test('the Tailwind version loads once, has both modes, and every name it uses exists', () => {
  for (const dark of ['device', 'attribute'] as const) for (const piece of ['shadow', 'fonts', 'type', 'parts', 'pattern', 'shape', 'motion', 'all'] as const) {
    const css = toolTailwind(piece, { ...DEFAULTS, dark, fonts: { heading: 'fraunces', body: 'inter' } }, generatePalette('#2477F2', 'chromatic38', 4));
    assert.equal(css.match(/@import "tailwindcss";/g)?.length, 1); assert.doesNotMatch(css, /undefined|NaN/);
    assert.equal(css.match(/{/g)?.length, css.match(/}/g)?.length, piece);
    for (const [, name] of css.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(css.includes(`${name}: `), `${piece} ${name}`);
    if (piece === 'shadow') assert.match(css, dark === 'device' ? /prefers-color-scheme: dark/ : /\[data-theme="dark"\] {\n {2}--elevation/);
  }
});
