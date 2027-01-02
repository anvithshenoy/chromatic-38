import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { oklabDistance } from '../src/colorEngine.ts';
import { isPublicAddress, parseTarget, proxyUrl, resolvePublic, startProxy } from '../server/network.ts';
import { handlePreview, planRepaint, readFixes, readPairs } from '../server/preview.ts';
import { clientOf, countVisit, handleScan, summarise } from '../server/scan.ts';

test('only public addresses are allowed', () => {
  for (const ip of ['127.0.0.1', '0.0.0.0', '10.1.2.3', '172.31.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '168.63.129.16', '224.0.0.1', '255.255.255.255',
    '::1', '::', 'fe80::1', 'fd00:ec2::254', 'ff02::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '64:ff9b::10.0.0.1', '64:ff9b::a9fe:a9fe', '64:ff9b::1', '64:ff9b:1::808:808', 'fe80::1%eth0', '2002:7f00:1::', '2001:db8::1', 'nonsense']) assert.equal(isPublicAddress(ip), false, ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '2606:4700::1111', '64:ff9b::401d:1141', '64:ff9b::8.8.8.8']) assert.equal(isPublicAddress(ip), true, ip);
});

test('unsafe URLs are rejected', () => {
  for (const url of ['file:///etc/passwd', 'ftp://example.com', 'javascript:alert(1)', 'https://user:pw@example.com', 'http://example.com:8080', 'nope', `https://example.com/${'a'.repeat(2048)}`, null]) assert.throws(() => parseTarget(url), String(url));
  assert.equal(parseTarget('https://example.com').hostname, 'example.com');
});

test('a host is refused if any of its DNS answers is private', async () => {
  const answers = (...ips: string[]) => async () => ips.map(address => ({ address, family: 4 }));
  await assert.rejects(resolvePublic('rebind.test', answers('8.8.8.8', '127.0.0.1')));
  await assert.rejects(resolvePublic('localhost'));
  await assert.rejects(resolvePublic('[::1]'));
  assert.equal(await resolvePublic('ok.test', answers('8.8.8.8')), '8.8.8.8');
  const dns64 = async () => [{ address: '64:ff9b::808:808', family: 6 }, { address: '8.8.8.8', family: 4 }];
  assert.equal(await resolvePublic('dns64.test', dns64), '8.8.8.8');
});

// The browser has no other route out, so this is also what a redirect to a private host meets.
test('the proxy never reaches a private server', async t => {
  const proxy = await startProxy(1e6, () => {});
  t.after(() => { proxy.close(); proxy.closeAllConnections(); });
  const { port } = new URL(proxyUrl(proxy));
  const status = (method: string, path: string) => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, method, path });
    req.on('response', r => { r.resume(); resolve(r.statusCode); }).on('connect', (r, socket) => { socket.destroy(); resolve(r.statusCode); }).on('error', reject).end();
  });
  for (const host of ['127.0.0.1', 'localhost', '169.254.169.254', '[::1]']) {
    assert.equal(await status('GET', `http://${host}/`), 403);
    assert.equal(await status('CONNECT', `${host}:443`), 403);
  }
  assert.equal(await status('CONNECT', '8.8.8.8:22'), 403);

});

test('the API rejects bad requests with safe messages', async t => {
  const server = createServer(handleScan);
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const post = (body: string, type = 'application/json') => fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, { method: 'POST', headers: { 'Content-Type': type }, body });
  assert.equal((await post('x'.repeat(10_000))).status, 413);
  assert.equal((await post('{}', 'text/plain')).status, 415);
  assert.equal((await post('{')).status, 400);
  assert.equal((await post('null')).status, 400);
  const internal = await post(JSON.stringify({ url: 'http://169.254.169.254/latest' }));
  assert.equal(internal.status, 400);
  assert.deepEqual(await internal.json(), { message: 'Only public websites can be scanned.' });
});

test('summarise merges near-identical colours, ranks brand over neutrals and ignores junk', () => {
  const result = summarise([
    { hex: '#ffffff', kind: 'page' }, ...Array(20).fill({ hex: '#222222', kind: 'text' }),
    ...Array(3).fill({ hex: '#2477f2', kind: 'action' }), { hex: '#2578f2', kind: 'link' },
    { hex: 'url(x)', kind: 'text' }, { hex: '#123456', kind: 'constructor' }, null,
  ]);
  assert.deepEqual(result.map(({ hex, role, count }) => ({ hex, role, count })), [
    { hex: '#2477F2', role: 'Button / action', count: 4 },
    { hex: '#FFFFFF', role: 'Page background', count: 1 },
    { hex: '#222222', role: 'Body text', count: 20 },
  ]);
  assert.equal(summarise([{ hex: '#fff', kind: 'page' }, ...Array(90).fill({ hex: '#fff', kind: 'surface' })])[0].role, 'Page background');
  assert.deepEqual(summarise('junk'), []);
  assert.ok(Math.abs(oklabDistance('#000000', '#FFFFFF') - 1) < 1e-3);
});

