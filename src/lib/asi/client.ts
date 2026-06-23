// ASI:ONE client — the load-bearing agentic brain.
//
// OpenAI-compatible (https://api.asi1.ai/v1). The key is server-side only and is
// NEVER hard-coded or exposed to the client. Served models on the free tier are
// asi1 (adaptive) and asi1-mini (fast); asi1-ultra is tier-gated, so if it's
// requested and the tier denies it (HTTP 429 / limit 0) we fall back to asi1 and
// report the model actually used — honest degradation, never a fake.

export const ASI_BASE = (process.env.ASI_ONE_BASE_URL || "https://api.asi1.ai/v1").replace(/\/$/, "");
export const ASI_MODEL = process.env.ASI_ONE_MODEL || "asi1";

export function asiKey(): string {
  return process.env.ASI_ONE_API_KEY || "";
}
export function hasAsi(): boolean {
  return asiKey().length > 0;
}

export interface AsiMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: any[];
  tool_call_id?: string;
  name?: string;
}

export interface AsiTool {
  type: "function";
  function: { name: string; description: string; parameters: any };
}

export interface AsiChatArgs {
  model?: string;
  messages: AsiMessage[];
  tools?: AsiTool[];
  tool_choice?: "auto" | "none" | { type: "function"; function: { name: string } };
  max_tokens?: number;
  temperature?: number;
  sessionId?: string;
  timeoutMs?: number;
}

export interface AsiChatResult {
  message: AsiMessage;
  model: string; // the model that actually answered
  finishReason: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  executableData?: any[];
  raw: any;
}

function fallbackChain(model: string): string[] {
  if (model === "asi1-ultra") return ["asi1-ultra", "asi1", "asi1-mini"];
  if (model === "asi1") return ["asi1", "asi1-mini"];
  if (model === "asi1-mini") return ["asi1-mini", "asi1"];
  return [model, "asi1", "asi1-mini"];
}

function isRateLimited(status: number, body: any): boolean {
  if (status === 429) return true;
  if (body && (body.code === 429 || /rate limit/i.test(body.message || ""))) return true;
  return false;
}
function isUnsupportedModel(status: number, body: any): boolean {
  const msg = (body?.error || body?.message || "") + "";
  return /unsupported model|not found|no such model/i.test(msg);
}

async function postOnce(model: string, args: AsiChatArgs): Promise<{ status: number; body: any }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), args.timeoutMs ?? 45_000);
  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${asiKey()}`,
      "Content-Type": "application/json",
    };
    if (args.sessionId) headers["x-session-id"] = args.sessionId;
    const res = await fetch(`${ASI_BASE}/chat/completions`, {
      method: "POST",
      headers,
      signal: ctrl.signal,
      body: JSON.stringify({
        model,
        messages: args.messages,
        tools: args.tools,
        tool_choice: args.tools ? args.tool_choice ?? "auto" : undefined,
        max_tokens: args.max_tokens ?? 800,
        temperature: args.temperature ?? 0.4,
      }),
    });
