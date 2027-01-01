import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, type Page } from 'playwright-core';
import { createServer } from 'vite';

// Needs `npx playwright-core install chromium-headless-shell`, like the scanner.
test('links, spraying, undo and respraying work in a browser', { timeout: 60_000 }, async t => {
  const browser = await chromium.launch().catch(() => null);
  if (!browser) return t.skip('Chromium is not installed');
  t.after(() => browser.close());
  const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  t.after(() => server.close());
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' }), errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const painted = (p: Page) => p.evaluate(() => [...document.querySelectorAll<HTMLCanvasElement>('.paint-layer')].reduce((sum, c) => sum + c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.filter((v, i) => i % 4 === 3 && v > 0).length, 0));
  const tile = (p: Page) => p.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('.swatch .sprayed canvas:last-child')!; return [...c.getContext('2d')!.getImageData(c.width >> 1, (c.height - 70) >> 1, 1, 1).data].join(); });

  await page.goto(`${server.resolvedUrls!.local[0]}?base=C2410C&rule=triadic&size=3`);
  await page.waitForSelector('.swatch .sprayed[data-painted]');
  assert.equal(await page.locator('.swatch').count(), 3);
  assert.equal(await tile(page), '194,65,12,255');

  await page.locator('#base-hex').fill('#0F9D58');
  await page.waitForFunction(() => location.search.includes('base=0F9D58'));
  assert.equal(await tile(page), '15,157,88,255');

  await page.evaluate(() => scrollTo(0, 1000));
  await page.locator('.spray-dock').click();
  await page.mouse.move(200, 300); await page.mouse.down(); await page.mouse.move(600, 420, { steps: 8 }); await page.waitForTimeout(200); await page.mouse.up();
  assert.ok(await painted(page) > 1000);
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await painted(page), 0);
  await page.getByRole('button', { name: 'Redo' }).click();
  assert.ok(await painted(page) > 1000);
  await page.getByRole('button', { name: 'Undo' }).click();
  // Behind the words, in drops: on the other layer, and still one step to undo.
  await page.getByRole('button', { name: 'Behind the words' }).click();
  await page.getByRole('button', { name: 'Splatter nozzle' }).click();
  await page.mouse.move(200, 300); await page.mouse.down(); await page.mouse.move(600, 420, { steps: 8 }); await page.waitForTimeout(200); await page.mouse.up();
  assert.equal(await page.locator('.paint-layer[data-under][data-painted]').count(), 1);
  assert.ok(await painted(page) > 1000);
  await page.getByRole('button', { name: 'Undo' }).click();
  assert.equal(await painted(page), 0);

  // Put the can back, then paint the sample site: one can dragged on, one tapped.
  await page.keyboard.press('Escape');
  const can = page.locator('.shelf-can').first();
  await can.scrollIntoViewIfNeeded();
  const from = (await can.boundingBox())!, to = (await page.locator('.slots [data-slot=accent]').boundingBox())!;
  await page.mouse.move(from.x + 30, from.y + 60); await page.mouse.down(); await page.mouse.move(to.x + 30, to.y + 20, { steps: 8 }); await page.mouse.up();
  await page.getByText('1 of 4 painted').waitFor();
  assert.equal(await page.locator('.slots [data-slot=accent] small').innerText(), '#0F9D58');
  await page.locator('.shelf-can').nth(1).click();
  await page.getByText('2 of 4 painted').waitFor();
  assert.notEqual(await page.locator('.slots [data-slot=background] small').innerText(), 'Auto');

  await page.goto(server.resolvedUrls!.local[0]);
  assert.equal(await page.locator('#base-hex').inputValue(), '#0F9D58'); // remembered without the link
  await page.getByText('2 of 4 painted').waitFor(); // and so is the painted site
  assert.deepEqual(errors, []);
});
