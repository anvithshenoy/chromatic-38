import test from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, normalizeHex } from '../src/colorEngine.ts';
import { exportSuggestion, gridFit, gridOf, nearestSteps, onGrid, toGrid, isLarge, needFor, readRules, RULES, runAudit, shownRatio, STANDARD, suggestLight, TOKENS, type Space, type TextPair, type Theme } from '../src/audit.ts';
import { judgeMode, pickControl, readTheme } from '../server/themes.ts';
import { summarise } from '../server/scan.ts';

const pair = (t: Partial<TextPair>): TextPair => ({ text: '#222222', background: '#FFFFFF', size: 16, weight: 400, kind: 'text', at: 'p', sample: 'Hello', count: 1, faded: false, ...t });
const theme = (t: Partial<Theme> = {}): Theme => ({ mode: 'light', how: '', evidence: [], canvas: '#FFFFFF', viewport: { width: 1280, height: 800 }, elements: 1, colors: [], cover: [], texts: [], missed: { count: 0, at: [] }, fields: [], surfaces: [], statuses: [], focus: [], tokens: [], notes: [], ...t });
const run = (t: Theme, id: string, all = [t]) => runAudit(t, all, [id]).find(r => r.rule.id === id)!;

test('contrast follows WCAG, and failing ratios are never rounded up to a pass', () => {
  assert.equal(contrastRatio('#000000', '#FFFFFF'), 21);
  assert.equal(shownRatio(contrastRatio('#777777', '#FFFFFF')), '4.47');
  assert.equal(shownRatio(contrastRatio('#767676', '#FFFFFF')), '4.54');
  assert.equal(shownRatio(4.4999), '4.49');
  assert.equal(shownRatio(4.56), '4.56');
});

test('large text starts at 24px, or 18.66px in bold', () => {
  assert.deepEqual([[24, 400], [23.9, 400], [18.66, 700], [18.6, 700], [20, 600]].map(([s, w]) => isLarge(s, w)), [true, false, true, false, false]);
  assert.equal(needFor({ size: 24, weight: 400 }), 3);
  assert.equal(needFor({ size: 16, weight: 700 }), 4.5);
});

