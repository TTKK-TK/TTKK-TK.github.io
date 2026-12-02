import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webm':'video/webm','.vtt':'text/vtt; charset=utf-8',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};
const publicPaths = [
  /^\/pocket\/(?:(?:en\/)?(?:(?:saddle|whistle|room)\/)?index\.html|(?:app|note)\.mjs|sw\.js|(?:note|style)\.css|edition\.json)$/,
  /^\/pocket\/assets\/(?:mark\.svg|bricolage-latin\.woff2|bricolage-LICENSE\.txt|saddle\.json|whistle-(?:original|filtered)\.(?:wav|webp))$/,
  /^\/prints\/(?:(?:en\/)?index\.html|style\.css|(?:app|plate|png|lettering)\.mjs|proof\.svg)$/,
  /^\/brief\/(?:(?:en\/)?(?:index\.html|TTKK-TK-Portfolio\.pdf)|brief\.css|print\.mjs|home-(?:zh|en)\.png)$/,
  /^\/(?:404\.html|sitemap\.xml|robots\.txt|assets\/not-found\.mjs)$/,
  /^\/find\/(?:(?:en\/)?index\.html|search\.(?:css|mjs))$/,
  /^\/routes\/(?:(?:en\/)?index\.html|style\.css|(?:app|model)\.mjs)$/,
  /^\/(?:en\/)?(?:work\/)?index\.html$/,
  /^\/tour\/(?:(?:en\/)?(?:site\/)?index\.html|style\.css|player\.mjs|three-tools\.webm|site\/walk\.webm|(?:site\/)?(?:poster\.jpg|captions(?:\.en)?\.vtt))$/,
  /^\/field\/(?:(?:en\/)?index\.html|style\.css|(?:app|hydrology|map)\.mjs)$/,
  /^\/notes\/(?:(?:en\/)?(?:(?:saddle|whistle|room)\/)?index\.html|note\.(?:css|mjs))$/,
  /^\/notes\/(?:en\/)?feed\.xml$/,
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
      'Content-Type': path.endsWith('/feed.xml') ? 'application/atom+xml; charset=utf-8' : types[extname(path)],
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    const page = await readFile(resolve(root, '404.html'));
    res.writeHead(404, {'Content-Type':'text/html; charset=utf-8','Content-Length':page.length});
    res.end(req.method === 'HEAD' ? undefined : page);
  }
});
server.listen(Number(process.env.PORT || 4179), '127.0.0.1', () =>
  console.log('Portfolio: http://127.0.0.1:' + server.address().port)
);
