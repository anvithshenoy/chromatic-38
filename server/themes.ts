import type { Page } from 'playwright-core';
import type { Edge, Focus, Mode, Space, Status, Surface, TextPair, Theme } from '../src/audit.ts';
import { needFor } from '../src/audit.ts';
import { contrastRatio, hexToOklab, normalizeHex, oklabDistance } from '../src/colorEngine.ts';
import { inspect, scrollThrough, settle, themeControls } from './collect.ts';
import { readColours } from './scan.ts';

type Row = Record<string, unknown>;
const KINDS = ['text', 'heading', 'link', 'action', 'placeholder', 'logo', 'disabled'] as const, SURFACES = ['raised', 'sunken', 'card', 'section', 'box'] as const, TONES = ['success', 'warning', 'error', 'info'] as const, DOUBTS = ['gradient', 'afloat', 'decoration'] as const;
const rows = (value: unknown, max: number) => (Array.isArray(value) ? value.slice(0, max) : []).filter((r): r is Row => !!r && typeof r === 'object');
const text = (value: unknown, max = 120) => typeof value === 'string' ? value.slice(0, max) : '';
const number = (value: unknown, max: number) => typeof value === 'number' && value >= 0 ? Math.min(value, max) : 0;
const colour = (value: unknown) => typeof value === 'string' ? normalizeHex(value) : null;
const one = <T extends string>(value: unknown, of: readonly T[]) => of.find(v => v === value);
const lightness = (hex: string) => hexToOklab(hex).L;

/** Light or dark, judged by what covers the page and not by its first background alone. */
export function judgeMode(cover: readonly (readonly [string, number])[]): Mode {
  const light = cover.reduce((n, [hex, share]) => n + (lightness(hex) >= .6 ? share : 0), 0), known = cover.reduce((n, [, share]) => n + share, 0);
  return known < .2 ? 'unknown' : light / known >= .7 ? 'light' : light / known <= .3 ? 'dark' : 'mixed';
}

/** Checks a page's own report. It is untrusted: unknown words, bad colours and endless lists are dropped. */
export function readTheme(input: unknown): Omit<Theme, 'how' | 'colors' | 'viewport'> {
  const raw = (input && typeof input === 'object' ? input : {}) as Row;
  const list = (value: unknown, max: number) => (Array.isArray(value) ? value.slice(0, max) as unknown[] : []);
  const cover = list(raw.cover, 30).flatMap((row): [string, number][] => { const [hex, share] = Array.isArray(row) ? row as unknown[] : [], known = colour(hex); return known ? [[known, number(share, 1)]] : []; });
  const body = colour(raw.body) ?? '#FFFFFF', bodyShare = cover.find(([hex]) => hex === body)?.[1] ?? 0;
  const canvas = bodyShare >= .15 || !cover.length ? body : cover[0][0], mode = judgeMode(cover);
  const texts = rows(raw.texts, 400).flatMap((t): TextPair[] => {
    const kind = one(t.kind, KINDS), pairs = list(t.options, 6).flatMap((o): [string, string][] => { const [a, b] = Array.isArray(o) ? o.map(colour) : []; return a && b ? [[a, b]] : []; });
    if (!kind || !pairs.length) return [];
    const size = number(t.size, 999), weight = number(t.weight, 1000), sorted = pairs.sort((a, b) => contrastRatio(...a) - contrastRatio(...b)), best = sorted[sorted.length - 1];
    // On a gradient, text that fails even at its easiest point certainly fails. Otherwise its hardest point is shown, as something to check.
    const always = t.doubt === 'gradient' && contrastRatio(...best) < needFor({ size, weight }), [ink, background] = always ? best : sorted[0];
    return [{ text: ink, background, size, weight, kind, at: text(t.at), sample: text(t.sample, 40), count: Math.max(1, number(t.count, 5000)), faded: t.faded === true, doubt: always ? undefined : one(t.doubt, DOUBTS) }];
  });
  const fields = rows(raw.fields, 60).flatMap((f): Edge[] => { const outside = colour(f.outside); return outside ? [{ edges: list(f.edges, 12).flatMap(e => colour(e) ?? []), outside, at: text(f.at), count: Math.max(1, number(f.count, 5000)), doubt: one(f.doubt, DOUBTS) }] : []; });
  const surfaces = rows(raw.surfaces, 80).flatMap((s): Surface[] => {
    const fill = colour(s.fill), outside = colour(s.outside), kind = one(s.kind, SURFACES);
    return fill && outside && kind ? [{ fill, outside, border: colour(s.border) ?? undefined, shadow: s.shadow === true, kind, at: text(s.at), count: Math.max(1, number(s.count, 5000)) }] : [];
  });
  const focus = rows(raw.focus, 15).map((f): Focus => ({ at: text(f.at), changed: f.changed === true, native: f.native === true, marks: list(f.marks, 12).flatMap((m): [string, string][] => { const [a, b] = Array.isArray(m) ? m.map(colour) : []; return a && b ? [[a, b]] : []; }) }));
  const statuses = rows(raw.statuses, 40).flatMap((s): Status[] => { const hex = colour(s.hex), tone = one(s.tone, TONES); return hex && tone ? [{ tone, hex, cue: s.cue === true, at: text(s.at) }] : []; });
  const tokens = list(raw.tokens, 300).flatMap(row => { const [name, value, hex] = Array.isArray(row) ? row as unknown[] : [], known = colour(hex); return known && /^--[\w-]{1,80}$/.test(String(name)) ? [{ name: String(name), value: text(value, 100), hex: known }] : []; });
  const spaces = rows(raw.spaces, 120).flatMap((s): Space[] => { const kind = one(s.kind, ['padding', 'margin', 'gap']), value = number(s.value, 9999); return kind && value ? [{ value, kind, at: text(s.at), count: Math.max(1, number(s.count, 50_000)) }] : []; });
  const nearly = rows(raw.nearly, 20).map(n => ({ x: number(n.x, 9999), near: number(n.near, 9999), at: text(n.at), count: Math.max(1, number(n.count, 5000)) }));
  const missed = (raw.missed ?? {}) as Row, scheme = text(raw.scheme, 30), meta = text(raw.meta, 30), share = (test: (l: number) => boolean) => Math.round(cover.reduce((n, [hex, part]) => n + (test(lightness(hex)) ? part : 0), 0) * 100);
  const evidence = [`Light colours cover about ${share(l => l >= .6)}% of the page and dark ones ${share(l => l < .6)}%`, `Page background ${canvas}`,
    ...(scheme && scheme !== 'normal' ? [`CSS color-scheme: ${scheme}`] : []), ...(meta ? [`color-scheme meta tag: ${meta}`] : []), ...list(raw.hints, 6).map(h => text(h, 80)).filter(Boolean)];
  const notes = [
    ...(raw.cut === true ? [`The page has ${number(raw.elements, 1e6)} elements. Only the first 5,000 were read.`] : []),
    ...(number(raw.frames, 999) ? [`${number(raw.frames, 999)} embedded frame(s) were not read.`] : []),
    ...(number(raw.shadows, 5000) ? [`${number(raw.shadows, 5000)} web component(s) with their own shadow tree were not read.`] : []),
  ];
  return { mode, canvas, evidence, notes, elements: Math.min(5000, number(raw.elements, 1e6)), cover, texts, missed: { count: number(missed.count, 5000), at: list(missed.at, 5).map(a => text(a)) }, fields, surfaces, statuses, focus, tokens, layout: { spaces, nearly } };
}

