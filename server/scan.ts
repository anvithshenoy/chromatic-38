import type { IncomingMessage, ServerResponse } from 'node:http';
import { chromium, type Page } from 'playwright-core';
import type { Theme } from '../src/audit.ts';
import { hexToOklab, normalizeHex, oklabDistance } from '../src/colorEngine.ts';
import { collectSamples, type Kind, type Sample } from './collect.ts';
import { ScanError, parseTarget, proxyUrl, resolvePublic, startProxy } from './network.ts';
import { bothThemes } from './themes.ts';

const MAX_BODY = 4096;
const VIEWS = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };
export type View = keyof typeof VIEWS;
/** Anything but a phone is the desktop, as it was before there was a choice. */
export const readView = (value: unknown): View => value === 'phone' ? 'phone' : 'desktop';
/** Across all visitors, so a pay-per-use host cannot run up a bill. */
const SCANS_PER_DAY = Number(process.env.SCANS_PER_DAY) || 1000;
const MAX_CONCURRENT = 2, SCANS_PER_MINUTE = 10, MAX_COLOURS = 12;

const WEIGHT: Record<Kind, number> = { page: 40, logo: 8, action: 6, link: 2, heading: 3, text: 1, surface: 2, border: 1, graphic: 1 };
const ROLE: Record<Kind, string> = { page: 'Page background', logo: 'Brand / logo', action: 'Button / action', link: 'Link', heading: 'Heading text', text: 'Body text', surface: 'Surface', border: 'Border', graphic: 'Unclassified' };

/** Clusters near-identical colours, ranks them and names a role. Samples come from the scanned page, so they are untrusted. */
export function summarise(samples: unknown) {
  const seen = new Map<string, { hex: string; count: number; score: number; kinds: Partial<Record<Kind, number>>; at: string[] }>();
  for (const sample of Array.isArray(samples) ? samples.slice(0, 50_000) as Partial<Sample>[] : []) {
    const hex = typeof sample?.hex === 'string' ? normalizeHex(sample.hex) : null, kind = sample?.kind;
    if (!hex || typeof kind !== 'string' || !Object.hasOwn(WEIGHT, kind)) continue;
    const entry = seen.get(hex) ?? { hex, count: 0, score: 0, kinds: {}, at: [] };
    // Neutrals dominate most pages by count, so saturated colours are weighted up.
    const { a, b } = hexToOklab(hex);
    const score = WEIGHT[kind] * (Math.hypot(a, b) > .04 ? 4 : 1);
    entry.count++; entry.score += score; entry.kinds[kind] = (entry.kinds[kind] ?? 0) + WEIGHT[kind];
    if (typeof sample.at === 'string' && entry.at.length < 4 && !entry.at.includes(sample.at)) entry.at.push(sample.at.slice(0, 120));
    seen.set(hex, entry);
  }
  const clusters: (typeof seen extends Map<string, infer T> ? T : never)[] = [];
  for (const entry of [...seen.values()].sort((x, y) => y.score - x.score).slice(0, 500)) {
    const near = clusters.find(c => oklabDistance(c.hex, entry.hex) < .02);
    if (!near) { clusters.push(entry); continue; }
    near.count += entry.count; near.score += entry.score;
    near.at = [...new Set([...near.at, ...entry.at])].slice(0, 4);
    for (const kind of Object.keys(entry.kinds) as Kind[]) near.kinds[kind] = (near.kinds[kind] ?? 0) + entry.kinds[kind]!;
  }
  return clusters.sort((x, y) => y.score - x.score).slice(0, MAX_COLOURS).map(({ hex, count, kinds, at }) => {
    // The page background is measured directly, so it outranks roles inferred from how often a colour appears.
    const top = kinds.page ? 'page' : (Object.keys(kinds) as Kind[]).sort((x, y) => kinds[y]! - kinds[x]!)[0];
    // How much of the evidence agrees on the role, trusted less when there is little of it.
    const total = (Object.values(kinds) as number[]).reduce((n, v) => n + v, 0), share = kinds[top]! / total;
    const confidence = top === 'page' ? .95 : top === 'graphic' ? 0 : Math.round(share * Math.min(1, .55 + count * .05) * 100) / 100;
    return { hex, role: ROLE[top], count, confidence, at };
  });
}

type Limits = { ms: number; bytes: number; requests: number; navigations: number; fonts?: boolean };
const SCAN: Limits = { ms: 30_000, bytes: 30e6, requests: 400, navigations: 5 };

/** Decides which requests a scanned page may make. The proxy still checks where each one goes. */
export async function guardRequests(page: Page, max: number, held: () => boolean, fonts = false) {
  const main = page.mainFrame();
  let requests = 0;
  await page.context().route('**/*', route => {
    const request = route.request(), type = request.resourceType();
    // While the scanner works the page's theme switch, the page may not leave or load more pictures. 'aborted' keeps the current page.
    if (held() && (type === 'image' || (request.isNavigationRequest() && request.frame() === main))) return route.abort('aborted');
    const refused = ++requests > max || type === 'media' || (type === 'font' && !fonts) || (request.isNavigationRequest() && request.method() !== 'GET');
    return refused ? route.abort() : route.continue();
  });
}