test('text contrast: one finding per pair, exemptions, doubt and a correction that works', () => {
  const t = theme({ texts: [pair({ text: '#999999' }), pair({ text: '#999999', at: 'li', count: 3 }), pair({ text: '#CCCCCC', kind: 'disabled' }), pair({ text: '#CCCCCC', kind: 'logo' }), pair({ text: '#AAAAAA', doubt: 'afloat' }), pair({ text: '#949494', size: 30 })] });
  const { status, findings } = run(t, 'text-contrast');
  assert.equal(status, 'found');
  assert.deepEqual(findings.map(f => [f.pair!.text, f.severity, f.count]), [['#AAAAAA', 'warning', 1], ['#999999', 'error', 4]]);
  const fixed = findings[1].advice.match(/#[\dA-F]{6}/)![0];
  assert.ok(contrastRatio(fixed, '#FFFFFF') >= 4.5);
});

test('skipped, passed and nothing to check are kept apart', () => {
  const t = theme({ texts: [pair({})] }), results = runAudit(t, [t], ['text-contrast', 'field-edges']), at = (id: string) => results.find(r => r.rule.id === id)!.status;
  assert.equal(results.length, RULES.length);
  assert.deepEqual([at('text-contrast'), at('field-edges'), at('surfaces')], ['passed', 'nothing', 'skipped']);
});

test('only measured rules may report a problem; opinions stay notes or things to check', () => {
  const t = theme({
    cover: [['#FFFFFF', .95]], texts: [pair({ text: '#000000' }), pair({ kind: 'heading', text: '#333333' })], strays: [pair({ text: '#FF6B70', background: '#EDD1C9' })],
    surfaces: [{ fill: '#FFFFFF', outside: '#FFFFFF', shadow: true, kind: 'card', at: 'div', count: 1 }], focus: [{ at: 'a', changed: false, native: false, marks: [] }, { at: 'b', changed: true, native: false, marks: [['#963426', '#191A18']] }],
    statuses: [{ tone: 'error', hex: '#C00000', cue: false, at: 'i' }, { tone: 'error', hex: '#0000C0', cue: true, at: 'b' }], colors: ['#C00000', '#00A000', '#0000C0', '#C0A000', '#A000C0'].map(hex => ({ hex, role: 'Surface' })),
    fields: [{ edges: ['#EEEEEE'], outside: '#FFFFFF', at: 'input', count: 1 }],
  }), found = runAudit(t, [t], RULES.map(r => r.id)).flatMap(r => r.findings);
  for (const f of found) if (f.kind === 'heuristic') assert.notEqual(f.severity, 'error', f.rule);
  for (const id of ['field-edges', 'focus-contrast', 'focus-visible', 'surfaces', 'flat', 'text-levels', 'accents', 'status', 'theme-mix']) assert.ok(found.some(f => f.rule === id), id);
  assert.equal(new Set(found.map(f => f.id)).size, found.length);
});

test('a colour that stays put in both themes is named in the one where it fails', () => {
  const light = theme({ texts: [pair({ text: '#FF6B70', background: '#FFFFFF' })] }), dark = theme({ canvas: '#111111', mode: 'dark', texts: [pair({ text: '#FF6B70', background: '#111111' })] });
  assert.equal(run(light, 'theme-fixed', [light, dark]).findings.length, 1);
  assert.equal(run(dark, 'theme-fixed', [light, dark]).status, 'passed');
  assert.equal(run(light, 'theme-fixed').status, 'nothing');
});

test('a saved choice of rules is kept, and junk falls back to the standard set', () => {
  assert.deepEqual(readRules('["surfaces","nope"]'), ['surfaces']);
  assert.deepEqual(readRules('[]'), []);
  for (const bad of [null, '{', '"x"']) assert.deepEqual(readRules(bad), STANDARD);
});

test('a suggested light theme reaches its contrast for any brand and source', () => {
  for (const hex of ['#2477F2', '#FFE600', '#000000', '#FFFFFF', '#00FF00', '#7D291D', '#FFB6C1', '#808080']) for (const canvas of ['#FFFFFF', '#F7F3EA', '#101211', '#FFD000']) {
    const s = suggestLight({ themes: [theme({ canvas, colors: [{ hex, role: 'Button / action' }], texts: [pair({ text: '#555555', background: canvas })] })] });
    for (const t of TOKENS) assert.ok(normalizeHex(s.tokens[t]), t);
    const failing = s.checks.filter(c => !c.passes);
    // A pale brand colour is kept as it is, so only its own edge may fall short, and then a note says so.
    assert.ok(failing.every(c => c.text === 'accent') && (!failing.length || s.notes.accent), `${hex} on ${canvas}: ${JSON.stringify(failing)}`);
    for (const option of s.options.accent ?? []) assert.ok(suggestLight({ themes: [theme({ canvas, colors: [{ hex, role: 'Link' }] })] }, { accent: option }).checks.every(c => c.passes || c.text === 'accent'));
  }
});

test('the suggestion exports as CSS, JSON and Tailwind with every token', () => {
  const s = suggestLight({ themes: [theme({ colors: [{ hex: '#2477F2', role: 'Link' }] })] }), json = JSON.parse(exportSuggestion('json', s));
  assert.deepEqual(json.tokens, s.tokens);
  assert.equal(json.checks.length, s.checks.length);
  for (const t of TOKENS) { assert.ok(exportSuggestion('css', s).includes(`\n  --${t}: ${s.tokens[t]};`)); assert.ok(exportSuggestion('tailwind', s).includes(`\n  --color-${t}: ${s.tokens[t]};`)); }
});

test('a page\'s own report is not trusted', () => {
  const empty = readTheme(null);
  assert.deepEqual([empty.mode, empty.texts, empty.canvas], ['unknown', [], '#FFFFFF']);
  const t = readTheme({ body: 'red', cover: [['#111', .9], ['picture', .1], 'x'], texts: [{ options: [['#fff', '#111']], kind: 'text', size: -4, at: 'x'.repeat(999), count: 1e9 }, { options: [['url(x)', '#111']], kind: 'text' }, { options: [['#fff', '#111']], kind: 'constructor' }, null], tokens: [['--ok', '#fff', '#fff'], ['--x;}body{', '#fff', '#fff']], statuses: [{ tone: '__proto__', hex: '#fff' }], fields: 'no', missed: null });
  assert.deepEqual([t.mode, t.canvas, t.texts.length, t.texts[0].at.length, t.texts[0].count, t.texts[0].size], ['dark', '#111111', 1, 120, 5000, 0]);
  assert.deepEqual(t.tokens.map(x => x.name), ['--ok']);
  assert.deepEqual(t.statuses, []);
});

test('on a gradient, text fails for certain only when it fails everywhere', () => {
  const read = (...grounds: string[]) => readTheme({ texts: [{ options: grounds.map(g => ['#777777', g]), kind: 'text', size: 16, weight: 400, doubt: 'gradient' }] }).texts[0];
  assert.deepEqual([read('#000000', '#888888').background, read('#000000', '#888888').doubt], ['#888888', 'gradient']);
  assert.deepEqual([read('#666666', '#888888').background, read('#666666', '#888888').doubt].at(1), undefined);
});

test('theme mode comes from what covers the page', () => {
  assert.equal(judgeMode([['#FFFFFF', .8], ['#111111', .2]]), 'light');
  assert.equal(judgeMode([['#FFFFFF', .1], ['#111111', .9]]), 'dark');
  assert.equal(judgeMode([['#FFFFFF', .5], ['#111111', .5]]), 'mixed');
  assert.equal(judgeMode([['#FFFFFF', .1]]), 'unknown');
});

test('only controls that sound like a theme switch are pressed, best match first', () => {
  const names = ['Colour blue', 'Toggle theme', 'Dark', 'Switch to dark mode', 7];
  assert.equal(pickControl(names, 'dark', []), 'Dark');
  assert.equal(pickControl(names, 'dark', ['Dark']), 'Switch to dark mode');
  assert.equal(pickControl(['Colour blue', 'Delete account', 'Highlight'], 'dark', []), undefined);
  assert.equal(pickControl('junk', 'dark', []), undefined);
});

test('roles carry a confidence, and unclear ones carry none', () => {
  const [a, b] = summarise([...Array(9).fill({ hex: '#2477f2', kind: 'action', at: 'a.btn' }), { hex: '#aaaaaa', kind: 'graphic' }]);
  assert.ok(a.confidence === 1 && a.at[0] === 'a.btn');
  assert.equal(b.confidence, 0);
});

test('the grid is found from the spacing in use, and only strays from it are named', () => {
  const space = (value: number, count = 5): Space => ({ value, count, kind: 'padding', at: `p${value}` }), on = (spaces: Space[], id = 'spacing-grid') => run(theme({ layout: { spaces, nearly: [] } }), id);
  assert.deepEqual([onGrid(16.4, 8), onGrid(12, 8), onGrid(12, 4), toGrid(13, 4), toGrid(3, 8)], [true, false, true, 12, 8]);
  assert.deepEqual([nearestSteps(6, 4), nearestSteps(13, 4), nearestSteps(3, 4), nearestSteps(12, 8)], ['4px or 8px', '12px', '4px', '8px or 16px']);
  assert.equal(gridFit([], 8), 0);
  assert.deepEqual([gridOf([space(8), space(16)]), gridOf([space(8), space(12)])], [8, 4]);
  assert.equal(on([space(8), space(16)]).status, 'passed');
  const stray = on([space(8, 20), space(13)]).findings;
  assert.deepEqual(stray.map(f => [f.severity, f.at, f.count]), [['info', 'p13', 5]]); assert.match(stray[0].advice, /16px/);
  assert.match(on([space(7), space(13), space(16)]).findings[0].title, /does not follow/);
  assert.equal(on([]).status, 'nothing');
  assert.equal(on(Array.from({ length: 15 }, (_, i) => space(8 * (i + 1))), 'spacing-scale').status, 'found');
  assert.equal(run(theme(), 'spacing-grid').status, 'nothing'); // a scan service from before layout was read
});
