import test from 'node:test';
import assert from 'node:assert/strict';
import { contrastIssues, decodeRecipe, encodeRecipe, EXPORTS, exportPalette, contrastRatio, interfaceTone, rgbToHex, hexToRgb, familyAt, familyOf, generatePalette, groupShades, HARMONIES, hexToHsv, hsvToHex, inkOn, overrideCss, recolour, shiftShade, siteTheme, paintSite, closestHarmony, describePalette, extractColours, gradientCss, isNeutral, lookalikes, mix, notations, readable, mergePalettes, recipeFor, sharedColours, simulate, siteTokens } from '../src/colorEngine.ts';

test('contrastRatio matches WCAG reference values', () => {
  assert.equal(contrastRatio('#000000', '#FFFFFF').toFixed(2), '21.00');
  assert.equal(contrastRatio('#767676', '#FFFFFF').toFixed(2), '4.54');
  assert.equal(contrastRatio('#FF0000', '#FFFFFF').toFixed(2), '4.00');
});

test('site themes stay readable for every rule and keep roles named by a scan', () => {
  for (const base of ['#2477F2', '#000000', '#FFFFFF', '#808080', '#FFFF00', '#00FF00', '#FF00FF']) for (const { id } of HARMONIES) {
    const theme = siteTheme(generatePalette(base, id, 5));
    assert.ok(contrastRatio(theme.text, theme.background) >= 4.5, `${base} ${id} text`);
    assert.ok(contrastRatio(inkOn(theme.primary), theme.primary) >= 4.5, `${base} ${id} button`);
  }
  const scanned = siteTheme([{ role: 'Link', hex: '#8DD6FF' }, { role: 'Page background', hex: '#0D1117' }, { role: 'Body text', hex: '#EEEEEE' }]);
  assert.deepEqual([scanned.background, scanned.text, scanned.primary], ['#0D1117', '#EEEEEE', '#8DD6FF']);
});

test('HSV conversion round-trips, including greys', () => {
  for (const hex of ['#2477F2', '#000000', '#FFFFFF', '#808080', '#FF0000', '#062C64', '#B1F224']) assert.equal(hsvToHex(hexToHsv(hex)), hex);
  assert.deepEqual(hexToHsv('#FF0000'), { h: 0, s: 1, v: 1 });
});

