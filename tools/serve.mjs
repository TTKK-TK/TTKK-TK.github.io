import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webm':'video/webm','.vtt':'text/vtt; charset=utf-8',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};
const publicPaths = [
  /^\/find\/(?:(?:en\/)?index\.html|search\.(?:css|mjs))$/,
  /^\/(?:en\/)?(?:work\/)?index\.html$/,
  /^\/tour\/(?:index\.html|style\.css|poster\.jpg|three-tools\.webm|captions\.vtt)$/,
  /^\/field\/(?:(?:en\/)?index\.html|style\.css|(?:app|hydrology|map)\.mjs)$/,
  /^\/notes\/(?:(?:en\/)?(?:(?:saddle|whistle|room)\/)?index\.html|note\.(?:css|mjs))$/,
  /^\/notes\/assets\/[\w-]+\.(?:webp|wav|json)$/,
  /^\/(?:checks|download)\/(?:(?:en\/)?index\.html|[\w-]+\.(?:css|mjs|json))$/,
  /^\/(?:data\/projects\.mjs|style\.css|personal\.css|site\.mjs|mark\.svg)$/,
  /^\/assets\/(?:[a-z]+\.jpg|personal(?:-terrain)?\.mjs)$/,
  /^\/assets\/personal\/bricolage-LICENSE\.txt$/,
  /^\/assets\/personal\/(?:[\w-]+\/)*[\w.-]+\.(?:jpe?g|png|webp|svg|avif|woff2)$/,
];
const server = createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end();
      return;
    }
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path.endsWith('/')) path += 'index.html';
    if (!publicPaths.some((pattern) => pattern.test(path))) throw Error();
    const content = await readFile(resolve(root, '.' + path));
    res.writeHead(200, {
      'Content-Type': types[extname(path)],
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});
server.listen(Number(process.env.PORT || 4179), '127.0.0.1', () =>
  console.log('Portfolio: http://127.0.0.1:' + server.address().port)
);
