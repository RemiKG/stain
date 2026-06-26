// Visual graph builder — maps the real trace skeleton onto the design's proven
// ink-canvas layout. Key nodes (seed, every trail hop, the sink) carry REAL
// addresses / labels / values; node positions are aesthetic + seeded (exactly as
// the design package's own screens are). The clickable trail + sink verification
// in the case file are 100% real; this is the cinematic surface over it.

import type {
  VisualGraph,
  VisualNode,
  VisualEdge,
  VisualCluster,
  TrailHop,
  Entity,
  VerdictKind,
} from "./types";
import { ValueGraph } from "./valuegraph";
import { topLabel } from "./labels";
import { truncAddr, fmtEth, weiToEth } from "./format";
import { SDN_PROVENANCE } from "./constants";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VW = 1390;
const VH = 760;

function rForValue(eth: number, base = 14, max = 30): number {
  if (eth <= 0) return base;
  const r = base + Math.log10(1 + eth) * 4.5;
  return Math.max(base, Math.min(max, r));
}

// ---- the messy-ball-of-yarn ingest scene (real counts, seeded scatter) -----
export function buildIngestVisual(g: ValueGraph): VisualGraph {
  const R = rng(0x5ee + g.nodes.size);
  const nodes: VisualNode[] = [];
  const edges: VisualEdge[] = [];
  nodes.push({
    id: "seed",
    x: 150,
    y: 360,
    r: 44,
    kind: "source",
    label: "pasted wallet",
    sub: truncAddr(g.seed),
    lanchor: "start",
    ly: 440,
    address: g.seed,
  });
  const noise: { id: string; x: number; y: number; r: number }[] = [];
  const count = Math.max(18, Math.min(46, g.nodes.size));
  for (let i = 0; i < count; i++) {
    let x = 0,
      y = 0,
      ok = false,
      tries = 0;
    do {
      x = 300 + R() * 1040;
      y = 110 + R() * 560;
      ok = true;
      for (const n of noise) if (Math.hypot(n.x - x, n.y - y) < n.r + 22) ok = false;
      if (Math.hypot(150 - x, 360 - y) < 120) ok = false;
    } while (!ok && ++tries < 40);
    const r = 6 + R() * 11;
    const kind = R() < 0.18 ? "benign" : "clean";
    const nd = { id: "x" + i, x, y, r };
    noise.push(nd);
    nodes.push({ ...nd, kind });
  }
  for (let i = 0; i < noise.length; i++) {
    const a = noise[i];
    const d = noise
      .map((b, j) => ({ j, dist: Math.hypot(a.x - b.x, a.y - b.y) }))
      .filter((o) => o.j !== i)
      .sort((p, q) => p.dist - q.dist);
    const k = 1 + (R() < 0.5 ? 1 : 0);
    for (let m = 0; m < k; m++) {
      const b = noise[d[m].j];
      if (a.id < b.id) edges.push({ from: a.id, to: b.id, taint: false, w: 1.6 + R() * 1.4, op: 0.22 + R() * 0.16, bow: 0.1 + R() * 0.22 });
    }
  }
  const near = noise
    .map((b, j) => ({ j, dist: Math.hypot(150 - b.x, 360 - b.y) }))
    .sort((p, q) => p.dist - q.dist)
    .slice(0, 5);
  near.forEach((o, m) => {
    const target = nodes.find((n) => n.id === noise[o.j].id);
    if (target) {
      target.kind = "taint";
      target.r = Math.max(target.r, 11);
    }
    edges.push({ from: "seed", to: noise[o.j].id, taint: true, w: 4 - m * 0.4, op: 0.9, bow: 0.12 + m * 0.04 });
  });
  return { nodes, edges, clusters: [] };
}

