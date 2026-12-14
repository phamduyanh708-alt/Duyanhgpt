export interface Msg { id: string; role: 'user' | 'assistant'; content: string; error?: string; think?: boolean; model?: string; image?: string; kind?: 'image'; files?: Attachment[]; video?: string; audio?: string }
export interface Attachment { name: string; image?: string; text?: string }
export interface ModelRef { provider_id: string; model_id: string }
export interface Conv { id: string; title: string; messages: Msg[]; updatedAt: number; model?: ModelRef | null }
export type FreeStatus = 'FREE' | 'PAID' | 'UNKNOWN';
export interface ModelInfo {
  provider_id: string; provider_name: string; model_id: string; display_name: string; description: string;
  capabilities: string[]; context_length: number | null; input_price: number | null; output_price: number | null;
  free_tier_status: FreeStatus; last_verified: string | null;
  streaming_support: boolean | null; vision_support: boolean | null; tool_call_support: boolean | null;
}
export interface Settings { temperature: number; maxTokens: number; systemPrompt: string; theme: 'dark' | 'light' | 'clay' | 'onyx'; profileName: string }
export interface ProviderStatus { id: string; name: string; configured: boolean; host: string; pricing_verifiable: boolean; key_hint?: string | null; last_discovery: { at: string; ok: boolean; error: string | null; count?: number } | null }
export interface AdminModel extends ModelInfo {
  kind: 'chat' | 'image'; approved: boolean; availability: 'available' | 'unavailable' | 'deprecated'; pricing_source: 'api' | 'admin' | 'none';
  test: { status: 'pass' | 'fail'; at: string; latency_ms?: number; error?: string } | null;
  override: { status: FreeStatus; note?: string } | null; servable: { ok: boolean; reason?: string };
  rate_limits?: Record<string, string>;
}