test('shades of one colour are grouped and move together', () => {
  const families = groupShades(['#F7F3EA', '#963426', '#191A18', '#7D291D', '#DCD8D1', '#3366CC', '#696864', '#E01A22'].map(hex => ({ hex, role: 'x' })));
  assert.deepEqual(families.map(f => [f.name, f.shades.map(s => s.hex)]), [
    ['Light neutrals', ['#F7F3EA', '#DCD8D1']], ['Red', ['#E01A22', '#963426', '#7D291D']], ['Dark neutrals', ['#696864', '#191A18']], ['Blue', ['#3366CC']],
  ]);
  // A muted accent is still a colour; warm paper and ink are not.
  assert.deepEqual(groupShades(['#101211', '#A2BCB0', '#EAE6DC', '#86A395'].map(hex => ({ hex, role: 'x' }))).map(f => f.name), ['Dark neutrals', 'Green', 'Light neutrals']);
  assert.deepEqual(families.map(f => f.hex), ['#F7F3EA', '#963426', '#191A18', '#3366CC']);
  assert.match(overrideCss([['--veil', '#96342680', '#2477F280']], families, [{ from: '#963426', to: '#2477F2' }]), /--veil: #2477F280;/);
  const bases = families.map(f => f.hex), changes = [{ from: '#963426', to: '#2477F2' }];
  assert.equal(recolour('#963426', bases, changes), '#2477F2');
  assert.equal(familyOf(recolour('#7D291D', bases, changes)!, ['#2477F2']), '#2477F2');
  assert.equal(recolour('#3366CC', bases, changes), undefined);
  assert.equal(recolour('#00AA00', bases, changes), undefined);
  // Order from light to dark survives even the extremes.
  for (const to of ['#000000', '#FFFFFF', '#808080', '#FFFF00']) {
    const [a, b, c] = ['#E01A22', '#963426', '#7D291D'].map(s => shiftShade(s, '#963426', to)).map(h => contrastRatio(h, '#000000'));
    assert.ok(a >= b && b >= c, to);
  }
  assert.match(shiftShade('#000000', '#FFFFFF', '#000000'), /^#[0-9A-F]{6}$/);
  assert.equal(overrideCss([['--title', '#963426', '#2477F2']], families, changes), ':root {\n  --title: #2477F2; /* was #963426 */\n}\n');
  assert.match(overrideCss([], families, changes), /--red-2: #2477F2; \/\* was #963426 \*\//);
  assert.equal(overrideCss([], families, []), '');
  // Spraying hits the page as it looks now, so a repainted colour still finds its own family.
  assert.equal(familyAt('#F7F3EA', families, changes)?.name, 'Light neutrals');
  assert.equal(familyAt('#E01A22', families, [])?.name, 'Red');
  assert.equal(familyAt('#2477F2', families, changes)?.name, 'Red');
  assert.equal(familyAt('#00AA00', families, changes), undefined);
});

test('the interface stays readable in every palette it takes its colours from', () => {
  const over = (top: string, under: string, amount: number) => { const a = hexToRgb(top), b = hexToRgb(under); return rgbToHex(a.r * amount + b.r * (1 - amount), a.g * amount + b.g * (1 - amount), a.b * amount + b.b * (1 - amount)); };
  for (const base of ['#2477F2', '#B1F224', '#FF0000', '#FFFF00', '#0000FF', '#00FFFF', '#808080', '#000000', '#FFFFFF', '#963426'])
    for (const { id } of HARMONIES) for (const mode of ['light', 'dark'] as const) {
      const t = interfaceTone(generatePalette(base, id, 5), mode), at = `${base} ${id} ${mode}`;
      assert.ok(contrastRatio(over(t.fg, t.bg, .66), t.bg) >= 4.5, `muted text, ${at}`);
      assert.ok(contrastRatio(over(t.fg, t.bg, .66), t.surface) >= 4.5, `muted text on a card, ${at}`);
      // Switching theme must not touch the palette's own colour.
      assert.equal(t.primary, generatePalette(base, id, 5)[0].hex);
      for (const fill of [t.primary, t.primaryHover]) assert.ok(contrastRatio(t.onPrimary, fill) >= 4.5, `button label, ${at}`);
    }
});

test('a palette survives its link, and bad links fall back', () => {
  const recipe = { base: '#C2410C', harmony: 'triadic' as const, size: 6, locks: { 1: '#00FF00', 4: '#123456' }, placed: { background: 3, accent: 0 } };
  assert.deepEqual(decodeRecipe(encodeRecipe(recipe)), recipe);
  assert.equal(decodeRecipe(''), null);
  assert.equal(decodeRecipe('base=javascript:alert(1)'), null);
  assert.deepEqual(decodeRecipe('base=C2410C&rule=nope&size=999&lock=9-000000.1-zzz&site=b9.x1.<b>'), { base: '#C2410C', harmony: 'chromatic38', size: 5, locks: {} });
});

test('every export holds every colour, under its own name', () => {
  const colors = [...generatePalette('#2477F2', 'monochromatic', 5), { role: 'Main', hex: '#010203' }, { role: 'Main', hex: '#040506' }];
  for (const { value } of EXPORTS) {
    const out = exportPalette(value, colors, { base: '#2477F2', harmony: 'monochromatic', size: 5, locks: {} });
    if (value !== 'shadcn') for (const c of colors) assert.ok(out.includes(c.hex), `${value} ${c.hex}`);
    if (value === 'figma' || value === 'json') assert.ok(JSON.parse(out));
    else if (value === 'android') assert.equal(out.split('<color ').length - 1, out.split('</color>').length - 1);
    else assert.equal(out.split('{').length, out.split('}').length);
    if (value === 'figma') assert.equal(Object.keys(JSON.parse(out).color).length, colors.length);
  }
});

test('a recolour that hides text is reported with a fix that works', () => {
  const families = groupShades([{ hex: '#FFFFFF', role: 'x' }, { hex: '#111111', role: 'x' }, { hex: '#963426', role: 'x' }]);
  const pairs = [{ text: '#FFFFFF', background: '#963426', large: false, count: 3, sample: 'Buy' }, { text: '#111111', background: '#FFFFFF', large: false, count: 9, sample: 'Body' }];
  assert.deepEqual(contrastIssues(pairs, families, []), []);
  assert.deepEqual(contrastIssues(pairs, families, [{ from: '#963426', to: '#1D4ED8' }]), []);
  const changes = [{ from: '#963426', to: '#B1F224' }], [issue, ...rest] = contrastIssues(pairs, families, changes);
  assert.equal(issue.sample, 'Buy'); assert.equal(rest.length, 0); assert.ok(issue.ratio < 4.5 && issue.fix);
  assert.deepEqual(contrastIssues(pairs, families, [issue.fix!]), []);
});

test('hand-placed colours override the sample site and keep the rest readable', () => {
  const colors = generatePalette('#2477F2', 'triadic', 3);
  assert.deepEqual(paintSite(colors, {}), siteTheme(colors));
  const dark = paintSite([...colors, { role: 'Dark', hex: '#0B0C10' }], { background: 3, accent: 0 });
  assert.equal(dark.background, '#0B0C10');
  assert.equal(dark.accent, colors[0].hex);
  assert.ok(contrastRatio(dark.text, dark.background) >= 4.5);
  assert.deepEqual(paintSite(colors, { primary: 7 }), siteTheme(colors)); // a smaller palette drops the placement
});

test('every rule gives the palette size that was asked for, in distinct colours of its own hues', () => {
  for (const { id } of HARMONIES) for (const size of [3, 4, 5, 6, 8]) for (const base of ['#2477F2', '#C2410C', '#FDE68A', '#1E1B4B']) {
    const colors = generatePalette(base, id, size), at = `${base} ${id} ${size}`;
    assert.equal(colors.length, id === 'chromatic38' ? 4 : size, at);
    assert.equal(new Set(colors.map(c => c.hex)).size, colors.length, at);
    assert.equal(new Set(colors.map(c => c.role)).size, colors.length, at);
  }
  const hues = generatePalette('#2477F2', 'complementary', 8).map(c => Math.round(hexToHsv(c.hex).h));
  assert.ok(hues.every((h, i) => Math.abs(h - hues[i % 2]) <= 1), hues.join());
for (const { id } of HARMONIES) for (const base of ['#2477F2', '#C2410C', '#000000']) assert.equal(generatePalette(base, id, 5)[0].hex, base);
});

test('greys give distinct swatches under every rule', () => {
  for (let v = 0; v < 256; v += 5) for (const { id } of HARMONIES) for (const size of [3, 8]) {
    const base = rgbToHex(v, v, v), colors = generatePalette(base, id, size).map(c => c.hex);
    assert.ok(isNeutral(base));
    assert.equal(new Set(colors).size, id === 'chromatic38' ? 4 : size, `${base} ${id} ${colors}`);
  }
});

test('a list of colours comes back exactly from its recipe and link', () => {
  for (const colors of [['#8A3324', '#F4E9CD', '#2F4858'], ['#111111', '#222222', '#333333', '#444444'], generatePalette('#C2410C', 'triadic', 6).map(c => c.hex)]) {
    const r = decodeRecipe(encodeRecipe(recipeFor(colors)))!;
    assert.deepEqual(generatePalette(r.base, r.harmony, r.size).map((c, i) => r.locks[i] ?? c.hex), colors);
  }
  for (const id of ['complementary', 'triadic', 'tetradic', 'analogous'] as const) assert.equal(closestHarmony(generatePalette('#2477F2', id, 5).map(c => c.hex)), id);
});

test('palettes are described the same way every time', () => {
  assert.deepEqual(describePalette(['#2477F2', '#B1F224']), describePalette(['#2477F2', '#B1F224']));
  assert.equal(describePalette(['#111111', '#888888', '#F5F5F5']).word, 'Minimal');
  const warm = describePalette(['#C2410C', '#EAB308']), cool = describePalette(['#1D4ED8', '#0891B2']);
  assert.ok(warm.warm > .9 && cool.warm < .1);
  for (const { id } of HARMONIES) for (const base of ['#000000', '#FFFFFF', '#00FF00']) assert.ok(!/undefined|NaN/.test(JSON.stringify(describePalette(generatePalette(base, id, 5).map(c => c.hex)))));
});

test('colour vision, contrast fixes and interface tokens', () => {
  for (const v of ['protanopia', 'deuteranopia', 'tritanopia', 'grey'] as const) for (const c of ['#FFFFFF', '#000000']) assert.ok(contrastRatio(simulate(c, v), c) < 1.02, `${v} ${c}`);
  assert.deepEqual(lookalikes(['#D9534F', '#8A8A3A'], 'normal'), []);
  assert.equal(lookalikes(['#D9534F', '#8A8A3A'], 'deuteranopia').length, 1);
  assert.equal(readable('#111111', '#FFFFFF'), '#111111');
  for (const base of ['#2477F2', '#FDE68A', '#000000', '#FFFFFF', '#808080', '#39FF14']) for (const { id } of HARMONIES) {
    const colors = generatePalette(base, id, 5), t = siteTokens(paintSite(colors, { background: 1 }));
    for (const k of ['text', 'muted', 'success', 'warning', 'error'] as const) assert.ok(contrastRatio(t[k], t.background) >= 4.49 || k === 'text', `${base} ${id} ${k} ${t[k]} on ${t.background}`);
    for (const k of ['primary', 'secondary', 'accent'] as const) assert.ok(contrastRatio(t[k], t[`on-${k}`]) >= 4.49, `${base} ${id} ${k}`);
  }
});

test('mixing, notations and gradients', () => {
  assert.equal(mix('#2477F2', '#B1F224', 0), '#2477F2'); assert.equal(mix('#2477F2', '#B1F224', 1), '#B1F224');
  assert.equal(notations('#FF0000').find(([k]) => k === 'OKLCH')![1], 'oklch(62.8% 0.258 29)');
  const css = gradientCss({ type: 'linear', angle: 90, stops: [{ hex: '#B1F224', at: 100 }, { hex: '#2477F2', at: 0 }] });
  assert.ok(css.startsWith('linear-gradient(90deg, #2477F2 0%, ') && css.endsWith('#B1F224 100%)'));
  assert.equal(css.split('%').length - 1, 5);
});

test('an image gives its main colours, and where they are', () => {
  const data = new Uint8ClampedArray(40 * 10 * 4);
  for (let i = 0; i < 400; i++) data.set(i % 40 < 24 ? [200, 30, 30, 255] : i % 40 < 36 ? [20, 40, 160, 255] : [0, 0, 0, 0], i * 4);
  const found = extractColours(data, 40, 5);
  assert.deepEqual(found.map(c => c.hex), ['#C81E1E', '#1428A0']);
  assert.ok(Math.abs(found[0].share - 2 / 3) < .01 && found[1].x >= 24 && found[1].x < 36);
  assert.deepEqual(extractColours(new Uint8ClampedArray(16), 2, 5), []);
});

test('links from before the base came first keep the colours they were shared with', () => {
  const shown = (query: string) => { const r = decodeRecipe(query)!; return generatePalette(r.base, r.harmony, r.size).map((c, i) => r.locks[i] ?? c.hex); };
  assert.deepEqual(shown('base=C2410C&rule=analogous&size=5'), ['#C20C8D', '#C20C32', '#C2410C', '#C29C0C', '#8DC20C']); // as the live site showed it
  assert.equal(shown('base=C2410C&rule=analogous&size=5&lock=1-123456')[1], '#123456');
  assert.equal(shown('base=2477F2&rule=monochromatic&size=5').length, 5);
  assert.equal(shown('v=2&base=C2410C&rule=analogous&size=5')[0], '#C2410C');
  for (const rule of ['analogous', 'monochromatic']) { const q = `base=C2410C&rule=${rule}&size=4`; assert.deepEqual(shown(encodeRecipe(decodeRecipe(q)!)), shown(q)); }
});

test('comparing and merging palettes', () => {
  const a = ['#2477F2', '#B1F224', '#111111'], b = ['#2578F0', '#FF5500', '#121212', '#FFFFFF'];
  assert.deepEqual(sharedColours(a, b).sort(), [[0, 0], [2, 2]]);
  const mixed = mergePalettes(a, b);
  assert.equal(mixed[0], a[0]); assert.equal(mixed.length, 5); assert.ok(mixed.includes('#FF5500') && !mixed.includes('#2578F0'));
  assert.deepEqual(mergePalettes(['#000000'], ['#000000']), ['#000000']);
});

test('analogous exports name plus and minus apart', () => {
  const out = exportPalette('css', generatePalette('#C2410C', 'analogous', 5), { base: '#C2410C', harmony: 'analogous', size: 5, locks: {} });
  assert.ok(out.includes('--color-analogous-plus-1:') && out.includes('--color-analogous-minus-1:'));
});