// ---- the final bloom (money shot) — real seed/trail/sink ------------------
export function buildVisual(
  g: ValueGraph,
  ctx: {
    trail: TrailHop[];
    sink: string | null;
    entities: Entity[];
    dirtyEntity?: Entity;
    kind: VerdictKind;
    seedLabel: string;
    benignSetAside: number;
  }
): VisualGraph {
  const R = rng(0x57a1 + g.seed.length * 7 + (ctx.sink?.length ?? 0));
  const nodes: VisualNode[] = [];
  const edges: VisualEdge[] = [];
  const clusters: VisualCluster[] = [];

  // ordered path addresses from the real trail
  const path: string[] = [];
  if (ctx.trail.length) {
    path.push(ctx.trail[0].from);
    for (const h of ctx.trail) path.push(h.to);
  } else {
    path.push(g.seed);
  }
  const uniqPath: string[] = [];
  for (const a of path) if (!uniqPath.length || uniqPath[uniqPath.length - 1] !== a) uniqPath.push(a);

  const seedNode = g.nodes.get(g.seed)!;
  const seedIsMixer = seedNode.labels.some((l) => l.type === "mixer");
  const seedIsSanctioned = seedNode.labels.some((l) => l.type === "sanctioned");

  // seed
  nodes.push({
    id: "seed",
    x: 152,
    y: 320,
    r: 47,
    kind: seedIsMixer ? "mixer" : seedIsSanctioned ? "sink" : "source",
    label: ctx.seedLabel,
    sub: truncAddr(g.seed),
    lanchor: "start",
    ly: 320,
    address: g.seed,
  });

  const sinkX = 1090;
  const sinkY = 452;
  const L = Math.max(uniqPath.length - 1, 1);

  // intermediate trail nodes
  const idForAddr = new Map<string, string>();
  idForAddr.set(uniqPath[0], "seed");
  for (let i = 1; i < uniqPath.length - 1; i++) {
    const addr = uniqPath[i];
    const t = i / L;
    const x = 152 + t * (sinkX - 152) + (R() - 0.5) * 40;
    const y = 330 + Math.sin(t * Math.PI) * 70 + (R() - 0.5) * 50;
    const eth = weiToEth(g.nodes.get(addr)?.taintedIn ?? 0n) || weiToEth(g.nodes.get(addr)?.totalIn ?? 0n);
    const id = "h" + i;
    idForAddr.set(addr, id);
    const lab = topLabel(g.nodes.get(addr)?.labels ?? []);
    nodes.push({
      id,
      x,
      y,
      r: rForValue(eth, 15, 28),
      kind: "taint",
      label: i === 1 && ctx.dirtyEntity && ctx.dirtyEntity.members.length >= 2 ? undefined : lab ? truncAddr(addr) : undefined,
      sub: undefined,
      address: addr,
    });
  }

  // sink
  const sinkAddr = ctx.sink && ctx.sink !== g.seed ? ctx.sink : null;
  if (sinkAddr) {
    const sinkLab = topLabel(g.nodes.get(sinkAddr)?.labels ?? []);
    const prov = SDN_PROVENANCE[sinkAddr.toLowerCase()];
    let kind: VisualNode["kind"] = "taint";
    let sub = "";
    if (ctx.kind === "sanctioned") {
      kind = "sink";
      sub = prov
        ? `OFAC SDN · ${prov.name}${prov.sdnAddedDate ? ` · added ${prov.sdnAddedDate}` : prov.note ? ` · ${prov.note}` : ""}`
        : "OFAC SDN · live feed";
    } else if (ctx.kind === "mixer") {
      kind = "mixer";
      sub = "mixer · " + (sinkLab?.note || "downstream unverifiable");
    } else if (ctx.kind === "exchange") {
      kind = "taint";
      sub = "exchange cash-out · " + (sinkLab?.name || "");
    }
    idForAddr.set(sinkAddr, "sink");
    nodes.push({
      id: "sink",
      x: sinkX,
      y: sinkY,
      r: 50,
      kind,
      label: truncAddr(sinkAddr),
      sub,
      lanchor: "mid",
      ly: 566,
      address: sinkAddr,
    });
  } else if (seedIsSanctioned || seedIsMixer) {
    // seed itself is the terminus — give the seed node the halo treatment label
    const sn = nodes.find((n) => n.id === "seed")!;
    const prov = SDN_PROVENANCE[g.seed.toLowerCase()];
    sn.sub = seedIsSanctioned
      ? prov
        ? `OFAC SDN · ${prov.name}${prov.sdnAddedDate ? ` · added ${prov.sdnAddedDate}` : prov.note ? ` · ${prov.note}` : ""}`
        : "OFAC SDN · live feed"
      : "mixer · downstream unverifiable";
  }

  // edges along the path (taint, decreasing weight)
  for (let i = 0; i < uniqPath.length - 1; i++) {
    const from = idForAddr.get(uniqPath[i])!;
    const to = idForAddr.get(uniqPath[i + 1])!;
    const w = Math.max(3, 9 - i * 1.1);
    edges.push({ from, to, taint: true, w, bow: 0.1 + (i % 2) * 0.06 });
  }

  // the dirty cluster (real member count) as a side grouping off the first hop
  if (ctx.dirtyEntity && ctx.dirtyEntity.members.length >= 2) {
    const anchor = nodes.find((n) => n.id === "h1") || nodes.find((n) => n.id === "seed")!;
    const cx = Math.min(anchor.x + 120, 640);
    const cy = anchor.y - 10;
    const m = Math.min(ctx.dirtyEntity.members.length, 9);
    const ids: string[] = [];
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2;
      const rr = 44 + R() * 16;
      const id = "c" + i;
      ids.push(id);
      nodes.push({ id, x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * 0.8, r: 10 + R() * 4, kind: "taint" });
      edges.push({ from: anchor.id, to: id, taint: true, w: 2.4, op: 0.78, bow: 0.16 + (i % 3) * 0.05 });
    }
    clusters.push({
      members: ids,
      taint: true,
      label: ctx.dirtyEntity.label || `${ctx.dirtyEntity.members.length} addresses → 1 entity`,
      sub: `co-spend cluster · conf ${ctx.dirtyEntity.confidence.toFixed(2)}`,
    });
  }

  // benign exchange deposits, set aside (upper right)
  if (ctx.benignSetAside > 0 || ctx.kind !== "clean") {
    const bx = 1080 + R() * 60;
    nodes.push({
      id: "be1",
      x: bx,
      y: 150 + R() * 30,
      r: 24,
      kind: "benign",
      label: ctx.benignSetAside > 0 ? "exchange deposits" : "set aside",
      sub: "benign · set aside",
      lanchor: "mid",
      ly: 110,
    });
    nodes.push({ id: "be2", x: bx + 110, y: 205, r: 15, kind: "benign" });
    // faint clean edge from an early node
    const src = nodes.find((n) => n.id === "h1") || nodes.find((n) => n.id === "seed")!;
    edges.push({ from: src.id, to: "be1", taint: false, w: 2.4, op: 0.3, bow: 0.2 });
  }

  // a Tornado mixer waypoint branch when a mixer is on the path but the sink is sanctioned
  const mixerNode = [...g.nodes.values()].find(
    (n) => n.labels.some((l) => l.type === "mixer") && n.address !== sinkAddr
  );
  if (mixerNode && ctx.kind === "sanctioned") {
    nodes.push({
      id: "mix",
      x: 470,
      y: 600,
      r: 28,
      kind: "mixer",
      label: "Tornado Cash",
      sub: "mixer · formerly OFAC, delisted 2025",
      lanchor: "mid",
      ly: 670,
      address: mixerNode.address,
    });
    edges.push({ from: "seed", to: "mix", taint: true, w: 5, bow: 0.2 });
    nodes.push({ id: "mx2", x: 690, y: 640, r: 14, kind: "taint" });
    edges.push({ from: "mix", to: "mx2", taint: true, w: 3, op: 0.4, bow: 0.25 });
  }

  // some dormant clean noise so the sheet reads as a real on-chain life
  const noiseN = 5 + Math.floor(R() * 4);
  for (let i = 0; i < noiseN; i++) {
    nodes.push({ id: "g" + i, x: 320 + R() * 980, y: 120 + R() * 540, r: 5 + R() * 7, kind: "benign" });
  }

  return { nodes, edges, clusters };
}
