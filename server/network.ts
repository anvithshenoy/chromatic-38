import { lookup } from 'node:dns/promises';
import { createServer, request, type Server } from 'node:http';
import { BlockList, connect, isIP } from 'node:net';
import type { AddressInfo } from 'node:net';
import type { Readable } from 'node:stream';

/** An error whose message is safe to show to the person scanning. */
export class ScanError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
  ['168.63.129.16', 32], // Azure's metadata/wire server sits on a public address
] as const) blocked.addSubnet(net, prefix, 'ipv4');
for (const [net, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) blocked.addSubnet(net, prefix, 'ipv6');
// Only 2000::/3 is global unicast; this also excludes loopback, ULA, link-local and IPv4-mapped forms.
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

/** IPv6-only and DNS64 networks wrap IPv4 addresses as 64:ff9b::a.b.c.d. Returns the IPv4 address inside, which is what must be checked. */
function unwrapNat64(address: string) {
  if (isIP(address) !== 6 || address.includes('%')) return address;
  const match = new URL(`http://[${address}]`).hostname.match(/^\[64:ff9b::(?:([\da-f]{1,4}):)?([\da-f]{1,4})\]$/);
  if (!match) return address;
  const high = parseInt(match[1] ?? '0', 16), low = parseInt(match[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

export function isPublicAddress(input: string) {
  const address = unwrapNat64(input), family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  return family === 6 && globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
}

type Resolve = (host: string) => Promise<{ address: string; family: number }[]>;

/** Resolves once and returns the address to connect to, so a second DNS answer can never be used. */
export async function resolvePublic(host: string, resolve: Resolve = h => lookup(h, { all: true })) {
  const found = await resolve(host.replace(/^\[|\]$/g, '')).catch(() => []);
  if (!found.length) throw new ScanError('That website could not be found.');
  if (!found.every(a => isPublicAddress(a.address))) throw new ScanError('Only public websites can be scanned.');
  return (found.find(a => a.family === 4) ?? found[0]).address;
}

export function parseTarget(input: unknown) {
  if (typeof input !== 'string' || input.length > 2048 || !URL.canParse(input)) throw new ScanError('Enter a valid website URL.');
  const url = new URL(input);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new ScanError('Only http and https URLs can be scanned.');
  if (url.username || url.password) throw new ScanError('URLs containing credentials cannot be scanned.');
  if (url.port && url.port !== '80' && url.port !== '443') throw new ScanError('Only standard web ports can be scanned.');
  return url;
}

/** Loopback proxy that is the browser's only route out: every request, redirect and socket is checked here. */
export async function startProxy(maxBytes: number, onOverflow: () => void): Promise<Server> {
  let bytes = 0;
  const meter = (stream: Readable) => stream.on('data', (chunk: Buffer) => { bytes += chunk.length; if (bytes > maxBytes) { stream.destroy(); onOverflow(); } });
  const server = createServer(async (req, res) => {
    try {
      const url = parseTarget(req.url);
      if (url.protocol !== 'http:') throw new ScanError('Unexpected scheme.');
      const host = await resolvePublic(url.hostname);
      const upstream = request({ host, port: url.port || 80, path: url.pathname + url.search, method: req.method, headers: { ...req.headers, host: url.host } }, reply => {
        res.writeHead(reply.statusCode ?? 502, reply.headers);
        meter(reply).on('error', () => res.destroy()).pipe(res);
      });
      upstream.on('error', () => res.destroy());
      res.on('close', () => upstream.destroy());
      req.pipe(upstream);
    } catch { res.writeHead(403).end(); }
  });
  server.on('connect', async (req, client, head) => {
    client.on('error', () => client.destroy());
    try {
      const url = parseTarget(`https://${req.url}`);
      const port = Number(req.url?.match(/:(\d+)$/)?.[1]);
      if (port !== 80 && port !== 443) throw new ScanError('Unexpected port.');
      const upstream = connect({ host: await resolvePublic(url.hostname), port }, () => {
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        upstream.write(head);
        meter(upstream).pipe(client);
        client.pipe(upstream);
      });
      upstream.on('error', () => client.destroy());
      upstream.on('close', () => client.destroy());
      client.on('close', () => upstream.destroy());
    } catch { client.end('HTTP/1.1 403 Forbidden\r\n\r\n'); }
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return server;
}
export const proxyUrl = (server: Server) => `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
