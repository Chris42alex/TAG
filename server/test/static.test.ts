import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createGameServer } from '../src/app.ts';

const base = mkdtempSync(join(tmpdir(), 'tag-static-'));
mkdirSync(join(base, 'dist', 'assets'), { recursive: true });
writeFileSync(join(base, 'dist', 'index.html'), '<title>TAG</title>');
writeFileSync(join(base, 'dist', 'assets', 'app.js'), 'ok');
writeFileSync(join(base, 'secret.txt'), 'private');

const server = createGameServer({ staticDir: join(base, 'dist'), graceMs: 0 });
let port = 0;
before(async () => {
  await new Promise<void>((done) => server.httpServer.listen(0, done));
  port = (server.httpServer.address() as AddressInfo).port;
});
after(() => {
  server.io.close();
  rmSync(base, { recursive: true, force: true });
});

/** Sends the path exactly as written; fetch() would tidy up the ".." first. */
const get = (path: string) =>
  new Promise<{ status: number; body: string; cache?: string }>((done, fail) => {
    request({ port, path }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => done({ status: res.statusCode!, body, cache: res.headers['cache-control'] }));
    })
      .on('error', fail)
      .end();
  });

test('serves the built page, its assets and the health check', async () => {
  assert.equal((await get('/')).body, '<title>TAG</title>');
  const asset = await get('/assets/app.js');
  assert.equal(asset.body, 'ok');
  assert.match(asset.cache!, /immutable/);
  assert.equal((await get('/health')).status, 200);
});

test('never serves anything outside the build folder', async () => {
  for (const path of ['/../secret.txt', '/..%2fsecret.txt', '/%2e%2e/secret.txt', '/assets/..%5c..%5csecret.txt', '/%', '/assets', '/nope']) {
    const res = await get(path);
    assert.equal(res.status, 404, path);
    assert.ok(!res.body.includes('private'), path);
  }
});
