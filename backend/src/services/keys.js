// API keys entered in the admin dashboard. Encrypted at rest with a key derived from ADMIN_TOKEN; never returned to the browser.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config/index.js';
import { HttpError } from '../util.js';

const NAMES = /^(OPENROUTER|GEMINI|GROQ|SAMBANOVA|COHERE|CEREBRAS|MISTRAL|DEEPSEEK|OPENAI|NVIDIA|AGNES|MAGIC_HOUR|ACEMUSIC|XKIRO|AETHER)_API_KEY$|^AETHER_BASE_URL$|^CLOUDFLARE_(API_TOKEN|ACCOUNT_ID)$/;
export const overrides = {};
const secret = () => crypto.createHash('sha256').update(`duyanh-keys:${config.adminToken}`).digest();

export function setFromText(text) {
  const saved = [];
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = line.trim().match(/^([A-Z_]+)\s*=\s*["']?([!-~]{0,300}?)["']?$/);
    if (!m || !NAMES.test(m[1]) || (m[1] === 'AETHER_BASE_URL' && m[2] && !m[2].startsWith('https://'))) continue;
    if (m[2]) overrides[m[1]] = m[2]; else delete overrides[m[1]];
    saved.push(m[1]);
  }
  if (!saved.length) throw new HttpError(400, 'bad_request', 'Không đọc được dòng nào. Định dạng: GEMINI_API_KEY=...');
  return saved;
}

export function exportKeys() {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', secret(), iv);
  const data = Buffer.concat([c.update(JSON.stringify(overrides)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}

export function importKeys(blob) {
  for (const k of Object.keys(overrides)) delete overrides[k];
  if (!blob || !config.adminToken) return;
  try {
    const b = Buffer.from(blob, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', secret(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    Object.assign(overrides, JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString()));
  } catch { console.warn('Saved API keys cannot be decrypted (ADMIN_TOKEN changed?)'); }
}

const file = () => path.join(config.dataDir, 'keys.enc');
export function loadFile() { try { importKeys(fs.readFileSync(file(), 'utf8')); } catch { /* none saved */ } }
export function saveFile() { fs.mkdirSync(config.dataDir, { recursive: true }); fs.writeFileSync(file(), exportKeys(), { mode: 0o600 }); }
