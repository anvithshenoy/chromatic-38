import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { chromium, type Browser } from 'playwright-core';
import type { Theme } from '../src/audit.ts';
import { guardRequests } from '../server/scan.ts';
import { bothThemes, lookAt } from '../server/themes.ts';

// Fixed pages in a real browser. The scanner itself refuses local addresses, so these call what it runs once a page is open.
let browser: Browser | undefined, server: Server, home = '', left = 0;
before(async () => {
  browser = await chromium.launch().catch(() => undefined);
  server = createServer((req, res) => { if (req.url !== '/') left++; res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><body></body>'); });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  home = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
after(async () => { await browser?.close(); server.close(); server.closeAllConnections(); });

const open = async (html: string) => {
  const page = await browser!.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto(home); await page.setContent(`<!doctype html><style>body{margin:0;font:16px sans-serif}</style>${html}`);
  return page;
};
const read = async (html: string) => { const page = await open(html); try { return await lookAt(page, '', true); } finally { await page.close(); } };
const both = async (html: string) => { const page = await open(html), themes: Theme[] = [], notes: string[] = []; try { await bothThemes(page, themes, notes); return { themes, notes }; } finally { await page.close(); } };
const find = (t: Theme, sample: string) => { const p = t.texts.find(x => x.sample === sample); return p && [p.text, p.background]; };
const check = (name: string, run: () => Promise<void>) => test(name, { timeout: 30_000 }, async t => browser ? run() : t.skip('Chromium is not installed'));

check('text is measured against what is really behind it', async () => {
  const t = await read(`<body style="background:#fff"><div style="background:#000"><p style="color:rgba(255,255,255,.5)">alpha</p></div>
    <div style="background:#000;opacity:.5"><p style="color:#fff">group</p></div>
    <p style="color:color-mix(in srgb,red 50%,blue)">mixed</p>
    <div style="position:relative;height:60px"><i style="position:absolute;inset:0;background:#123456"></i><span style="position:relative;color:#fff">pill</span></div>
    <div style="background:linear-gradient(#000,#fff)"><p style="color:#777">gradient</p></div>
    <div style="position:relative;height:60px"><canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas><p style="position:relative">picture</p></div>
    <div style="height:0;opacity:0">hidden</div><button disabled>off</button>`);
  assert.deepEqual(find(t, 'alpha'), ['#808080', '#000000']);
  assert.deepEqual(find(t, 'group'), ['#FFFFFF', '#808080']);
  assert.deepEqual(find(t, 'mixed'), ['#800080', '#FFFFFF']);
  assert.deepEqual(find(t, 'pill'), ['#FFFFFF', '#123456']);
  assert.equal(t.texts.find(x => x.sample === 'gradient')!.doubt, 'gradient');
  assert.equal(find(t, 'picture'), undefined); assert.equal(t.missed.count, 1); // not measured, and not passed
  assert.equal(find(t, 'hidden'), undefined);
  assert.equal(t.texts.find(x => x.sample === 'off')!.kind, 'disabled');
});

check('fields, focus, variables, icons and frames are read', async () => {
  const t = await read(`<style>:root{--brand:#2477f2;--gap:4px}a:focus{outline:3px solid #eee}b[tabindex]{outline:0}</style><body style="background:#fff">
    <input placeholder="email" style="border:1px solid #ddd"><div style="border:1px solid #000;width:300px"><input style="border:0;outline:0;background:none" aria-label="wrapped"></div>
    <a href="#x" style="color:var(--brand)">link</a><b tabindex="0">plain</b><svg width="40" height="40"><rect width="40" height="40" fill="#0a0"/></svg><iframe width="99" height="99"></iframe>`);
  assert.deepEqual(t.fields.map(f => f.edges), [['#DDDDDD'], ['#000000']]);
  assert.ok(t.texts.some(x => x.kind === 'placeholder'));
  assert.deepEqual(t.focus.find(f => f.at.endsWith('a'))!.marks, [['#EEEEEE', '#FFFFFF']]);
  assert.equal(t.focus.find(f => f.at.endsWith('b'))!.changed, false);
  assert.deepEqual(t.tokens, [{ name: '--brand', value: '#2477f2', hex: '#2477F2' }]);
  assert.ok(t.colors.some(c => c.hex === '#00AA00'));
  assert.match(t.notes.join(), /frame/);
});

check('spacing leaves out auto and percentages, and a near miss is told from an inset', async () => {
  const row = '<div style="width:200px;height:20px">x</div>';
  const t = await read(`<body style="background:#fff"><div style="padding:13px 10%;margin:0 auto;width:600px"></div><div style="display:flex;gap:24px"><b>a</b><b>b</b></div>
    <main>${row.repeat(6)}</main><section style="position:relative;left:3px;width:300px">${row}</section><div><div style="margin-left:3px;width:200px;height:20px">inset</div></div>`);
  assert.deepEqual(t.layout!.spaces.map(s => [s.value, s.kind, s.count]).sort(), [[13, 'padding', 2], [24, 'gap', 2], [3, 'margin', 1]]);
  assert.deepEqual(t.layout!.nearly.map(n => [n.x, n.near]), [[3, 0]]);
});

check('a light-only page says no dark theme was found, and device colours that leak in are caught', async () => {
  const { themes, notes } = await both('<style>p{color:#333}@media(prefers-color-scheme:dark){p{color:#ff6b70}}</style><body style="background:#fff"><p>Live</p>');
  assert.equal(themes.length, 1); assert.equal(themes[0].mode, 'light');
  assert.match(notes.join(), /No dark theme was found/);
  assert.deepEqual(themes[0].strays!.map(s => s.text), ['#FF6B70']);
});

check('a dark-only page is dark, and one that follows the device gives both', async () => {
  assert.deepEqual((await both('<body style="background:#111;color:#eee"><p>x</p>')).themes.map(t => t.mode), ['dark']);
  const { themes } = await both('<style>body{background:#fff}@media(prefers-color-scheme:dark){body{background:#111;color:#eee}}</style><body><p>x</p>');
  assert.deepEqual(themes.map(t => t.mode), ['light', 'dark']);
  assert.match(themes[1].how, /device/);
});

check('a switch in a menu is found, and content that arrives late is read', async () => {
  const { themes } = await both(`<style>body{background:#fff}.dark{background:#111;color:#eee}</style><body>
    <button onclick="m.hidden=false">Theme</button><div id="m" hidden><button onclick="document.body.className='dark'">Dark</button></div><div style="height:2000px"></div><div id="end"></div>
    <script>addEventListener('scroll',()=>{end.innerHTML='<p>late</p>'},{once:true})</script>`);
  assert.deepEqual(themes.map(t => t.mode), ['light', 'dark']);
  assert.match(themes[1].how, /“Dark”/);
  assert.ok(find(themes[0], 'late'));
});

check('pressing a switch can neither leave the page nor open another site', async () => {
  const page = await open('<body style="background:#fff"><p>still here</p><button onclick="location.href=\'/away\'">Dark theme</button>');
  await guardRequests(page, 400, () => true);
  const themes: Theme[] = [], notes: string[] = []; left = 0;
  await bothThemes(page, themes, notes);
  assert.match(notes.join(), /after trying: Dark theme/); assert.equal(left, 0); assert.equal(page.url(), home); assert.equal(themes.length, 1);
  assert.equal(await page.getByText('still here').count(), 1);
  await page.close();
});

check('if the second theme cannot be read, the first is kept', async () => {
  const page = await open('<body style="background:#fff"><p>x</p><button onclick="history.pushState(0,0,\'/other\')">Dark</button>'), themes: Theme[] = [];
  await assert.rejects(bothThemes(page, themes, []));
  assert.equal(themes.length, 1);
  await page.close();
});
