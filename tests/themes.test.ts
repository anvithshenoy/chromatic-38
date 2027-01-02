import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { chromium, type Browser } from 'playwright-core';
import { runAudit, STANDARD, type Theme } from '../src/audit.ts';
import { fixesFor, outcome, type Step } from '../src/fix.ts';
import { guardRequests, readView } from '../server/scan.ts';
import { tryFixes } from '../server/preview.ts';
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

check('ordinary page structure is not reported as a fault', async () => {
  const line = '<div style="width:200px;height:20px">x</div>', html = (fill: string) => `<style>button:focus{outline:2px solid #fff;outline-offset:-4px}</style><body style="background:#fff"><div style="background:#fff;min-height:100vh">
    <div style="background:#fff;width:400px;height:100px">box</div>
    ${line.repeat(6)}<div style="display:flex"><div style="width:3px;height:20px"></div><a style="width:90px;height:20px">follows</a></div>
    <div style="rotate:3deg;width:300px"><div style="margin-left:2px;width:200px;height:20px">turned</div>${line}</div>
    <div aria-hidden="true" style="position:relative;background:#000;height:60px"><svg style="position:absolute;inset:0"></svg><span style="position:absolute;color:#222">art</span></div>
    <button style="background:${fill};border:0;color:#fff">go</button></div>`;
  const t = await read(html('#000')), found = runAudit(t, [t], STANDARD).flatMap(r => r.findings);
  assert.deepEqual(t.surfaces.filter(s => s.fill === '#FFFFFF' && s.kind !== 'section').map(s => s.count), [1]); // the small box, and not the wrapper around the page
  assert.deepEqual(t.layout!.nearly, []);
  assert.equal(t.texts.find(x => x.sample === 'art')!.doubt, 'decoration');
  assert.deepEqual(found.filter(f => f.rule === 'focus-contrast'), []);
  // A ring that really is faint on its own button is still found.
  const faint = await read(html('#ddd'));
  assert.equal(runAudit(faint, [faint], STANDARD).flatMap(r => r.findings).filter(f => f.rule === 'focus-contrast').length, 1);
});

check('a focus ring is judged only where it is drawn and what it lies over is known', async () => {
  const t = await read(`<style>a:focus{outline:2px solid #eee}.clear:focus{outline-color:transparent}</style><body style="background:#fff"><div style="background:#111;height:80px"></div>
    <header style="position:fixed;top:0"><a class="bar" href="#a">Bar</a></header><header style="position:fixed;top:40px;background:#fff"><a class="solid" href="#b">Solid</a></header><p><a class="clear" href="#c">Clear</a></p>`);
  const of = (c: string) => t.focus.find(f => f.at.endsWith(c))!;
  assert.deepEqual([of('bar').changed, of('bar').marks], [true, []]);
  assert.deepEqual(of('solid').marks, [['#EEEEEE', '#FFFFFF']]);
  assert.deepEqual([of('clear').changed, of('clear').marks], [false, []]);
});

check('what nobody can see, code and centred items are not reported as faults', async () => {
  const cells = ['Mo', 'Tuesd', 'Wed'].map(d => `<div style="display:grid;justify-items:center;width:100px"><div style="width:${40 + d.length}px;height:20px">${d}</div></div>`).join('');
  const t = await read(`<style>button:focus{outline:2px solid #fff}</style><body style="background:#fff"><div aria-hidden="true" style="opacity:.001"><h3 style="color:#000">Waiting</h3></div><p style="color:#333">Seen</p>
    <div style="position:relative"><pre style="background:#111;color:#eee;height:100px;margin:0"><span style="color:#abe338">token</span></pre><button style="position:absolute;top:20px;left:20px;border:0">Copy</button></div>
    <div style="background:#fff;box-shadow:0 1px 3px #000;width:400px;height:100px;display:flex"><i style="flex:1;background:#a00"></i><i style="flex:1;background:#0a0"></i></div>
    ${'<div style="margin-left:27px;width:200px;height:20px">x</div>'.repeat(6)}${cells}<div style="margin-left:24px;width:200px;height:20px;text-align:center">mid</div>`);
  assert.deepEqual(t.texts.map(x => x.sample).filter(x => /Waiting|Seen/.test(x)), ['Seen']);
  assert.ok(!t.colors.some(c => c.hex === '#ABE338')); assert.ok(t.colors.some(c => c.hex === '#111111'));
  assert.deepEqual(t.focus.find(f => f.at.endsWith('button'))!.marks[0], ['#FFFFFF', '#111111']);
  assert.ok(!t.surfaces.some(x => x.shadow));
  assert.deepEqual(t.layout!.nearly, []);
});

