import { createServer } from 'node:http';
import { routes } from './routes.ts';

const port = Number(process.env.PORT) || 8787;
const server = createServer((req, res) => {
  const handle = Object.entries(routes).find(([path]) => path === req.url)?.[1];
  if (handle) void handle(req, res);
  else res.writeHead(404).end();
}).listen(port, () => console.log(`Scanner listening on :${port}`));
// A host that replaces this instance sends SIGTERM first: finish the scans under way, then go.
process.once('SIGTERM', () => { server.close(() => process.exit(0)); server.closeIdleConnections(); });
