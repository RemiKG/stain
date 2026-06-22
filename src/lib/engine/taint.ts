// Taint agent — haircut taint propagation.
//
// The seed is the dirty origin: 100% of value leaving it is tainted. Through
// each downstream transaction a $-weighted share of dirtiness flows haircut-style
// to every output; clean inflows dilute the fraction. Propagation is bounded to
// depth D and STOPS at a labeled sink (downstream of a mixer is unverifiable, so
// Stain does not pretend to follow it).

import { ValueGraph, ratio, type VEdge } from "./valuegraph";

export interface TaintOpts {
  depth: number; // bounded BFS depth
  minTaint: number; // 0..1 — below this a node is treated as clean (not followed)
  dustThreshold: number; // 0..1 — ignore edges smaller than this share of seed outflow
  model?: "haircut" | "poison" | "fifo"; // accounting method (fifo ≈ haircut here)
}

// scale a bigint by a float fraction in [0,1] keeping 6 digits of precision
function scaleBig(v: bigint, f: number): bigint {
  if (f <= 0) return 0n;
  if (f >= 1) return v;
  return (v * BigInt(Math.round(f * 1_000_000))) / 1_000_000n;
}

export function propagateTaint(g: ValueGraph, opts: TaintOpts): void {
  const frac = new Map<string, number>();
  frac.set(g.seed, 1);

  // dust floor in absolute wei (share of seed total outflow)
  const seedOut = g.nodes.get(g.seed)?.totalOut ?? 0n;
  const dustFloor = scaleBig(seedOut, Math.max(0, opts.dustThreshold));

  const order = [...g.nodes.values()]
    .sort((a, b) => a.hop - b.hop)
    .map((n) => n.address);

  for (let pass = 0; pass < 7; pass++) {
    // 1) edges inherit the source node's taint fraction (haircut)
    for (const e of g.edges.values()) {
      const fromNode = g.nodes.get(e.from)!;
      const blocked = fromNode.terminal && e.from !== g.seed; // taint stops at a sink
      const beyondDepth = fromNode.hop >= opts.depth; // do not propagate past depth D
      const dust = e.value < dustFloor;
      const f = e.from === g.seed ? 1 : frac.get(e.from) ?? 0;
      e.tainted = blocked || beyondDepth || dust ? 0n : scaleBig(e.value, f);
    }
    // 2) nodes recompute their taint fraction from incoming tainted value
    let changed = false;
    for (const addr of order) {
      if (addr === g.seed) continue;
      const ins = g.inEdges(addr);
      let tin = 0n;
      let vin = 0n;
      for (const e of ins) {
        tin += e.tainted;
        vin += e.value;
      }
      const node = g.nodes.get(addr)!;
      node.taintedIn = tin;
      let f = ratio(tin, vin);
      if (f < opts.minTaint) f = 0; // min taint to follow
      // "poison" accounting: any non-dust tainted inflow taints ALL outflow (no
      // dilution). "haircut" (default) and "fifo" use the proportional fraction.
      else if (opts.model === "poison") f = 1;
      const prev = frac.get(addr) ?? 0;
      if (Math.abs(prev - f) > 0.001) changed = true;
      frac.set(addr, f);
    }
    if (!changed && pass > 1) break;
  }
}

export function taintFraction(g: ValueGraph, addr: string): number {
  if (addr === g.seed) return 1;
  const node = g.nodes.get(addr);
  if (!node) return 0;
  return ratio(node.taintedIn, node.totalIn);
}

// Greedy dirtiest path from seed to target along the most-tainted edges.
// Returns the ordered list of addresses (seed ... target) or null.
export function dirtiestPath(g: ValueGraph, target: string, maxLen = 8): string[] | null {
  if (target === g.seed) return [g.seed];
  // walk BACKWARDS from target along the largest tainted incoming edge
  const path: string[] = [target];
  const seen = new Set<string>([target]);
  let cur = target;
  for (let i = 0; i < maxLen; i++) {
    const ins = g.inEdges(cur).filter((e) => e.tainted > 0n && !seen.has(e.from));
    if (!ins.length) break;
    ins.sort((a, b) => (b.tainted > a.tainted ? 1 : -1));
    const best = ins[0];
    path.push(best.from);
    seen.add(best.from);
    cur = best.from;
    if (cur === g.seed) break;
  }
  path.reverse();
  if (path[0] !== g.seed) {
    // couldn't reach the seed along tainted edges; still return what we have if it's a real chain
    return path.length > 1 ? path : null;
  }
  return path;
}

// best tainted edge between two nodes (for trail tx hashes)
export function bestEdge(g: ValueGraph, from: string, to: string): VEdge | undefined {
  return g.edge(from, to);
}
