// A tiny static server for development. Open http://localhost:5173/app/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const port = Number(process.env.PORT) || 5173;

createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, 'http://localhost');
    if (pathname === '/' || pathname === '/app') {
      response.writeHead(302, { location: '/app/' }).end();
      return;
    }
    const path = normalize(join(root, decodeURIComponent(pathname), pathname.endsWith('/') ? 'index.html' : ''));
    const allowed = ['app', 'src'].some((folder) => path.startsWith(join(root, folder) + sep));
    const type = types[extname(path)];
    if (!allowed || !type) throw new Error('not served');
    const body = await readFile(path);
    response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Forgeline Invoice is at http://localhost:${port}/app/`));
