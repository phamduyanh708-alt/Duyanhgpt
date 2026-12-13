import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let mock, base, srv, api, modelsOr, modelsDs;
const calls = [];

before(async () => {
  modelsOr = [
    { id: 'free/one', name: 'Free One', context_length: 8000, pricing: { prompt: '0', completion: '0' }, architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] }, supported_parameters: ['tools'] },
    { id: 'paid/two', name: 'Paid Two', pricing: { prompt: '0.000001', completion: '0.000002' } },
    { id: 'router/auto', name: 'Router', pricing: { prompt: '-1', completion: '-1' } },
    { id: 'nopricing/x:free', name: 'Name says free' },
  ];
  modelsDs = [{ id: 'deepseek-chat' }];
  mock = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/or/models') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ data: modelsOr })); }
    if (u.pathname === '/ds/models') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ data: modelsDs })); }
    if (u.pathname === '/gm/models') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ data: [] })); }
    if (u.pathname.endsWith('/chat/completions')) {
      let b = ''; for await (const c of req) b += c; const j = JSON.parse(b); calls.push(j.model);
      res.writeHead(200, { 'content-type': 'text/event-stream', 'x-ratelimit-remaining-requests': '9' });
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'hel' } }] })}\n\n`);
      res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'lo' } }] })}\n\n`);
      return res.end('data: [DONE]\n\n');
    }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => mock.listen(0, r));
  base = `http://127.0.0.1:${mock.address().port}`;
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'dag-'));
  process.env.OPENROUTER_BASE_URL = `${base}/or`; process.env.OPENROUTER_API_KEY = 'k1';
  process.env.DEEPSEEK_BASE_URL = `${base}/ds`; process.env.DEEPSEEK_API_KEY = 'k2';
  process.env.GEMINI_BASE_URL = `${base}/gm`; process.env.GEMINI_API_KEY = 'kg';
  process.env.ADMIN_TOKEN = 'adm'; process.env.FREE_ONLY = 'true'; process.env.DEPRECATE_AFTER_MISSES = '3';
  const { server } = await import('../src/server.js');
  srv = server; await new Promise((r) => srv.listen(0, r));
  api = `http://127.0.0.1:${srv.address().port}`;
});
after(() => { srv.close(); mock.close(); srv.closeAllConnections?.(); });

const admin = (p, body) => fetch(api + p, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer adm', 'content-type': 'application/json' }, body: body && JSON.stringify(body) }).then((r) => r.json());
const find = async (pid, mid) => (await admin('/api/admin/models')).models.find((m) => m.provider_id === pid && m.model_id === mid);

test('discovery: FREE only when API pricing proves it; never from the name', async () => {
  await admin('/api/admin/refresh', { retest: false });
  assert.equal((await find('openrouter', 'free/one')).free_tier_status, 'FREE');
  assert.equal((await find('openrouter', 'paid/two')).free_tier_status, 'PAID');
  assert.equal((await find('openrouter', 'router/auto')).free_tier_status, 'UNKNOWN');
  assert.equal((await find('openrouter', 'nopricing/x:free')).free_tier_status, 'UNKNOWN');
  assert.equal((await find('deepseek', 'deepseek-chat')).free_tier_status, 'UNKNOWN');
  const hydrogen = await find('gemini', 'gemini-4-hydrogen');
  const neon = await find('gemini', 'gemini-4-neon');
  assert.equal(hydrogen.display_name, 'Gemini 4 Hydrogen');
  assert.equal(neon.display_name, 'Gemini 4 Neon');
  assert.equal(hydrogen.free_tier_status, 'FREE');
  assert.equal(neon.free_tier_status, 'PAID');
  assert.equal(hydrogen.context_length, 1_048_576);
  assert.equal((await find('openrouter', 'free/one')).vision_support, true);
});

test('nothing is public until approved AND tested', async () => {
  const m = await (await fetch(api + '/api/models')).json();
  assert.equal(m.models.length, 0);
});

test('approve+test FREE model -> public, streaming detected; paid/unknown never contacted', async () => {
  const r = await admin('/api/admin/model/approve', { provider_id: 'openrouter', model_id: 'free/one' });
  assert.equal(r.test.test.status, 'pass'); assert.equal(r.test.test.streaming, true);
  const p = await admin('/api/admin/model/approve', { provider_id: 'openrouter', model_id: 'paid/two' });
  assert.equal(p.test.skipped, true);
  await admin('/api/admin/model/approve', { provider_id: 'deepseek', model_id: 'deepseek-chat' });
  assert.deepEqual(calls, ['free/one']);
  const pub = await (await fetch(api + '/api/models')).json();
  assert.deepEqual(pub.models.map((x) => x.model_id), ['free/one']);
});

test('chat: free model streams; paid/unknown rejected with 403 in FREE-ONLY', async () => {
  const ok = await fetch(api + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider_id: 'openrouter', model_id: 'free/one', messages: [{ role: 'user', content: 'hi' }] }) });
  assert.equal(ok.status, 200); assert.match(await ok.text(), /hel/);
  for (const [provider_id, model_id] of [['openrouter', 'paid/two'], ['deepseek', 'deepseek-chat'], ['openrouter', 'nope']]) {
    const r = await fetch(api + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider_id, model_id, messages: [{ role: 'user', content: 'hi' }] }) });
    assert.equal(r.status, model_id === 'nope' ? 403 : 403);
  }
  assert.deepEqual(calls, ['free/one', 'free/one']);
});

test('admin override FREE (admin-verified) makes UNKNOWN model testable and servable', async () => {
  await admin('/api/admin/model/pricing', { provider_id: 'deepseek', model_id: 'deepseek-chat', status: 'FREE', note: 'documented free tier' });
  const r = await admin('/api/admin/model/test', { provider_id: 'deepseek', model_id: 'deepseek-chat' });
  assert.equal(r.test.test.status, 'pass');
  const m = await find('deepseek', 'deepseek-chat');
  assert.equal(m.pricing_source, 'admin'); assert.equal(m.servable.ok, true);
});

test('admin endpoints require the token; bad bodies rejected', async () => {
  assert.equal((await fetch(api + '/api/admin/models')).status, 401);
  const r = await fetch(api + '/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
  assert.equal(r.status, 400);
});

test('missing models become unavailable then deprecated; failed fetch does not count', async () => {
  modelsOr = modelsOr.filter((m) => m.id !== 'free/one');
  await admin('/api/admin/refresh', { provider_id: 'openrouter', retest: false });
  assert.equal((await find('openrouter', 'free/one')).availability, 'unavailable');
  assert.equal((await find('openrouter', 'free/one')).servable.ok, false);
  await admin('/api/admin/refresh', { provider_id: 'openrouter', retest: false });
  await admin('/api/admin/refresh', { provider_id: 'openrouter', retest: false });
  assert.equal((await find('openrouter', 'free/one')).availability, 'deprecated');
});

test('approved catalog model shows up publicly; image models are listed apart', async () => {
  const r = await admin('/api/admin/model/approve', { provider_id: 'gemini', model_id: 'gemini-4-hydrogen' });
  assert.equal(r.model.servable.ok, true);
  const pub = await (await fetch(api + '/api/models')).json();
  assert.ok(pub.models.some((m) => m.model_id === 'gemini-4-hydrogen'));
  assert.deepEqual(pub.image_models, []);
  assert.equal((await find('gemini', 'gemini-nano-banana-3')).kind, 'image');
});