/** Opens a site in its own sandboxed browser. `run` rejects as soon as any limit is hit; `close` always ends the work. */
export async function openSite(input: unknown, limits: Limits, view: View = 'desktop') {
  const url = parseTarget(input);
  await resolvePublic(url.hostname);
  let fail!: (e: ScanError) => void;
  const failed = new Promise<never>((_, reject) => { fail = reject; });
  failed.catch(() => {});
  const timer = setTimeout(() => fail(new ScanError('The website took too long.', 504)), limits.ms);
  const proxy = await startProxy(limits.bytes, () => fail(new ScanError('That page is too large to scan.', 422)));
  // A fresh browser per site: nothing is shared, and closing it always ends the work.
  const launching = chromium.launch({
    chromiumSandbox: true, timeout: SCAN.ms,
    proxy: { server: proxyUrl(proxy), bypass: '<-loopback>' },
    args: ['--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
  });
  const run = <T>(work: Promise<T>) => { work.catch(() => {}); return Promise.race([work, failed]); };
  const close = async () => {
    clearTimeout(timer);
    await launching.then(b => b.close()).catch(() => {});
    proxy.close(); proxy.closeAllConnections();
  };
  let held = false;
  const hold = () => { held = true; };
  const load = async () => {
    const browser = await launching;
    // shortcut: a page without a viewport tag is laid out 390 wide, where a phone would shrink its desktop layout, use isMobile if such sites matter
    const phone = view === 'phone' && { hasTouch: true, deviceScaleFactor: 1.5, userAgent: `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/${browser.version()} Mobile Safari/537.36` };
    const context = await browser.newContext({ ...phone, viewport: VIEWS[view], acceptDownloads: false, serviceWorkers: 'block', colorScheme: 'light', reducedMotion: 'reduce' });
    const page = await context.newPage();
    context.on('page', popup => { popup.close().catch(() => {}); });
    let navigations = 0;
    await guardRequests(page, limits.requests, () => held, limits.fonts);
    page.on('framenavigated', frame => { if (frame === page.mainFrame() && ++navigations > limits.navigations) fail(new ScanError('That page redirects too many times.', 422)); });
    const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 20_000 })
      .catch(e => { console.error('[scan] navigation failed:', e); throw new ScanError('That website could not be loaded.', 502); });
    if (response && response.status() >= 400) throw new ScanError(`The website refused the scan (HTTP ${response.status()}).`, 502);
    await page.waitForLoadState('load', { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(500);
    return page;
  };
  try { return { page: await run(load()), run, close, hold }; }
  catch (e) { await close(); throw e; }
}

export const readColours = async (page: Page) => ({ url: page.url(), colors: summarise(await page.evaluate(collectSamples)) });

/** The result's shape. Raise it when a field changes meaning or goes away; `url` and `colors` are as they were before versions. */
export const SCHEMA = 2;
export async function scan(input: unknown, view: View = 'desktop') {
  const started = Date.now(), site = await openSite(input, SCAN, view);
  try {
    const url = site.page.url(), themes: Theme[] = [], notes: string[] = [];
    site.hold();
    // Once one theme is read, running into a limit costs the other theme, not the whole scan.
    await site.run(bothThemes(site.page, themes, notes)).catch(e => {
      if (!themes.length) throw e;
      if (!(e instanceof ScanError)) console.error('[scan] second theme:', e);
      notes.push('The scan stopped early, so only one theme was checked.');
    });
    return { schemaVersion: SCHEMA, url, colors: themes[0].colors, scannedAt: new Date(started).toISOString(), ms: Date.now() - started, themes: [...themes], notes: [...notes] };
  } finally { await site.close(); }
}

let active = 0, minute = 0, day = 0, today = 0;
const hits = new Map<string, number>();
/** The visitor's address. Behind proxies it is the entry the outermost trusted one added; anything further left can be forged. */
export function clientOf(req: Pick<IncomingMessage, 'headers' | 'socket'>, proxies = Number(process.env.TRUSTED_PROXIES) || 0) {
  const chain = String(req.headers['x-forwarded-for'] ?? '').split(',').map(s => s.trim()).filter(Boolean);
  return (proxies > 0 && chain.at(-proxies)) || req.socket.remoteAddress || '';
}
// shortcut: in-memory limits, move them to a shared store when running several instances
export function countVisit(client: string, perDay = SCANS_PER_DAY) {
  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) { minute = now; hits.clear(); }
  const used = (hits.get(client) ?? 0) + 1;
  hits.set(client, used);
  if (used > SCANS_PER_MINUTE) throw new ScanError('Too many scans. Try again in a minute.', 429);
  const date = Math.floor(now / 1440);
  if (date !== day) { day = date; today = 0; }
  if (++today > perDay) throw new ScanError('The scanner has reached its limit for today. Try again tomorrow.', 429);
}

async function readBody(req: IncomingMessage, max: number): Promise<Record<string, unknown>> {
  // Requiring JSON forces a CORS preflight, so other sites cannot trigger scans from a visitor's browser.
  if (!req.headers['content-type']?.startsWith('application/json')) throw new ScanError('Send the request as JSON.', 415);
  let body = '';
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    body += chunk;
    if (body.length > max) throw new ScanError('The request is too large.', 413);
  }
  try { return JSON.parse(body) ?? {}; } catch { throw new ScanError('The request is not valid JSON.'); }
}

/** Wraps an action as a JSON POST endpoint that only ever returns safe messages. */
export const endpoint = (action: (body: Record<string, unknown>, client: string) => Promise<object>, max = MAX_BODY) => async (req: IncomingMessage, res: ServerResponse) => {
  const send = (status: number, data: object) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(data)); };
  try {
    if (req.method !== 'POST') throw new ScanError('Use POST.', 405);
    send(200, await action(await readBody(req, max), clientOf(req)));
  } catch (e) {
    if (e instanceof ScanError) return send(e.status, { message: e.message });
    console.error('[scan]', e);
    send(500, { message: 'The scanner failed. Check the server log.' });
  }
};

export const handleScan = endpoint(async (body, client) => {
  countVisit(client);
  if (active >= MAX_CONCURRENT) throw new ScanError('The scanner is busy. Try again shortly.', 503);
  active++;
  try { return await scan(body.url, readView(body.view)); } finally { active--; }
});
