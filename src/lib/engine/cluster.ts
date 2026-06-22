// Cluster agent — entity resolution on the value graph.
//
// On an account-based ledger the UTXO "common-input-ownership" heuristic is
// adapted into three behavioural heuristics that genuinely merge the addresses
// that are secretly one hand, each with a calibrated confidence:
//   A. Forwarding / peel-chain pass-through (single dominant funder + forwards on)
//   B. Co-funded fan-out siblings (a parent splits to many in a tight window)
//   C. Consolidation / deposit-reuse (many feed one collector)

import type { Entity } from "./types";
import { ValueGraph, ratio, type VEdge } from "./valuegraph";

class UnionFind {
  parent = new Map<string, string>();
  conf = new Map<string, number>(); // best merge confidence touching this node
  method = new Map<string, string>();
  find(x: string): string {
    if (!this.parent.has(x)) this.parent.set(x, x);
    let r = this.parent.get(x)!;
    while (r !== this.parent.get(r)) {
      this.parent.set(r, this.parent.get(this.parent.get(r)!)!);
      r = this.parent.get(r)!;
    }
    return r;
  }
  union(a: string, b: string, confidence: number, method: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    this.conf.set(a, Math.max(this.conf.get(a) ?? 0, confidence));
    this.conf.set(b, Math.max(this.conf.get(b) ?? 0, confidence));
    this.method.set(a, this.method.get(a) ?? method);
    this.method.set(b, this.method.get(b) ?? method);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

export interface ClusterResult {
  entities: Entity[];
  entityOf: Map<string, string>;
  addressCount: number;
  entityCount: number;
}

interface Opts {
  confFloor: number; // merge confidence floor (default 0.70)
  coSpend: boolean; // heuristic A + B
  depositReuse: boolean; // heuristic C
}

export function clusterGraph(g: ValueGraph, opts: Opts): ClusterResult {
  const uf = new UnionFind();
  const nodes = [...g.nodes.keys()];
  for (const a of nodes) uf.find(a); // initialize singletons

  const dominantFunder = (addr: string): { src: string; share: number; total: bigint } | null => {
    const ins = g.inEdges(addr);
    if (!ins.length) return null;
    let total = 0n;
    let best: VEdge | null = null;
    for (const e of ins) {
      total += e.value;
      if (!best || e.value > best.value) best = e;
    }
    if (!best || total <= 0n) return null;
    return { src: best.from, share: ratio(best.value, total), total };
  };

  // ---- Heuristic A: forwarding / peel-chain pass-through -------------------
  if (opts.coSpend) {
    for (const addr of nodes) {
      if (addr === g.seed) continue;
      const node = g.nodes.get(addr)!;
      if (node.terminal) continue; // never fold a labeled sink/exchange in
      const dom = dominantFunder(addr);
      if (!dom) continue;
      const passRatio = ratio(node.totalOut, node.totalIn); // forwards most onward?
      // a relay: one funder dominates AND it forwards the bulk onward
      if (dom.share >= 0.82 && passRatio >= 0.6 && node.totalIn > 0n) {
        const conf = clamp(0.5 + 0.34 * dom.share + 0.16 * passRatio, 0.5, 0.97);
        if (conf >= opts.confFloor) uf.union(addr, dom.src, conf, "forwarding pass-through");
      }
    }
  }

  // ---- Heuristic B: co-funded fan-out siblings ----------------------------
  if (opts.coSpend) {
    // group children by their dominant funder
    const byFunder = new Map<string, { addr: string; ts: number; share: number }[]>();
    for (const addr of nodes) {
      if (addr === g.seed) continue;
      const node = g.nodes.get(addr)!;
      if (node.terminal) continue;
      const dom = dominantFunder(addr);
      if (dom && dom.share >= 0.8) {
        const arr = byFunder.get(dom.src) ?? [];
        arr.push({ addr, ts: node.firstSeen, share: dom.share });
