import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const port = Number(process.argv[2] || process.env.PORT || 4173);

const mimeByExt = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.wav', 'audio/wav'],
  ['.svg', 'image/svg+xml'],
]);

const server = createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    const pathname = requestUrl.pathname === '/' ? '/index.html' : requestUrl.pathname;
    const filePath = resolvePath(rootDir, pathname);
    const body = await fs.readFile(filePath);

    res.writeHead(200, {
      'Content-Type': mimeByExt.get(path.extname(filePath).toLowerCase()) || 'application/octet-stream',
      'Cache-Control': 'no-store, max-age=0',
      Pragma: 'no-cache',
      Expires: '0',
    });
    res.end(body);
  } catch (error) {
    res.writeHead(404, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
    });
    res.end(`Not found: ${error.message}`);
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`AKB Producer preview: http://127.0.0.1:${port}/`);
});

function resolvePath(root, requestPath) {
  const next = path.normalize(path.join(root, requestPath.replace(/^\//, '')));
  if (!next.startsWith(root)) {
    throw new Error('Path escaped workspace root.');
  }
  return next;
}