check('what waits for a scroll effect is read as it will look, and then put back', async () => {
  const page = await open(`<body style="background:#fff"><div id="w" style="opacity:.001"><p style="color:#999">Waiting</p></div><div style="opacity:0"><p style="color:#888">Inline</p></div>
    <style>.tip{opacity:0}</style><p class="tip" style="color:#777">Hover</p><p style="position:absolute;opacity:0;color:#666">Slide</p>`), t = await lookAt(page, '', true);
  assert.deepEqual(t.texts.map(x => [x.sample, x.text]).sort(), [['Inline', '#888888'], ['Waiting', '#999999']]);
  assert.ok(t.notes.includes('2 parts were still waiting to fade in, so they were read as they look once shown.'));
  assert.deepEqual(await page.evaluate(() => [getComputedStyle(document.querySelector('#w')!).opacity, document.querySelectorAll('[data-chromatic-waiting]').length, document.adoptedStyleSheets.length]), ['0.001', 0, 0]);
  await page.close();
});

check('icons that are never drawn are found, and ones that only look unusual are not', async () => {
  const svg = (id: string, inside: string, style = 'fill:none;stroke:#000') => `<svg class="${id}" width="24" height="24" viewBox="0 0 24 24" style="${style}">${inside}</svg>`, line = (attrs = '') => `<path d="M2 12h20" ${attrs}/>`;
  const { themes } = await both(`<body style="background:#fff"><p>Text</p>${[
    svg('no-length', line('pathLength="1" stroke-dasharray="0 1"')), svg('pushed', line('stroke-dasharray="20" stroke-dashoffset="20"')), svg('clear', line(), 'fill:none;stroke:none'),
    svg('plain', line()), svg('dots', line('stroke-dasharray="2 2"')), svg('finished', line('pathLength="1" stroke-dasharray="1 0"')), svg('filled', '<circle cx="12" cy="12" r="9"/>', ''), svg('pale', line(), 'fill:none;stroke:rgb(0 0 0 / .5)'),
    svg('late', line('id="late" pathLength="1" stroke-dasharray="0 1"')), `<label>${svg('tick', line('pathLength="1" stroke-dasharray="0 1"'))}</label>`].join('')}
    <script>new IntersectionObserver(([e])=>{if(e.isIntersecting)setTimeout(()=>late.setAttribute('stroke-dasharray','1 0'),400)}).observe(document.querySelector('.late'))</script>`);
  assert.deepEqual(themes[0].icons!.map(i => i.at.split('.').at(-1)).sort(), ['clear', 'no-length', 'pushed']);
  assert.equal(runAudit(themes[0], themes, STANDARD).find(r => r.rule.id === 'icons-drawn')!.findings.length, 3);
  assert.equal((await both('<body><p>No icons</p>')).themes[0].icons, undefined);
});

