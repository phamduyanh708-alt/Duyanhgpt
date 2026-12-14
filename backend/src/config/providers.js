import { config } from './index.js'; // loads server environment first
import { overrides } from '../services/keys.js';

// Provider presets define endpoints only. API secrets are read server-side from env.
// Model discovery uses each provider's live /models endpoint; discovered models are
// not automatically enabled until an administrator approves and live-tests them.
const PRESETS = [
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', keyEnv: 'OPENROUTER_API_KEY', exposesPricing: true },
  { id: 'gemini', name: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', keyEnv: 'GEMINI_API_KEY', exposesPricing: false },
  { id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', keyEnv: 'GROQ_API_KEY', exposesPricing: false },
  { id: 'sambanova', name: 'SambaNova', baseUrl: 'https://api.sambanova.ai/v1', keyEnv: 'SAMBANOVA_API_KEY', exposesPricing: false },
  { id: 'cohere', name: 'Cohere', baseUrl: 'https://api.cohere.com/compatibility/v1', keyEnv: 'COHERE_API_KEY', exposesPricing: false },
  { id: 'cerebras', name: 'Cerebras', baseUrl: 'https://api.cerebras.ai/v1', keyEnv: 'CEREBRAS_API_KEY', exposesPricing: false },
  { id: 'mistral', name: 'Mistral AI', baseUrl: 'https://api.mistral.ai/v1', keyEnv: 'MISTRAL_API_KEY', exposesPricing: false },
  { id: 'xkiro', name: 'xKiro', baseUrl: 'https://api.xkiro.com/v1', keyEnv: 'XKIRO_API_KEY', exposesPricing: false },
  { id: 'aether', name: 'Aether', baseUrl: 'https://apijailbreak.wispbyte.app/v1', keyEnv: 'AETHER_API_KEY', exposesPricing: false },
  { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', keyEnv: 'DEEPSEEK_API_KEY', exposesPricing: false },
  { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', keyEnv: 'OPENAI_API_KEY', exposesPricing: false },
  { id: 'nvidia', name: 'NVIDIA NIM', baseUrl: 'https://integrate.api.nvidia.com/v1', keyEnv: 'NVIDIA_API_KEY', exposesPricing: false },
];

export function getProviders() {
  const e = { ...process.env, ...overrides }; // dashboard keys win
  const list = PRESETS.map((p) => ({
    id: p.id, name: p.name,
    baseUrl: (e[`${p.id.toUpperCase()}_BASE_URL`] || p.baseUrl).replace(/\/+$/, ''),
    key: e[p.keyEnv] || '', exposesPricing: p.exposesPricing,
  }));
  // Cloudflare Workers AI requires an account-specific endpoint and API token.
  if (e.CLOUDFLARE_ACCOUNT_ID && e.CLOUDFLARE_API_TOKEN) {
    list.push({
      id: 'cloudflare', name: 'Cloudflare Workers AI',
      baseUrl: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(e.CLOUDFLARE_ACCOUNT_ID)}/ai/v1`,
      key: e.CLOUDFLARE_API_TOKEN, exposesPricing: false,
    });
  }
  if (e.CUSTOM_BASE_URL) list.push({
    id: 'custom', name: e.CUSTOM_NAME || 'Custom',
    baseUrl: e.CUSTOM_BASE_URL.replace(/\/+$/, ''), key: e.CUSTOM_API_KEY || '',
    exposesPricing: (e.CUSTOM_PRICING_FORMAT || '') === 'openrouter',
  });
  return list;
}

export const getProvider = (id) => getProviders().find((p) => p.id === id);
export const configuredProviders = () => getProviders().filter((p) => p.key);
export { config };
