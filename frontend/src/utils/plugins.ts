import { admin } from '../services/api';
import { kv } from '../services/storage';

export interface McpServer { url: string; token?: string; tools: { name: string; description?: string; inputSchema?: unknown }[] }
export const PLUGINS = [
  { id: 'time', name: 'Ngày giờ hiện tại', prompt: () => `Bây giờ là ${new Date().toLocaleString('vi-VN')}.` },
  { id: 'dev', name: 'Lập trình viên kỹ tính', prompt: () => 'Khi viết code: đưa đủ file chạy được, tự rà lỗi trước khi trả lời.' },
  { id: 'vi', name: 'Luôn trả lời tiếng Việt', prompt: () => 'Luôn trả lời bằng tiếng Việt.' },
];
export const getEnabled = (): string[] => kv.get('plugins', []);
export const getServers = (): McpServer[] => kv.get('mcp', []);

export function pluginPrompt() {
  const on = PLUGINS.filter((p) => getEnabled().includes(p.id)).map((p) => p.prompt());
  const tools = getServers().flatMap((s, i) => s.tools.map((t) => `- server ${i}, tool "${t.name}": ${(t.description || '').slice(0, 200)} tham số: ${JSON.stringify(t.inputSchema || {}).slice(0, 500)}`));
  if (tools.length) on.push(`Bạn có các công cụ MCP sau:\n${tools.join('\n')}\nKhi cần dùng, chỉ viết đúng một khối \`\`\`mcp chứa JSON {"server":0,"name":"...","arguments":{}} rồi dừng.`);
  return on.length ? on.join('\n') + '\n\n' : '';
}

/** Runs the tool the model asked for, after the user agrees. Returns null if the reply asks for none. */
export async function runTool(reply: string): Promise<string | null> {
  const m = reply.match(/```mcp\s*\n([\s\S]*?)```/);
  if (!m || !getServers().length) return null;
  try {
    const c = JSON.parse(m[1]); const s = getServers()[c.server];
    if (!s || !s.tools.some((t) => t.name === c.name)) return 'Không có công cụ này.';
    if (!window.confirm(`Cho AI chạy công cụ "${c.name}"?\n${JSON.stringify(c.arguments).slice(0, 300)}`)) return 'Người dùng từ chối chạy công cụ.';
    const r = await admin.mcp({ url: s.url, token: s.token, method: 'tools/call', params: { name: c.name, arguments: c.arguments || {} } });
    return JSON.stringify(r).slice(0, 20_000);
  } catch (e) { return `Lỗi công cụ: ${e instanceof Error ? e.message : 'không rõ'}`; }
}
