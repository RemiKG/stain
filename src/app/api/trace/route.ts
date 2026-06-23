// /api/trace — the live trace, streamed as Server-Sent Events.
//
// The deterministic engine + the ASI:ONE brain run server-side (the key stays on
// the server). Each phase (plan / ingest / collapse / bloom / verdict) is pushed
// to the client as it happens, so the bloom and counters update live.

import { runTrace, DEFAULT_OPTIONS } from "@/lib/engine/trace";
import { coordinationPlan } from "@/lib/asi/plan";
import { writeCaseFile } from "@/lib/asi/narrate";
import type { TraceOptions, TraceEvent } from "@/lib/engine/types";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

function clampNum(v: any, lo: number, hi: number, d: number): number {
  const n = Number(v);
  if (!isFinite(n)) return d;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function sanitizeOptions(raw: any): Partial<TraceOptions> {
  const o = raw || {};
  const out: Partial<TraceOptions> = {};
  if (o.depth != null) out.depth = clampNum(o.depth, 1, 8, DEFAULT_OPTIONS.depth);
  if (o.maxFetch != null) out.maxFetch = clampNum(o.maxFetch, 3, 24, DEFAULT_OPTIONS.maxFetch);
  if (o.maxNormalSeed != null) out.maxNormalSeed = clampNum(o.maxNormalSeed, 100, 5000, DEFAULT_OPTIONS.maxNormalSeed);
  if (o.topKPerNode != null) out.topKPerNode = clampNum(o.topKPerNode, 2, 10, DEFAULT_OPTIONS.topKPerNode);
  if (o.direction === "in" || o.direction === "out" || o.direction === "both") out.direction = o.direction;
  if (o.confFloor != null) out.confFloor = Math.max(0.5, Math.min(0.95, Number(o.confFloor) || DEFAULT_OPTIONS.confFloor));
  if (o.coSpend != null) out.coSpend = !!o.coSpend;
  if (o.depositReuse != null) out.depositReuse = !!o.depositReuse;
  if (o.minTaint != null) out.minTaint = Math.max(0, Math.min(0.5, Number(o.minTaint) || DEFAULT_OPTIONS.minTaint));
  if (o.dustThreshold != null) out.dustThreshold = Math.max(0, Math.min(0.2, Number(o.dustThreshold) || DEFAULT_OPTIONS.dustThreshold));
  if (o.taintModel === "haircut" || o.taintModel === "poison" || o.taintModel === "fifo") out.taintModel = o.taintModel;
  return out;
}

function sanitizeModel(m: any): string {
  return m === "asi1-ultra" || m === "asi1-mini" || m === "asi1" ? m : "asi1";
}

function streamTrace(input: string, options: Partial<TraceOptions>, model: string): Response {
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const bigintSafe = (_k: string, v: any) => (typeof v === "bigint" ? v.toString() : v);
      const send = (e: TraceEvent | { phase: "ping" }) => {
        if (closed) return;
        try {
          controller.enqueue(enc.encode(`data: ${JSON.stringify(e, bigintSafe)}\n\n`));
        } catch {
          closed = true;
        }
      };
      const hb = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(enc.encode(`: ping\n\n`));
