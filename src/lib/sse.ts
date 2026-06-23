// Minimal SSE-over-fetch client (POST + streamed ReadableStream), so the trace
// can carry options in the body. Parses `data: <json>` frames.

import type { TraceEvent } from "./engine/types";
import type { TraceOptions } from "./engine/types";

export async function streamTrace(
  req: { input: string; options: Partial<TraceOptions>; model?: string },
  onEvent: (e: TraceEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch("/api/trace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
    signal,
  });
  if (!res.ok || !res.body) {
    onEvent({ phase: "error", kind: "fail", message: `Trace request failed (${res.status})` });
    return;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const frames = buf.split("\n\n");
    buf = frames.pop() || "";
    for (const frame of frames) {
      const dataLine = frame.split("\n").find((l) => l.startsWith("data: "));
      if (!dataLine) continue; // comment/heartbeat
      try {
        onEvent(JSON.parse(dataLine.slice(6)) as TraceEvent);
      } catch {
        /* ignore malformed frame */
      }
    }
  }
}
