import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

test('photo, wheel, locks, going back, and art work in a browser', { timeout: 60_000 }, async t => {
  const browser = await chromium.launch({ args: ['--disable-3d-apis'] }).catch(() => null);
  if (!browser) return t.skip('Chromium is not installed');
  t.after(() => browser.close());
  const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  t.after(() => server.close());
  const root = server.resolvedUrls!.local[0], page = await browser.newPage({ viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' }), errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const settled = (text: string) => page.waitForFunction(s => location.search.includes(s), text);
  await page.goto(`${root}?v=2&base=C2410C&rule=analogous&size=5&lock=2-123456&site=b2.zz`);
  // iOS Safari paints a flat strip behind its toolbar if the pinned hero is within 5% of the screen's height.
  assert.ok(await page.evaluate(() => document.querySelector<HTMLElement>('.hero')!.offsetHeight > innerHeight * 1.1));
  const hexes = () => page.locator('.swatch-details .mono').allInnerTexts();
  assert.deepEqual([(await hexes())[0], (await hexes())[2]], ['#C2410C', '#123456']);

  // A lock survives a new base and a new rule, and Previous undoes both.
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Random' }).first().click();
  assert.equal((await hexes())[2], '#123456');
  await page.waitForFunction(() => !location.search.includes('base=C2410C'));
  await page.getByRole('button', { name: 'Previous' }).click();
  await settled('base=C2410C');

  // Moving the base on the wheel keeps the rule; moving another colour locks it.
  await page.getByRole('slider', { name: 'Base on the hue wheel' }).press('ArrowRight');
  assert.notEqual((await hexes())[0], '#C2410C');
  await page.getByRole('slider', { name: 'Analogous +1 on the hue wheel' }).press('ArrowRight');
  await page.getByRole('button', { name: 'Unlock Analogous +1' }).waitFor();

  // A picture that is half red and half blue, and then a file that is not a picture.
  const png = Buffer.from((await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 60; c.height = 40; const x = c.getContext('2d')!; x.fillStyle = '#c81e1e'; x.fillRect(0, 0, 40, 40); x.fillStyle = '#1428a0'; x.fillRect(40, 0, 20, 40); return c.toDataURL().split(',')[1]; })), 'base64');
  await page.locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
  await page.locator('.pin').first().waitFor();
  assert.deepEqual((await hexes()).slice(0, 2), ['#C81E1E', '#1428A0']);
  await page.locator('input[type=file]').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') });
  await page.getByText('That picture could not be opened').waitFor();

  // The theme changes everywhere at once: nothing is left fading at its own speed.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const press = () => document.querySelector<HTMLElement>('.topbar button[aria-label^=Switch]')!.click(), theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  const before = await theme();
  const fading = page.evaluate(() => new Promise<number>(done => new MutationObserver((_, seen) => { seen.disconnect(); done(document.getAnimations().filter(a => a instanceof CSSTransition && /color|^--|background/.test(a.transitionProperty)).length); }).observe(document.documentElement, { attributeFilter: ['data-theme'] })));
  await page.evaluate(press);
  // In graffiti mode the window is sprayed over first, and the page changes behind the paint.
  assert.equal(await page.locator('.screen-paint').count(), 1);
  assert.equal(await fading, 0);
  const after = await theme();
  assert.notEqual(after, before);
  await page.locator('.screen-paint').waitFor({ state: 'detached' });
  // A second press before the window is covered calls the change off.
  await page.evaluate(press); await page.evaluate(press);
  await page.locator('.screen-paint').waitFor({ state: 'detached' });
  assert.equal(await theme(), after);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${root}art`);
  await page.locator('.artwork canvas').waitFor();
  const shades = () => page.locator('.artwork canvas').evaluate((c: HTMLCanvasElement) => new Set(new Uint32Array(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.buffer)).size);
  for (const style of ['Tiles', 'Ridges', 'Spray']) { await page.getByRole('button', { name: style, exact: true }).click(); assert.ok(await shades() > 2, style); }
  await page.getByRole('button', { name: 'Add a stop' }).click();
  await page.locator('.gradient-bar button').last().press('Delete');
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('.artwork').getByRole('button', { name: 'Download' }).click()]);
  assert.match(file.suggestedFilename(), /^chromatic-38-spray-\d+\.png$/);
  assert.deepEqual(errors, []);
});
