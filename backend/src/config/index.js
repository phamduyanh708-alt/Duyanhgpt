import fs from 'node:fs';

// Tiny .env loader (no dependencies). Real environment variables win.
for (const f of ['.env', '../.env']) {
  try {
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch { /* no file */ }
}

const e = process.env;
const num = (v, d) => (Number.isFinite(Number(v)) && v !== undefined && v !== '' ? Number(v) : d);

export const config = {
  port: num(e.PORT, 8787),
  freeOnly: (e.FREE_ONLY ?? 'true').toLowerCase() !== 'false',
  // Read at request time so Netlify runtime variables are always honoured.
  get adminToken() { return String(process.env.ADMIN_TOKEN || globalThis.Netlify?.env?.get('ADMIN_TOKEN') || '').trim(); },
  accessToken: e.APP_ACCESS_TOKEN || '',
  corsOrigin: e.CORS_ORIGIN || '',
  trustProxy: (e.TRUST_PROXY || 'false') === 'true',
  dataDir: e.DATA_DIR || './data',
  refreshHours: num(e.REFRESH_HOURS, 6),
  retestOnRefresh: (e.RETEST_ON_REFRESH ?? 'true') !== 'false',
  rateLimitPerMin: num(e.RATE_LIMIT_PER_MIN, 30),
  maxBodyBytes: num(e.MAX_BODY_BYTES, 4_000_000),
  maxTokensCap: num(e.MAX_TOKENS_CAP, 65536),
  timeoutMs: num(e.TIMEOUT_MS, 60_000),
  testTimeoutMs: num(e.TEST_TIMEOUT_MS, 25_000),
  retries: num(e.RETRIES, 2),
  // Optional explicit admin verification: provider=model-id,model-id;provider2=model-id
  freeModelAllowlist: e.FREE_MODEL_ALLOWLIST || '',
  deprecateAfterMisses: num(e.DEPRECATE_AFTER_MISSES, 3),
  frontendDir: e.FRONTEND_DIR || '../frontend/dist',
};