/** Reads the page as it stands. Focus is only tried where nobody is using the page. */
export async function lookAt(page: Page, how: string, tryFocus: boolean): Promise<Theme> {
  await page.evaluate(settle);
  const { colors } = await readColours(page), theme = readTheme(await page.evaluate(inspect, tryFocus));
  const share = (hex: string) => theme.cover.reduce((n, [other, part]) => n + (oklabDistance(hex, other) < .02 ? part : 0), 0);
  return { ...theme, how, viewport: page.viewportSize() ?? { width: 0, height: 0 }, colors: colors.map(c => ({ ...c, share: Math.round(share(c.hex) * 1000) / 1000 })) };
}

/** The control most likely to lead to the wanted theme, leaving out ones already tried. */
export function pickControl(names: unknown, wanted: 'light' | 'dark', tried: readonly string[]) {
  const score = (name: string) => new RegExp(`^${wanted}( mode| theme)?$`, 'i').test(name) ? 4 : new RegExp(`\\b${wanted}\\b`, 'i').test(name) ? 3 : /\b(dark|light|night|day)\b/i.test(name) ? 2 : /theme|appearance|colou?r (mode|scheme)/i.test(name) ? 1 : 0;
  return (Array.isArray(names) ? names.slice(0, 16) : []).filter((n): n is string => typeof n === 'string' && !tried.includes(n) && score(n) > 0).sort((a, b) => score(b) - score(a))[0];
}

/** Reads the theme a visitor gets, then looks for the other one: by the device setting, or the page's own switch. Fills `themes` as it goes, so a limit keeps what was read. */
export async function bothThemes(page: Page, themes: Theme[], notes: string[]) {
  await page.evaluate(scrollThrough);
  const first = await lookAt(page, 'As it opens on a device set to light', true), start = new URL(page.url());
  themes.push(first);
  const light = lightness(first.canvas) >= .6, wanted = light ? 'dark' : 'light';
  const flipped = async (how: string, device = false) => {
    await page.waitForTimeout(600);
    const now = new URL(page.url());
    if (now.origin + now.pathname !== start.origin + start.pathname) throw new Error('The page changed its address while switching theme.');
    const next = await lookAt(page, how, true);
    if ((lightness(next.canvas) >= .6) === light) {
      // The page kept its theme. Text that changed all the same follows the device instead of the page.
      const known = new Set(first.texts.map(t => t.at + t.text + t.background)), places = new Set(first.texts.map(t => t.at));
      if (device) first.strays = next.texts.filter(t => places.has(t.at) && !known.has(t.at + t.text + t.background)).slice(0, 20);
      return false;
    }
    themes.push(next);
    return true;
  };
  if (light) {
    await page.emulateMedia({ colorScheme: 'dark' });
    if (await flipped('With the device set to dark', true)) return;
    await page.emulateMedia({ colorScheme: 'light' });
  }
  // A switch may be a menu, so what it reveals is looked at too.
  const tried: string[] = [];
  while (tried.length < 3) {
    const control = pickControl(await page.evaluate(themeControls, undefined), wanted, tried);
    if (!control) break;
    tried.push(control);
    await page.evaluate(themeControls, control);
    if (await flipped(`By pressing “${control.slice(0, 50)}” on the page`)) return;
  }
  notes.push(tried.length ? `No ${wanted} theme appeared after trying: ${tried.join(', ')}.` : `No ${wanted} theme was found. If the site has one, open a preview, switch to it there and press Scan this view.`);
}
