import { configuredProviders } from '../config/providers.js';
import * as registry from './registry.js';

// Free-tier (rate limited) and key paid models. Checked 2026-12-13; providers change these often.
// Mistral (no free API) and Cerebras (trial credit) are deliberately not listed: discovery shows them as UNKNOWN.
const CATALOG = {
  gemini: {
    FREE: ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
    PAID: ['gemini-4-neon', 'gemini-nano-banana-3', 'gemini-nano-banana-2.1'],
  },
  groq: { FREE: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'] },
  sambanova: { FREE: ['gpt-oss-120b', 'gemma-4-31B-it'] },
  cohere: { FREE: ['command-a-plus-05-2026', 'command-a-03-2025', 'command-r7b-12-2024'] },
  cloudflare: { FREE: ['@cf/openai/gpt-oss-120b', '@cf/openai/gpt-oss-20b', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/black-forest-labs/flux-1-schnell'] },
};

/** Ensure catalog models exist (even if /models fails) and carry their known pricing. Memory only. */
export function seedCatalog() {
  const ids = new Set(['gemini', ...configuredProviders().map((p) => p.id)]);
  for (const id of ids) {
    for (const [status, list] of Object.entries(CATALOG[id] || {})) {
      for (const model_id of list) registry.ensure(id, model_id, status);
    }
  }
  registry.all().forEach(registry.derive);
}
