/** Serves out/ under BASE_PATH the way GitHub Pages does. For tests: node scripts/serve-static.mjs [port] */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const base = process.env.BASE_PATH ?? '';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const isFile = (p) => stat(p).then((s) => s.isFile(), () => false);

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = normalize(decodeURIComponent(url.pathname));
  if (path.startsWith(`${base}/`)) {
    const file = join('out', path.slice(base.length));
    for (const f of [file, `${file}.html`, join(file, 'index.html')]) {
      if (!(await isFile(f))) continue;
      if (f.endsWith('/index.html') && !path.endsWith('/')) { res.writeHead(301, { location: `${path}/${url.search}` }).end(); return; }
      res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }).end(await readFile(f));
      return;
    }
  }
  res.writeHead(404, { 'content-type': 'text/html' }).end(await readFile('out/404.html'));
}).listen(Number(process.argv[2] ?? 3300), () => console.log(`http://localhost:${process.argv[2] ?? 3300}${base}/`));
