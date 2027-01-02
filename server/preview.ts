import { randomUUID } from 'node:crypto';
import type { Page } from 'playwright-core';
import { groupShades, hexToRgb, normalizeHex, overrideCss, recolour, rgbToHex, type Change, type Family, type Pair } from '../src/colorEngine.ts';
import { KINDS, selectorOf, type Step } from '../src/fix.ts';
import { hideWaiting, layFixes, repaint, scrollThrough, showWaiting, textPairs, themeControls, toFirst, type Listed } from './collect.ts';
import { ScanError } from './network.ts';
import { SCHEMA, countVisit, endpoint, openSite, readColours, readView } from './scan.ts';
import { lookAt } from './themes.ts';

const MAX_SESSIONS = 3, IDLE_MS = 90_000, ACTION_MS = 15_000, MAX_REQUEST = 32_768; // a list of fixes is the longest request
const LIMITS = { ms: 300_000, bytes: 80e6, requests: 1500, navigations: 20, fonts: true }; // people look at these pictures, so they get the site's own lettering

type Session = Awaited<ReturnType<typeof openSite>> & { busy: boolean; idle: NodeJS.Timeout; fixed?: boolean };
const sessions = new Map<string, Session>();
let opening = 0;

async function end(id: string) {
  const session = sessions.get(id);
  if (!session) return;
  sessions.delete(id);
  clearTimeout(session.idle);
  await session.close();
}

const inside = (value: unknown, max: number) => {
  if (typeof value !== 'number' || !(value >= 0 && value <= max)) throw new ScanError('That point is outside the preview.');
  return value;
};

/** Colour changes sent with every action, so the page is repainted after whatever the action did to it. */
function readChanges(input: unknown): Change[] {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > 24) throw new ScanError('Those colour changes are not valid.');
  return input.map((c: Partial<Change> | null) => {
    const from = typeof c?.from === 'string' ? normalizeHex(c.from) : null, to = typeof c?.to === 'string' ? normalizeHex(c.to) : null;
    if (!from || !to) throw new ScanError('Those colour changes are not valid.');
    return { from, to };
  });
}

