import test from 'node:test';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

test('a scanner that is down is not reported as never connected', { timeout: 60_000 }, async t => {
  const browser = await chromium.launch({ args: ['--disable-3d-apis'] }).catch(() => null); // the 3D can is slow to draw without a graphics card
  if (!browser) return t.skip('Chromium is not installed');
  t.after(() => browser.close());
  const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  t.after(() => server.close());
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  let status = 503;
  await page.route('**/api/scan', r => r.fulfill({ status, contentType: 'text/html', body: '<h1>Error</h1>' }));
  await page.goto(`${server.resolvedUrls!.local[0]}scanner`);
  await page.locator('#scan-url').fill('example.com');
  await page.getByRole('button', { name: 'Scan website' }).click();
  await page.getByText('The scanner is unavailable right now').waitFor();
  status = 404;
  await page.getByRole('button', { name: 'Scan website' }).click();
  await page.getByText('Scanning is not switched on').waitFor();
});
