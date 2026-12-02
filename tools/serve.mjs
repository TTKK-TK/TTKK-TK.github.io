import { createServer } from 'node:http';
import { access, readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, extname } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webm':'video/webm','.vtt':'text/vtt; charset=utf-8',
  '.mp4':'video/mp4',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.pdf': 'application/pdf',
  '.epub':'application/epub+zip',
  '.mid': 'audio/midi',
  '.csv': 'text/csv; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};
const publicPaths = [
  /^\/pocket\/books\/TTKK-TK-notes-(?:zh|en)\.epub$/,
  /^\/assets\/owner-projects\/(?:project-cover|[a-f0-9]{64})\.png$/,
  /^\/code\/(?:(?:en\/)?index\.html|code\.css|navigation\.mjs)$/,
  /^\/social\/cards\/(?:saddle|whistle|room|beats|reflog|self-time|figures|shift|lab|atlas|show|code|brief|bench|studio|terrain-story)-(?:zh|en)\.jpg$/,
  /^\/download\/studio\/(?:(?:en\/)?index\.html|studio\.css|check-file\.mjs)$/,
  /^\/atlas\/(?:(?:en\/)?index\.html|atlas\.css|(?:atlas|model|copy|card)\.mjs|default-(?:map|zh|en)\.svg|default\.json|audio\/\d{2}\.wav)$/,
  /^\/clocks\/(?:(?:en\/)?index\.html|style\.css|(?:app|model)\.mjs)$/,
  /^\/lab\/(?:(?:en\/)?index\.html|(?:lab|next)\.css|bench-link\.mjs)$/,
  /^\/score\/(?:(?:en\/)?index\.html|score\.css|(?:score|model|sound|view)\.mjs|assets\/(?:default\.(?:wav|mid)|cover\.webp|terrain\.png))$/,
  /^\/bench\/(?:(?:en\/)?index\.html|style\.css|(?:app|worker|checks|reference|music-clock-reference|cases|share|labels|report)\.mjs)$/,
  /^\/show\/(?:(?:en\/)?index\.html|show\.(?:css|mjs)|(?:takeaway|poster)\.mjs|vendor\/qrcode(?:\.mjs|-LICENSE\.txt))$/,
  /^\/jitter\/(?:(?:en\/)?index\.html|style\.css|(?:app|model|transport)\.mjs|samples\/(?:default(?:-[ab]\.wav|\.csv)|(?:pulse|steady)-(?:15|20|25|30|35|40|45|50|55|60|65|70|75|80|85|90|95|100|105|110|115|120|125|130|135|140|145|150)\.wav))$/,
  /^\/log\/(?:(?:en\/)?(?:index\.html|feed\.xml)|log\.css)$/,
  /^\/log\/terrain\/(?:(?:en\/)?index\.html|story\.css|(?:story|worker|runner|reference)\.mjs)$/,
  /^\/tools\/terrain-perf\/sample-windows\.json$/,
  /^\/pocket\/(?:(?:en\/)?(?:(?:saddle|whistle|room|beats|reflog|self-time|figures|shift)\/)?index\.html|(?:app|note|reading|select)\.mjs|(?:sw|plan)\.js|(?:note|style)\.css|edition\.json)$/,
  /^\/pocket\/assets\/(?:mark\.svg|bricolage-latin\.woff2|bricolage-LICENSE\.txt|saddle\.json|whistle-(?:original|filtered)\.(?:wav|webp)|horizons\.webp|figure-(?:before|after)\.png)$/,
  /^\/prints\/(?:(?:en\/)?index\.html|style\.css|(?:app|plate|png|lettering)\.mjs|proof\.svg)$/,
  /^\/brief\/(?:(?:en\/)?(?:index\.html|TTKK-TK-Portfolio\.pdf)|brief\.css|print\.mjs|home-(?:zh|en)\.png)$/,
  /^\/(?:404\.html|sitemap\.xml|robots\.txt|assets\/(?:not-found|recovery)\.mjs)$/,
  /^\/find\/(?:(?:en\/)?index\.html|search\.(?:css|mjs))$/,
  /^\/routes\/(?:(?:en\/)?index\.html|style\.css|(?:app|model|compare|recovery)\.mjs)$/,
  /^\/(?:en\/)?(?:work\/)?index\.html$/,
  /^\/tour\/(?:(?:en\/)?(?:site\/)?index\.html|style\.css|player\.mjs|three-tools\.(?:webm|mp4)|site\/walk\.(?:webm|mp4)|(?:site\/)?(?:poster\.jpg|captions(?:\.en)?\.vtt))$/,
  /^\/field\/(?:(?:en\/)?index\.html|style\.css|(?:app|hydrology|map)\.mjs)$/,
  /^\/notes\/(?:(?:en\/)?(?:(?:saddle|whistle|room|beats|reflog|self-time|figures|shift)\/)?index\.html|note\.(?:css|mjs)|reading\.mjs)$/,
  /^\/notes\/(?:en\/)?feed\.xml$/,
  /^\/notes\/assets\/[\w-]+\.(?:webp|wav|json)$/,
  /^\/notes\/assets\/figure-(?:before|after)\.png$/,
  /^\/(?:checks|download)\/(?:(?:en\/)?index\.html|[\w-]+\.(?:css|mjs|json))$/,
  /^\/(?:data\/projects\.mjs|style\.css|personal\.css|site\.mjs|mark\.svg)$/,
  /^\/assets\/(?:[a-z]+\.jpg|personal(?:-terrain)?\.mjs|terrain-worker\.mjs)$/,
  /^\/assets\/personal\/bricolage-LICENSE\.txt$/,
  /^\/assets\/personal\/(?:[\w-]+\/)*[\w.-]+\.(?:jpe?g|png|webp|svg|avif|woff2)$/,
];
const published = path => publicPaths.some(pattern => pattern.test(path));

function byteRange(header, length) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header || '');
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, length - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(length - 1, Number(match[2])) : length - 1;
  return {start, end};
}
export async function serveSite(req, res) {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end();
      return;
    }
    const url = new URL(req.url, 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    if (!path.endsWith('/') && published(path + '/index.html')) {
      await access(resolve(root, '.' + path, 'index.html'));
      res.writeHead(301, {Location: url.pathname + '/' + url.search});
      res.end();
      return;
    }
    if (path.endsWith('/')) path += 'index.html';
    if (!published(path)) throw Error();
    const content = await readFile(resolve(root, '.' + path));
    const headers = {
      'Content-Type': path.endsWith('/feed.xml') ? 'application/atom+xml; charset=utf-8' : types[extname(path)],
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff',
      'Accept-Ranges': 'bytes',
    };
    const range = req.method === 'GET' && !req.headers['if-range'] && byteRange(req.headers.range, content.length);
    if (range) {
      if (range.start > range.end) {
        res.writeHead(416, {'Content-Range':'bytes */' + content.length});
        res.end();
        return;
      }
      const bytes = content.subarray(range.start, range.end + 1);
      res.writeHead(206, {...headers, 'Content-Length':bytes.length, 'Content-Range':`bytes ${range.start}-${range.end}/${content.length}`});
      res.end(bytes);
      return;
    }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch {
    const page = await readFile(resolve(root, '404.html'));
    res.writeHead(404, {'Content-Type':'text/html; charset=utf-8','Content-Length':page.length});
    res.end(req.method === 'HEAD' ? undefined : page);
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = createServer(serveSite);
  server.listen(Number(process.env.PORT || 4179), '127.0.0.1', () =>
    console.log('Portfolio: http://127.0.0.1:' + server.address().port)
  );
}