/** Works out replacements for a listing. The listing comes from the page, so anything malformed is dropped. */
export function planRepaint(listed: unknown, families: Family[], changes: Change[]) {
  const bases = families.map(f => f.hex), { colours, variables } = (listed ?? {}) as Partial<Listed>;
  const rows = (value: unknown) => (Array.isArray(value) ? value.slice(0, 3000) as unknown[] : []).flatMap(row => {
    const [key, rgba] = Array.isArray(row) ? row as unknown[] : [];
    if (typeof key !== 'string' || !Array.isArray(rgba) || rgba.length !== 4 || !rgba.every(Number.isFinite)) return [];
    const [r, g, b, alpha] = rgba as number[], hex = rgbToHex(r, g, b);
    return [{ key, hex, alpha: Math.min(1, Math.max(0, alpha)), to: recolour(hex, bases, changes) }];
  });
  const used = rows(colours), onPage = new Set(used.map(c => c.hex));
  const css = (hex: string, alpha: number) => { const { r, g, b } = hexToRgb(hex); return alpha === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${+alpha.toFixed(3)})`; };
  const long = (hex: string, alpha: number) => alpha === 1 ? hex : hex + Math.round(alpha * 255).toString(16).padStart(2, '0').toUpperCase();
  const own = rows(variables).filter(v => v.to && onPage.has(v.hex) && /^--[\w-]{1,80}$/.test(v.key));
  return {
    colours: Object.fromEntries(used.flatMap(c => c.to ? [[c.key, css(c.to, c.alpha)]] : [])),
    variables: Object.fromEntries(own.map(v => [v.key, css(v.to!, v.alpha)])),
    css: overrideCss(own.map(v => [v.key, long(v.hex, v.alpha), long(v.to!, v.alpha)] as const), families, changes),
  };
}

/** Checks what the page reported about its text. */
export function readPairs(input: unknown): Pair[] {
  const hex = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) ? rgbToHex(...v as [number, number, number]) : null;
  return (Array.isArray(input) ? input.slice(0, 60) as (Record<string, unknown> | null)[] : []).flatMap(p => {
    const text = hex(p?.text), background = hex(p?.background);
    return text && background ? [{ text, background, large: p!.large === true, count: Number(p!.count) || 1, sample: String(p!.sample).slice(0, 40) }] : [];
  });
}

/** Turns a list of fixes into rules. Only places, kinds and colours are accepted, never CSS: the selector is rebuilt and escaped here. */
export function readFixes(input: unknown): [at: string, selector: string, css: string][] {
  if (!Array.isArray(input) || !input.length || input.length > 150) throw new ScanError('Those fixes are not valid.');
  return input.map((s: Partial<Step> | null) => {
    const selector = typeof s?.at === 'string' ? selectorOf(s.at) : null, hex = typeof s?.hex === 'string' ? normalizeHex(s.hex) : null;
    if (!selector || !hex || typeof s?.kind !== 'string' || !Object.hasOwn(KINDS, s.kind)) throw new ScanError('Those fixes are not valid.');
    const { after, rule } = KINDS[s.kind];
    return [s.at!, selector, `${selector}${after}{${rule(hex)}}`];
  });
}

const windowOf = (page: Page) => page.viewportSize() ?? { width: 1280, height: 800 };
/** The longest picture of a page, which also bounds what one answer can weigh. */
const TALLEST = 10_000;
/** The whole page from its top, so that it can be scrolled where it is shown. */
async function shoot(page: Page) {
  const { width, height } = windowOf(page), tall = Number(await page.evaluate(() => { scrollTo({ top: 0, behavior: 'instant' }); return document.documentElement.scrollHeight; })) || 0;
  // In one long picture nothing is ever scrolled to, so what waits for that is shown.
  await page.evaluate(showWaiting);
  const shot = await page.screenshot({ type: 'jpeg', quality: 72, scale: 'device', fullPage: true, clip: { x: 0, y: 0, width, height: Math.min(TALLEST, Math.max(height, tall)) } }).finally(() => page.evaluate(hideWaiting).catch(() => {}));
  return `data:image/jpeg;base64,${shot.toString('base64')}`;
}
async function bothWays(page: Page) {
  await page.evaluate(layFixes, { on: false });
  const before = await shoot(page);
  await page.evaluate(layFixes, { on: true });
  return { before, image: await shoot(page) };
}
/** Goes to the theme the fixes are for, lays them on, and measures the page again, so that what did not work can be named. `again` is for other colours on a page that is there already. */
export async function tryFixes(page: Page, body: Record<string, unknown>, again = false) {
  const rules = readFixes(body.fixes), press = (Array.isArray(body.press) ? body.press.slice(0, 3) : []).map(p => String(p).slice(0, 50));
  if (!again) {
    await page.evaluate(scrollThrough); // brings in what loads late, as a scan does
    if (body.dark === true) await page.emulateMedia({ colorScheme: 'dark' });
    for (const control of press) { await page.evaluate(themeControls, control); await page.waitForTimeout(600); }
    if (body.dark === true) await page.waitForTimeout(600);
  }
  const missing: unknown = await page.evaluate(layFixes, { rules, on: true }), theme = await lookAt(page, 'With the fixes', true);
  const top = again ? 0 : Number(await page.evaluate(toFirst, rules.map(([, selector]) => selector))) || 0;
  return { top, theme, missing: (Array.isArray(missing) ? missing : []).filter(m => rules.some(([at]) => at === m)), ...(again ? { image: await shoot(page) } : await bothWays(page)) };
}

async function show(id: string, { page }: Session, changes: Change[]) {
  const listed: unknown = await page.evaluate(repaint, undefined);
  // Read before repainting: these are always the site's own colours.
  const { url, colors } = await readColours(page);
  const pairs = readPairs(await page.evaluate(textPairs));
  const before = changes.length ? await shoot(page) : undefined;
  const { css, ...next } = planRepaint(listed, groupShades(colors), changes);
  if (changes.length) await page.evaluate(repaint, next);
  const found: unknown = await page.evaluate(themeControls, undefined);
  const controls = Array.isArray(found) ? found.filter((c): c is string => typeof c === 'string').slice(0, 16).map(c => c.slice(0, 50)) : [];
  return { id, url, colors, css, pairs, controls, before, image: await shoot(page) };
}

/** From the middle of the window, where a page that scrolls inside a box has that box. */
async function wheel(page: Page, up: boolean) { const { width, height } = windowOf(page); await page.mouse.move(width / 2, height / 2); await page.mouse.wheel(0, up ? -600 : 600); }

/** The whole vocabulary of a preview: no typing, no scripts, no arbitrary navigation. */
async function act(id: string, session: Session, body: Record<string, unknown>) {
  const { page } = session, changes = readChanges(body.changes);
  if (body.action === 'recolour') return show(id, session, changes);
  if (body.action === 'fix') {
    const made = await tryFixes(page, body, session.fixed);
    session.fixed = true;
    return { id, url: page.url(), ...made };
  }
  if (session.fixed) { // only for pages that scroll inside a box: the rest are shown whole
    if (body.action !== 'scroll') throw new ScanError('Unknown preview action.');
    await wheel(page, body.up === true);
    await page.waitForTimeout(400);
    return { id, url: page.url(), ...await bothWays(page) };
  }
  await page.evaluate(repaint, undefined); // the site's own switches must act on its own colours
  if (body.action === 'inspect') {
    const started = Date.now(), theme = await lookAt(page, 'As shown in the preview', false);
    return { schemaVersion: SCHEMA, url: page.url(), colors: theme.colors, scannedAt: new Date(started).toISOString(), ms: Date.now() - started, themes: [theme], notes: ['Keyboard focus is not tried in a preview. Use Scan website for that.'] };
  }
  switch (body.action) {
    case 'click': {
      const { width, height } = windowOf(page), x = inside(body.x, width), y = inside(body.y, TALLEST);
      const from = Number(await page.evaluate(top => { scrollTo({ top, behavior: 'instant' }); return scrollY; }, y < height ? 0 : y - height / 2)) || 0;
      await page.mouse.click(x, Math.min(height - 1, Math.max(0, y - from)));
      break;
    }
    case 'scroll': await wheel(page, body.up === true); break;
    case 'scheme': await page.emulateMedia({ colorScheme: body.dark === true ? 'dark' : 'light' }); break;
    case 'press': await page.evaluate(themeControls, String(body.control).slice(0, 50)); break;
    default: throw new ScanError('Unknown preview action.');
  }
  await page.waitForTimeout(500);
  await page.waitForLoadState('load', { timeout: 5000 }).catch(() => {});
  return show(id, session, changes);
}

/** `{ url }` opens a preview; `{ id, action }` works with it; `{ id, action: 'close' }` ends it. */
export const handlePreview = endpoint(async (body, client) => {
  if (body.id === undefined) {
    countVisit(client);
    if (sessions.size + opening >= MAX_SESSIONS) throw new ScanError('Every preview is in use. Try again in a few minutes.', 503);
    opening++;
    const site = await openSite(body.url, LIMITS, readView(body.view)).finally(() => { opening--; }), id = randomUUID();
    const session = { ...site, busy: false, idle: setTimeout(() => void end(id), IDLE_MS) };
    sessions.set(id, session);
    site.page.on('close', () => void end(id));
    try { return await site.run(show(id, session, [])); } catch (e) { await end(id); throw e; }
  }
  const id = String(body.id), session = sessions.get(id);
  if (body.action === 'close') { await end(id); return {}; }
  if (!session) throw new ScanError('This preview has ended. Open it again to continue.', 410);
  if (session.busy) throw new ScanError('The preview is still working.', 409);
  session.busy = true;
  clearTimeout(session.idle);
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new ScanError('The website stopped responding, so the preview was closed.', 504)), ACTION_MS); });
  try { return await Promise.race([session.run(act(id, session, body)), late]); }
  catch (e) {
    // A bad request leaves the page usable; a limit or a hang does not.
    if (!(e instanceof ScanError) || e.status !== 400) await end(id);
    throw e;
  } finally {
    clearTimeout(timer);
    session.busy = false;
    if (sessions.has(id)) session.idle = setTimeout(() => void end(id), IDLE_MS);
  }
}, MAX_REQUEST);