check('a menu that opens on keyboard focus is not read as part of the next theme', async () => {
  const { themes } = await both(`<style>@media(prefers-color-scheme:dark){body{background:#111!important;color:#eee}}</style><body style="background:#fff"><a href="#x">Menu</a><div id="m" hidden style="background:#2b6cb0;width:200px;height:200px">panel</div>
    <script>document.querySelector('a').onfocus=()=>{m.hidden=false};addEventListener('keydown',e=>{if(e.key==='Escape')m.hidden=true})</script>`);
  assert.equal(themes.length, 2);
  assert.ok(!themes[1].colors.some(c => c.hex === '#2B6CB0'));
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

check('pasting the fixes into the page clears what they cover, and leaves the rest alone', async () => {
  const html = `<style>.note,.p-1\\.5{color:#999}.md\\:dim{color:#aaa}.field{border:1px solid #ddd;width:200px}.field input{border:0;outline:0;background:none}.field input::placeholder{color:#bbb}.nav{color:#14a}.nav:focus{outline:2px solid #eee}.badge{background:#14a;color:#fff}</style><body style="background:#fff">
    <p class="note" id="item_48213">one</p><div class="p-1.5">two</div><p class="md:dim">three</p><div class="field"><input class="q" placeholder="email"></div><a class="nav" href="#x">link</a><b class="badge">badge</b><span style="color:#999">loose</span><span class="badge">fine</span>`;
  const look = async (css: string) => { const t = { ...await read(`${html}<style>${css}</style>`), colors: [] } as unknown as Theme; const found = runAudit(t, [t], STANDARD).flatMap(r => r.findings).filter(f => f.automatic); return { t, found, fix: fixesFor(t, found) }; };
  const was = await look(''), now = await look(was.fix.css);
  assert.deepEqual([...new Set(was.found.map(f => f.rule))].sort(), ['field-edges', 'focus-contrast', 'placeholder-contrast', 'text-contrast']);
  assert.deepEqual([...was.fix.by.values()].flatMap(f => f.left), ['span']); assert.doesNotMatch(was.fix.css, /item_/);
  assert.deepEqual(now.found.map(f => f.places), [['span']], was.fix.css); // the one left to a person
  assert.deepEqual([find(now.t, 'badge'), find(now.t, 'fine')], [find(was.t, 'badge'), find(was.t, 'fine')]);
});

check('fixes are tried in the theme they are for, with a picture either way, and measured again', async () => {
  const html = `<style>p{color:#111}body{background:#fff}html.dark body{background:#111}html.dark p{color:#555}html.dark .hard p.stuck{color:#555}</style><button aria-label="Dark theme" onclick="document.documentElement.classList.add('dark')">x</button><div style="height:1500px"></div><div class="a"><p class="note">one</p></div><div class="hard"><p class="stuck">two</p></div>`;
  const { themes } = await both(html), dark = themes[1];
  assert.deepEqual(dark.reach, { press: ['Dark theme'] });
  const { steps } = fixesFor(dark, runAudit(dark, themes, STANDARD).flatMap(r => r.findings));
  const page = await open(html);
  try {
    const sent = [...steps, { kind: 'text-contrast', at: 'p.gone', hex: '#FFFFFF' }], made = await tryFixes(page, { fixes: sent, ...dark.reach });
    assert.equal(made.theme.canvas, '#111111'); assert.deepEqual(made.missing, ['p.gone']); assert.notEqual(made.before, made.image);
    assert.ok(made.top > 1400); // where the first change is, and the picture goes that far
    const size = (jpeg: string) => page.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, jpeg), [wide, tall] = await size(made.image);
    assert.equal(wide, 1280); assert.ok(tall > 1500, `${tall}`);
    const again = await tryFixes(page, { fixes: sent.map(s => ({ ...s, hex: '#EEEEEE' })), ...dark.reach }, true);
    assert.equal(again.theme.canvas, '#111111'); assert.notEqual(again.image, made.image); // other colours, same theme: the switch is not pressed twice
    assert.deepEqual(outcome(sent as Step[], made.theme, made.missing), { tried: 2, worked: 1, still: ['div.hard > p.stuck'], missing: 1 });
  } finally { await page.close(); }
});

check('fonts are loaded for a preview, where people look, and not for a scan', async () => {
  for (const fonts of [false, true]) {
    const page = await browser!.newPage(), asked: string[] = [];
    try {
      await guardRequests(page, 400, () => false, fonts); page.on('requestfinished', r => asked.push(r.resourceType()));
      await page.goto(home); await page.setContent(`<style>@font-face{font-family:own;src:url(${home}own.woff2)}p{font-family:own}</style><p>words</p>`);
      await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(100);
      assert.equal(asked.includes('font'), fonts);
    } finally { await page.close(); }
  }
});

check('an underline drawn as a background is not taken for what the text sits on', async () => {
  const t = await read(`<style>a,b,i{display:block;color:#111}a{background:linear-gradient(#111,#111) no-repeat 0 100%/100% 2px}b{background:linear-gradient(#222,#222) no-repeat}i{background:linear-gradient(#333,#333) 0 0/100% 2px}</style><body style="background:#fff"><a>lined</a><b>filled</b><i>striped</i>`);
  assert.deepEqual(find(t, 'lined'), ['#111111', '#FFFFFF']);
  assert.deepEqual([find(t, 'filled'), find(t, 'striped')], [['#111111', '#222222'], ['#111111', '#333333']]);
});

test('only a phone is a phone; everything else is the desktop it always was', () => {
  assert.deepEqual(['phone', 'desktop', undefined, 'tv', { width: 1 }].map(readView), ['phone', 'desktop', 'desktop', 'desktop', 'desktop']);
});
