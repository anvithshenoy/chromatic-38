import test from 'node:test';
import assert from 'node:assert/strict';
import { contrastIssues, decodeRecipe, encodeRecipe, EXPORTS, exportPalette, contrastRatio, interfaceTone, rgbToHex, hexToRgb, familyAt, familyOf, generatePalette, groupShades, HARMONIES, hexToHsv, hsvToHex, inkOn, overrideCss, recolour, shiftShade, siteTheme } from '../src/colorEngine.ts';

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
  const recipe = { base: '#C2410C', harmony: 'triadic' as const, size: 6, locks: { 1: '#00FF00', 4: '#123456' } };
  assert.deepEqual(decodeRecipe(encodeRecipe(recipe)), recipe);
  assert.equal(decodeRecipe(''), null);
  assert.equal(decodeRecipe('base=javascript:alert(1)'), null);
  assert.deepEqual(decodeRecipe('base=C2410C&rule=nope&size=999&lock=9-000000.1-zzz'), { base: '#C2410C', harmony: 'chromatic38', size: 5, locks: {} });
});

test('every export holds every colour, under its own name', () => {
  const colors = [...generatePalette('#2477F2', 'monochromatic', 5), { role: 'Main', hex: '#010203' }, { role: 'Main', hex: '#040506' }];
  for (const { value } of EXPORTS) {
    const out = exportPalette(value, colors, { base: '#2477F2', harmony: 'monochromatic', size: 5, locks: {} });
    if (value !== 'shadcn') for (const c of colors) assert.ok(out.includes(c.hex), `${value} ${c.hex}`);
    if (value === 'figma' || value === 'json') assert.ok(JSON.parse(out));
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
