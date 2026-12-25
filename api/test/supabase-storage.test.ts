// Checks the requests we send to Supabase Storage, using a stand-in server.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { JwtService } from '@nestjs/jwt';
import { StorageService } from '../src/storage/storage.service.js';

test('Supabase uploads, signed links and deletes', async () => {
  const seen: { method?: string; url?: string; key?: string | string[]; type?: string; body: string }[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      seen.push({ method: req.method, url: req.url, key: req.headers.apikey, type: req.headers['content-type'], body });
      res.setHeader('content-type', 'application/json');
      if (req.url!.includes('missing')) { res.statusCode = 404; return res.end('{"message":"not found"}'); }
      res.end(req.url!.includes('/sign/') ? '{"signedURL":"/object/sign/cvs/u/a.pdf?token=t"}' : req.method === 'DELETE' ? '[]' : '{"Key":"cvs/u/a.pdf","Id":"1"}');
    });
  }).listen(0);
  const url = `http://localhost:${(server.address() as AddressInfo).port}`;
  Object.assign(process.env, { STORAGE_DRIVER: 'supabase', SUPABASE_URL: `${url}/`, SUPABASE_SECRET_KEY: 'secret', SUPABASE_BUCKET: 'cvs' });
  try {
    const storage = new StorageService(new JwtService({}));
    await storage.put('u/a.pdf', Buffer.from('%PDF-'), 'application/pdf');
    assert.equal(await storage.link('u/a.pdf', 'a.pdf', 'application/pdf'), `${url}/storage/v1/object/sign/cvs/u/a.pdf?token=t`);
    await storage.remove('u/a.pdf');
    await assert.rejects(storage.put('missing.pdf', Buffer.from('x'), 'application/pdf'));
    assert.deepEqual(seen.slice(0, 3).map((r) => `${r.method} ${r.url}`), [
      'POST /storage/v1/object/cvs/u/a.pdf', 'POST /storage/v1/object/sign/cvs/u/a.pdf', 'DELETE /storage/v1/object/cvs']);
    assert.equal(seen[0].body, '%PDF-');
    assert.equal(seen[0].type, 'application/pdf');
    assert.equal(seen[0].key, 'secret');
  } finally {
    server.close();
  }
});