test('previews refuse private sites and unknown sessions', async t => {
  const server = createServer(handlePreview);
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const post = async (body: object) => (await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status;
  assert.equal(await post({ url: 'http://127.0.0.1/' }), 400);
  assert.equal(await post({ id: 'guess', action: 'scan' }), 410);
  assert.equal(await post({ id: 'guess', action: 'close' }), 200);
});

test('a repaint keeps transparency, names only safe variables in use, and drops malformed rows', () => {
  const families = [{ hex: '#963426', name: 'Red', shades: [{ hex: '#963426', role: 'Link' }] }], red = [150, 52, 38];
  const plan = planRepaint({
    colours: [['rgb(150, 52, 38)', [...red, 1]], ['rgba(150, 52, 38, 0.5)', [...red, .5]], ['bad', 'x'], null],
    variables: [['--title', [...red, 1]], ['--x;}body{', [...red, 1]], ['--unused', [160, 40, 30, 1]]],
  }, families, [{ from: '#963426', to: '#2477F2' }]);
  assert.deepEqual(plan.colours, { 'rgb(150, 52, 38)': 'rgb(36, 119, 242)', 'rgba(150, 52, 38, 0.5)': 'rgba(36, 119, 242, 0.5)' });
  assert.deepEqual(plan.variables, { '--title': 'rgb(36, 119, 242)' });
  assert.deepEqual(planRepaint(null, families, []), { colours: {}, variables: {}, css: '' });
});

test('the rate limit follows the visitor through trusted proxies only', () => {
  const req = { headers: { 'x-forwarded-for': 'forged, 1.2.3.4, 5.6.7.8' }, socket: { remoteAddress: '10.0.0.9' } } as unknown as Parameters<typeof clientOf>[0];
  assert.equal(clientOf(req, 0), '10.0.0.9');
  assert.equal(clientOf(req, 2), '1.2.3.4');
});

test('text pairs from a page are checked', () => {
  assert.deepEqual(readPairs([{ text: [0, 0, 0], background: [255, 255, 255], large: false, count: 2, sample: 'x'.repeat(99) }, null, { text: 'red' }]),
    [{ text: '#000000', background: '#FFFFFF', large: false, count: 2, sample: 'x'.repeat(40) }]);
  assert.deepEqual(readPairs('nope'), []);
});

test('one visitor and the whole day are both limited', () => {
  for (let i = 0; i < 10; i++) countVisit('203.0.113.9');
  assert.throws(() => countVisit('203.0.113.9'), /in a minute/);
  assert.throws(() => countVisit('203.0.113.10', 5), /limit for today/);
});

test('a preview takes places, kinds and colours as fixes, and never CSS', () => {
  const step = { kind: 'text-contrast', at: 'p.note', hex: '#123456' };
  assert.deepEqual(readFixes([step]), [['p.note', 'p.note', 'p.note{color: #123456;}']]);
  assert.equal(readFixes([{ ...step, at: 'p.x}*{background:url(//a)' }])[0][2], 'p.x\\}\\*\\{background\\:url\\(\\/\\/a\\){color: #123456;}');
  for (const bad of [null, [], [null], [{ ...step, at: 'p.a, body' }], [{ ...step, hex: 'red;}' }], [{ ...step, kind: 'constructor' }], Array(151).fill(step)]) assert.throws(() => readFixes(bad), /not valid/);
});

test('the scan service container gets every file the service imports', () => {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), needed = new Set<string>();
  const follow = (path: string) => { for (const [, name] of read(path).matchAll(/from '(?:\.\.\/src|\.)\/([\w-]+\.ts)'/g)) { const next = existsSync(new URL(`../src/${name}`, import.meta.url)) ? `src/${name}` : ''; if (next && !needed.has(next)) { needed.add(next); follow(next); } } };
  for (const file of readdirSync(new URL('../server', import.meta.url))) follow(`server/${file}`);
  assert.ok(needed.has('src/fix.ts'));
  for (const file of needed) assert.ok(read('Dockerfile').includes(file), `${file} is missing from the Dockerfile`);
});
