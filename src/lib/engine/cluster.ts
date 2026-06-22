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
        byFunder.set(dom.src, arr);
      }
    }
    for (const [funder, kids] of byFunder) {
      if (kids.length < 3) continue; // a fan-out is several siblings
      // timing tightness: how clustered in time the funding is
      const tss = kids.map((k) => k.ts).filter(Boolean).sort((a, b) => a - b);
      const span = tss.length > 1 ? tss[tss.length - 1] - tss[0] : 0;
      const tight = span > 0 && span < 60 * 60 * 24 * 14 ? 0.12 : 0.04; // within ~2 weeks
      const conf = clamp(0.52 + Math.min(kids.length, 9) / 9 * 0.22 + tight, 0.5, 0.94);
      if (conf < opts.confFloor) continue;
      for (let i = 1; i < kids.length; i++)
        uf.union(kids[0].addr, kids[i].addr, conf, "co-funded fan-out");
      // siblings belong to the funder's hand only if funder isn't a sink/exchange
      const f = g.nodes.get(funder);
      if (f && !f.terminal) uf.union(kids[0].addr, funder, conf, "co-funded fan-out");
    }
  }

  // ---- Heuristic C: consolidation / deposit-reuse -------------------------
  if (opts.depositReuse) {
    const byCollector = new Map<string, string[]>();
    for (const addr of nodes) {
      if (addr === g.seed) continue;
      const node = g.nodes.get(addr)!;
      if (node.terminal) continue;
      const outs = g.outEdges(addr);
      if (!outs.length) continue;
      let total = 0n;
      let best: VEdge | null = null;
      for (const e of outs) {
        total += e.value;
        if (!best || e.value > best.value) best = e;
      }
      if (!best) continue;
      const share = ratio(best.value, total);
      const child = g.nodes.get(best.to);
      // feeds a single collector that is itself not a sink/exchange
      if (share >= 0.85 && child && !child.terminal) {
        const arr = byCollector.get(best.to) ?? [];
        arr.push(addr);
        byCollector.set(best.to, arr);
      }
    }
    for (const [collector, feeders] of byCollector) {
      if (feeders.length < 2) continue;
      const conf = clamp(0.55 + Math.min(feeders.length, 8) / 8 * 0.2, 0.5, 0.9);
      if (conf < opts.confFloor) continue;
      for (const f of feeders) uf.union(f, collector, conf, "consolidation / deposit-reuse");
    }
  }

  // ---- materialise entities ------------------------------------------------
  const groups = new Map<string, string[]>();
  for (const a of nodes) {
    const r = uf.find(a);
    const arr = groups.get(r) ?? [];
    arr.push(a);
    groups.set(r, arr);
  }

  const entities: Entity[] = [];
  const entityOf = new Map<string, string>();
  let idx = 0;
  for (const [root, members] of groups) {
    if (members.length < 2) {
      entityOf.set(members[0], members[0]); // singleton entity = itself
      continue;
    }
    // head = seed if present, else the member with the most total flow
    let head = members.find((m) => m === g.seed);
    if (!head) {
      head = members
        .slice()
        .sort((a, b) => {
          const na = g.nodes.get(a)!;
          const nb = g.nodes.get(b)!;
          return Number((nb.totalIn + nb.totalOut - (na.totalIn + na.totalOut)) > 0n ? 1 : -1);
        })[0];
    }
    const id = `entity-${idx++}`;
    const confs = members.map((m) => uf.conf.get(m) ?? 0).filter((c) => c > 0);
    const confidence = confs.length ? confs.reduce((s, c) => s + c, 0) / confs.length : 0.7;
    const method = members.map((m) => uf.method.get(m)).find(Boolean) || "behavioural";
    const tainted = members.some((m) => (g.nodes.get(m)?.taintedIn ?? 0n) > 0n) || members.includes(g.seed);
    entities.push({
      id,
      members,
      head: head!,
      confidence: round2(confidence),
      method,
      label: `${members.length} addresses → 1 entity`,
      tainted,
    });
    for (const m of members) entityOf.set(m, id);
  }

  // count distinct addresses vs entities (singletons + merged)
  const addressCount = nodes.length;
  const merged = entities.reduce((s, e) => s + e.members.length, 0);
  const entityCount = addressCount - merged + entities.length;

  // sort entities: tainted + largest first (the dirty actor surfaces top)
  entities.sort((a, b) => (b.tainted ? 1 : 0) - (a.tainted ? 1 : 0) || b.members.length - a.members.length);

  return { entities, entityOf, addressCount, entityCount };
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}
function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
