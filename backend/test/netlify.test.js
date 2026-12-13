import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BlobsServer } from '../../node_modules/@netlify/blobs/dist/server.js';

let server, handler;
before(async () => {
  server = new BlobsServer({ directory: fs.mkdtempSync(path.join(os.tmpdir(), 'blobs-')), token: 't' });
  const { port } = await server.start();
  const url = `http://localhost:${port}`;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: url, uncachedEdgeURL: url, token: 't', siteID: 's' })).toString('base64');
  process.env.ADMIN_TOKEN = 'secret-adm\n';
  handler = (await import('../../netlify/functions/api.mjs')).default;
});
after(() => server.stop());

const call = (p, { body, headers } = {}) => handler(new Request('https://x.test' + p, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body) }), { ip: '1' });
const code = async (r) => (await r.json()).error?.code;

test('login, cookie session across requests, errors are distinct', async () => {
  assert.equal(await code(await call('/api/admin/models')), 'unauthorized');
  assert.equal(await code(await call('/api/admin/login', { body: { token: 'nope' } })), 'invalid_token');
  const ok = await call('/api/admin/login', { body: { token: 'secret-adm' } });
  assert.equal(ok.status, 200);
  const set = ok.headers.get('set-cookie');
  assert.match(set, /HttpOnly; SameSite=Strict.*Secure/);
  assert.ok(!set.includes('secret-adm'));
  const headers = { cookie: set.split(';')[0] };
  const list = await call('/.netlify/functions/api/admin/models', { headers });
  assert.equal(list.status, 200);
  assert.ok(!(await list.text()).includes('secret-adm'));
  const price = await call('/api/admin/model/pricing', { headers, body: { provider_id: 'x', model_id: 'y' } });
  assert.equal(price.status, 404);
});

test('missing token', async () => {
  delete process.env.ADMIN_TOKEN;
  assert.equal(await code(await call('/api/admin/login', { body: { token: 'a' } })), 'admin_token_missing');
});

test('discovery works without a writable filesystem', async () => {
  process.env.ADMIN_TOKEN = 'secret-adm';
  const registry = await import('../src/services/registry.js');
  const { config } = await import('../src/config/index.js');
  config.dataDir = '/proc/nope';
  registry.applyDiscovery('p', [], true);
});

test('keys saved from the dashboard persist encrypted and are never echoed', async () => {
  process.env.ADMIN_TOKEN = 'secret-adm';
  const headers = { authorization: 'Bearer secret-adm' };
  const r = await call('/api/admin/keys', { headers, body: { env: 'GROQ_API_KEY=gsk_test123\nGROQ_BASE_URL=https://evil.example' } });
  assert.deepEqual((await r.json()).saved, ['GROQ_API_KEY']);
  const text = await (await call('/api/admin/models', { headers })).text();
  assert.ok(!text.includes('gsk_test123'));
  assert.equal(JSON.parse(text).providers.find((p) => p.id === 'groq').configured, true);
});
