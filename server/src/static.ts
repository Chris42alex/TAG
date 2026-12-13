import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

/** Serves the built client, and nothing outside its folder. */
export function staticFiles(directory: string) {
  const root = resolve(directory);
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const notFound = () => void response.writeHead(404).end();
    if (request.method !== 'GET' && request.method !== 'HEAD') return notFound();
    try {
      const path = decodeURIComponent((request.url ?? '/').split('?')[0]!);
      const file = join(root, path === '/' ? 'index.html' : path);
      if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) return notFound();
      response.writeHead(200, {
        'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
        // Built asset names change with their contents; the page itself must always be re-checked.
        'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(request.method === 'HEAD' ? undefined : await readFile(file));
    } catch {
      notFound(); // missing file or a badly encoded address
    }
  };
}
