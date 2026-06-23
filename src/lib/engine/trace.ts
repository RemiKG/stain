// The trace orchestrator — turns a pasted thread into a verified case.
//
// Deterministic pipeline (the un-fakeable core):
//   resolve seed -> Chain-Reader BFS (follow the money) -> Cluster -> Taint ->
//   Label -> pick the real sink -> build the clickable trail + counters.
// ASI:ONE planning + narration are injected as hooks so the engine runs (and is
// testable) on its own, and so the money shot works even if the LLM is absent.

import type {
  TraceInput,
  TraceOptions,
  TraceResult,
  TraceEvent,
  TraceCounters,
  TrailHop,
  CaseFile,
  CoordinationPlan,
  VerdictKind,
  LabelHit,
} from "./types";
import { ValueGraph, ratio } from "./valuegraph";
import {
  fetchAddress,
  fetchTxSeed,
  resolveEns,
  lookupEns,
  getEthPrice,
  dataSourceName,
} from "./chain";
import { loadOfac, classify, topLabel, labelRank } from "./labels";
import { clusterGraph } from "./cluster";
import { propagateTaint, dirtiestPath } from "./taint";
import { buildVisual, buildIngestVisual } from "./visual";
import {
  isAddress,
  isTxHash,
  isEns,
  lc,
  weiToEth,
  truncAddr,
  fmtEth,
  fmtUsd,
  fmtBlock,
} from "./format";
import { CHAIN, SDN_PROVENANCE, OFAC_SEARCH, ETHERSCAN_TX } from "./constants";

export const DEFAULT_OPTIONS: TraceOptions = {
  depth: 5,
  maxFetch: 12,
  maxNormalSeed: 1500,
  maxNormalNode: 250,
  topKPerNode: 5,
  direction: "out",
  confFloor: 0.7,
  coSpend: true,
  depositReuse: true,
  minTaint: 0.01,
  dustThreshold: 0.004,
  taintModel: "haircut",
};

export interface NarrateContext {
  input: TraceInput;
  kind: VerdictKind;
  counters: TraceCounters;
  trail: TrailHop[];
  sink?: { address: string; label: LabelHit; ensName?: string };
  clusterConfidence: number;
  entityMemberCount: number;
  benignSetAside: number;
  mixerOnPath: boolean;
  graphFacts: {
    seed: string;
    seedLabels: LabelHit[];
    dataSource: string;
    ofacCount: number;
  };
}
export interface AgentNarrative {
  available: boolean;
  model: string;
  headline?: string;
  paragraphs?: string[];
  whereCertaintyEnds?: string;
  confidenceNote?: string;
  toolCalls: number;
  note?: string;
}

export interface TraceHooks {
  emit?: (e: TraceEvent) => void | Promise<void>;
  plan?: (input: TraceInput) => Promise<CoordinationPlan>;
  narrate?: (ctx: NarrateContext) => Promise<AgentNarrative>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

// ---- input validation + resolution -----------------------------------------
export async function resolveInput(raw: string): Promise<TraceInput | { error: string }> {
  const s = raw.trim();
  if (isAddress(s)) {
    return { raw: s, kind: "address", address: lc(s), chainId: CHAIN.id };
  }
  if (isTxHash(s)) {
    const seed = await fetchTxSeed(s);
    if (!seed) return { error: "Could not read that transaction from the chain." };
    // seed the trace from the value receiver (the money's next stop)
    const address = seed.to || seed.from;
    return { raw: s, kind: "tx", address: lc(address), txHash: s, chainId: CHAIN.id };
  }
  if (isEns(s)) {
    const addr = await resolveEns(s);
    if (!addr) return { error: `Couldn't resolve ${s} to an address.` };
    return { raw: s, kind: "ens", address: lc(addr), ens: s, chainId: CHAIN.id };
  }
  return { error: "Paste a 0x… address, a transaction hash, or an ENS name." };
}

// ============================================================================
export async function runTrace(
  raw: string,
  partialOpts: Partial<TraceOptions>,
  hooks: TraceHooks = {}
): Promise<TraceResult> {
  const opts: TraceOptions = { ...DEFAULT_OPTIONS, ...partialOpts };
  const t0 = Date.now();
  const emit = hooks.emit ?? (() => {});

  const resolved = await resolveInput(raw);
  if ("error" in resolved) {
    await emit({ phase: "error", kind: "invalid", message: resolved.error });
    throw new Error(resolved.error);
  }
  const input = resolved;
  await emit({ phase: "seed", input });

  // ASI:ONE plans the investigation in parallel (load-bearing; shown in the Agent Mesh)
  const planPromise: Promise<CoordinationPlan> = (async () => {
    try {
      return hooks.plan ? await hooks.plan(input) : fallbackPlan(input);
    } catch {
      return fallbackPlan(input);
    }
  })();

  // ground-truth feed + price (parallel)
  const [ofac, ethPrice] = await Promise.all([loadOfac(), getEthPrice()]);

  // ---- Chain-Reader: seed -------------------------------------------------
  const g = new ValueGraph();
  g.seed = input.address;
  const seedNode = g.ensureNode(input.address);
  seedNode.hop = 0;
  seedNode.fetched = true;

  const seedFetch = await fetchAddress(input.address, {
    maxNormal: opts.maxNormalSeed,
    maxInternal: 600,
    maxToken: 200,
  });
  g.ingestTransfers([...seedFetch.normal, ...seedFetch.internal, ...seedFetch.token]);

  // label everything discovered so far
  labelAll(g, ofac);

  const counterparties0 = new Set<string>();
  for (const e of g.edges.values()) {
    if (e.from === g.seed) counterparties0.add(e.to);
    if (e.to === g.seed) counterparties0.add(e.from);
  }

  const ethOnThread = weiToEth(seedNode.totalOut > 0n ? seedNode.totalOut : seedNode.totalIn);
  await emit({
    phase: "ingest",
    counters: {
      txIngested: g.txHashes.size,
      counterparties: counterparties0.size,
      usdOnThread: ethOnThread * ethPrice,
      ethOnThread,
      blockHigh: maxBlock(g),
    },
    statusLine: `ingesting live · ${dataSourceName} · txlist + txlistinternal + tokentx · block ${fmtBlock(
      maxBlock(g)
    )} · clustering queued…`,
    visual: buildIngestVisual(g),
  });

  // ASI:ONE coordination plan is ready by now — surface it for the Agent Mesh
  const plan = await planPromise;
  await emit({ phase: "plan", plan });

  // ---- BFS expansion: follow the money -----------------------------------
  const seedLabels = seedNode.labels;
  const seedIsMixer = seedLabels.some((l) => l.type === "mixer");
  // a mixer seed is the honest-limit case; don't fan out into commingled noise
  const expandBudget = seedIsMixer ? 0 : opts.maxFetch - 1;

  let frontier = pickFrontier(g, g.seed, opts);
  let fetched = 1;
  let hop = 1;
  while (frontier.length && fetched < 1 + expandBudget && hop <= opts.depth) {
    const batch = frontier.slice(0, Math.max(0, 1 + expandBudget - fetched));
    await mapLimit(batch, 4, async (addr) => {
      const node = g.ensureNode(addr);
      if (node.fetched) return;
      node.fetched = true;
      node.hop = Math.min(node.hop, hop);
      try {
        const f = await fetchAddress(addr, {
          maxNormal: opts.maxNormalNode,
          maxInternal: 150,
          maxToken: 40,
        });
        g.ingestTransfers([...f.normal, ...f.internal, ...f.token]);
      } catch {
        /* tolerate a dead counterparty */
      }
    });
    fetched += batch.length;
    labelAll(g, ofac);
    // mark labeled sinks/exchanges terminal (don't trace past them)
    for (const n of g.nodes.values()) {
      if (n.labels.some((l) => l.type === "sanctioned" || l.type === "mixer" || l.type === "exchange"))
        n.terminal = true;
    }
    await emit({
      phase: "ingest",
      counters: {
        txIngested: g.txHashes.size,
        counterparties: countCounterparties(g),
        blockHigh: maxBlock(g),
        ethOnThread,
        usdOnThread: ethOnThread * ethPrice,
      },
      statusLine: `ingesting live · expanding ${fetched} addresses · following outflow · block ${fmtBlock(
        maxBlock(g)
      )}…`,
    });
    hop++;
    frontier = nextFrontier(g, opts, hop);
  }

  // assign hops to any unreached nodes via shortest tainted-ish distance later;
  // ---- Cluster ------------------------------------------------------------
  const cluster = clusterGraph(g, {
    confFloor: opts.confFloor,
    coSpend: opts.coSpend,
    depositReuse: opts.depositReuse,
  });
  for (const ent of cluster.entities) {
    for (const m of ent.members) {
      const n = g.nodes.get(m);
      if (n) n.entityId = ent.id;
    }
  }
  const dirtyEntity =
    cluster.entities.find((e) => e.tainted && e.members.length >= 2) || cluster.entities[0];
  const benignSetAside = countBenign(g);

  await emit({
    phase: "collapse",
    counters: {
      txIngested: g.txHashes.size,
      addresses: cluster.addressCount,
      entities: cluster.entityCount,
      blockHigh: maxBlock(g),
    },
    statusLine: `clustering · co-spend + deposit-reuse + change-address · ${benignSetAside} benign deposits set aside · propagating haircut taint…`,
    entities: cluster.entities.slice(0, 6),
  });

  // ---- Taint --------------------------------------------------------------
  propagateTaint(g, {
    depth: opts.depth,
    minTaint: opts.minTaint,
    dustThreshold: opts.dustThreshold,
    model: opts.taintModel,
  });

  // ---- pick the terminal sink --------------------------------------------
  const sinkPick = pickSink(g, seedIsMixer);
  const verdictKind = sinkPick.kind;

  // ---- resolve ENS for seed + sink (best-effort, non-blocking-ish) -------
  const [seedEns, sinkEns] = await Promise.all([
    lookupEns(g.seed).catch(() => null),
    sinkPick.address ? lookupEns(sinkPick.address).catch(() => null) : Promise.resolve(null),
  ]);
  if (seedEns) seedNode.ens = seedEns;
  if (sinkPick.address && sinkEns) {
    const sn = g.nodes.get(sinkPick.address);
    if (sn) sn.ens = sinkEns;
  }

  // ---- build the clickable trail -----------------------------------------
  const trail = buildTrail(g, sinkPick.address, ethPrice, opts);
  const seedOut = seedNode.totalOut > 0n ? seedNode.totalOut : seedNode.totalIn;
  const sinkTainted = sinkPick.address ? g.nodes.get(sinkPick.address)?.taintedIn ?? 0n : 0n;
  let outflowTaintedPct =
    verdictKind === "sanctioned" && sinkPick.address === g.seed
      ? 100
      : Math.round(ratio(sinkTainted, seedOut) * 100);
  if (!isFinite(outflowTaintedPct)) outflowTaintedPct = 0;
  if (outflowTaintedPct === 0 && (verdictKind === "sanctioned" || verdictKind === "mixer") && trail.length) {
    outflowTaintedPct = Math.max(...trail.map((h) => Math.round(h.taintedPct)), 1);
  }

  const hopsToSink = sinkPick.address ? Math.max(0, trail.length ? trail[trail.length - 1].index : 0) : 0;

  const counters: TraceCounters = {
    txIngested: g.txHashes.size,
    counterparties: countCounterparties(g),
    addresses: cluster.addressCount,
    entities: cluster.entityCount,
    hopsToSink,
    outflowTaintedPct,
    usdOnThread: ethOnThread * ethPrice,
    ethOnThread,
    timeToVerdictMs: Date.now() - t0,
    blockHigh: maxBlock(g),
  };

  // ---- deterministic case file (the LLM enriches, never replaces numbers) -
  const clusterConfidence = dirtyEntity?.confidence ?? 0;
  const caseFile = buildCaseFile({
    input,
    g,
    kind: verdictKind,
    sink: sinkPick,
    counters,
    clusterConfidence,
    entityMembers: dirtyEntity?.members.length ?? 1,
    benignSetAside,
    seedEns: seedEns || undefined,
  });

  // ---- visual graph (the ink canvas) -------------------------------------
  const visual = buildVisual(g, {
    trail,
    sink: sinkPick.address,
    entities: cluster.entities,
    dirtyEntity,
    kind: verdictKind,
    seedLabel: seedLabelText(input, seedNode.labels, seedEns),
    benignSetAside,
  });

  const ofacMeta = { count: ofac.count, syncedAt: ofac.syncedAt, source: ofac.source };
  const secs = (counters.timeToVerdictMs / 1000).toFixed(1);
  const statusLine =
    verdictKind === "clean"
      ? `trace complete · no tainted inflow · ${secs}s`
      : `trace complete · ${secs}s`;

  // The bloom + the deterministic verdict appear the instant the stain stops —
  // the money shot never waits on the LLM.
  await emit({
    phase: "bloom",
    counters,
    statusLine,
    visual,
    caseFile,
    trail,
    plan,
    dataSource: dataSourceName,
    ofac: ofacMeta,
    ethPriceUsd: ethPrice,
  });

  // ---- ASI:ONE narration upgrades the prose in place (load-bearing) -------
  if (hooks.narrate) {
    try {
      caseFile.agent = await hooks.narrate({
        input,
        kind: verdictKind,
        counters,
        trail,
        sink: sinkPick.address
          ? { address: sinkPick.address, label: sinkPick.label!, ensName: sinkEns || undefined }
          : undefined,
        clusterConfidence,
        entityMemberCount: dirtyEntity?.members.length ?? 1,
        benignSetAside,
        mixerOnPath: hasMixerOnPath(g),
        graphFacts: { seed: g.seed, seedLabels, dataSource: dataSourceName, ofacCount: ofac.count },
      });
    } catch {
      caseFile.agent = {
        available: false,
        model: "asi1",
        toolCalls: 0,
        note: "Agentic narration unavailable; showing the deterministic case file.",
      };
    }
  }

  const result: TraceResult = {
    input,
    counters,
    caseFile,
    trail,
    entities: cluster.entities,
    plan,
    visual,
    ethPriceUsd: ethPrice,
    dataSource: dataSourceName,
    ofac: ofacMeta,
    generatedAt: new Date().toISOString(),
  };
  await emit({ phase: "verdict", result });
  return result;
}

// ---------------------------------------------------------------------------
// helpers

function labelAll(g: ValueGraph, ofac: Awaited<ReturnType<typeof loadOfac>>) {
  for (const n of g.nodes.values()) {
    if (n.labels.length === 0) n.labels = classify(n.address, ofac);
  }
}

function pickFrontier(g: ValueGraph, from: string, opts: TraceOptions): string[] {
  const dir = opts.direction;
  const edges =
    dir === "in" ? g.inEdges(from) : dir === "both" ? [...g.outEdges(from), ...g.inEdges(from)] : g.outEdges(from);
  const targets = edges
    .map((e) => (e.from === from ? e.to : e.from))
    .filter((a) => a && a !== from);
  // largest value first; skip already-terminal sinks/exchanges (we stop there)
  return uniq(
    edges
      .slice()
      .sort((a, b) => (b.value > a.value ? 1 : -1))
      .map((e) => (e.from === from ? e.to : e.from))
  )
    .filter((a) => {
      const n = g.nodes.get(a);
      return a && a !== from && !(n && n.terminal) && !(n && n.fetched);
    })
    .slice(0, opts.topKPerNode);
}

function nextFrontier(g: ValueGraph, opts: TraceOptions, hop: number): string[] {
  // gather candidates from all fetched nodes' top outflows that are unfetched
  const cands = new Map<string, bigint>();
  for (const n of g.nodes.values()) {
    if (!n.fetched || n.terminal) continue;
    const outs = opts.direction === "in" ? g.inEdges(n.address) : g.outEdges(n.address);
    outs
      .slice()
      .sort((a, b) => (b.value > a.value ? 1 : -1))
      .slice(0, opts.topKPerNode)
      .forEach((e) => {
        const t = e.from === n.address ? e.to : e.from;
        const tn = g.nodes.get(t);
        if (!tn || tn.fetched || tn.terminal) return;
        cands.set(t, (cands.get(t) ?? 0n) + e.value);
      });
  }
  return [...cands.entries()]
    .sort((a, b) => (b[1] > a[1] ? 1 : -1))
    .map(([a]) => a)
    .slice(0, opts.topKPerNode * 2);
}

function pickSink(
  g: ValueGraph,
  seedIsMixer: boolean
): { address: string | null; label: LabelHit | null; kind: VerdictKind } {
  if (seedIsMixer) {
    const l = g.nodes.get(g.seed)!.labels.find((x) => x.type === "mixer")!;
    return { address: g.seed, label: l, kind: "mixer" };
  }
  // candidates with a sink/exchange label AND tainted inflow (or the seed itself)
  type Cand = { addr: string; label: LabelHit; tainted: bigint; rank: number; hop: number };
  const cands: Cand[] = [];
  for (const n of g.nodes.values()) {
    const lab = topLabel(n.labels);
    if (!lab) continue;
    if (lab.type !== "sanctioned" && lab.type !== "mixer" && lab.type !== "exchange") continue;
    const tainted = n.address === g.seed ? n.totalOut : n.taintedIn;
    if (n.address !== g.seed && tainted <= 0n) continue; // must be on the dirty path
    cands.push({ addr: n.address, label: lab, tainted, rank: labelRank(lab), hop: n.hop });
  }
  if (!cands.length) {
    // no labeled terminus reached
    const seedNode = g.nodes.get(g.seed)!;
    const anyTaint = [...g.nodes.values()].some((n) => n.address !== g.seed && n.taintedIn > 0n);
    if (seedNode.totalOut === 0n && seedNode.totalIn === 0n)
      return { address: null, label: null, kind: "clean" };
    return { address: null, label: null, kind: anyTaint ? "unresolved" : "clean" };
  }
  // prefer: higher label rank, then prefer a DOWNSTREAM hit (hop>0) over the seed,
  // then more tainted value
  cands.sort((a, b) => {
    if (b.rank !== a.rank) return b.rank - a.rank;
    const ad = a.addr === g.seed ? 0 : 1;
    const bd = b.addr === g.seed ? 0 : 1;
    if (bd !== ad) return bd - ad; // downstream first
    return b.tainted > a.tainted ? 1 : -1;
  });
  const best = cands[0];
  const kind: VerdictKind =
    best.label.type === "sanctioned"
      ? "sanctioned"
      : best.label.type === "mixer"
      ? "mixer"
      : "exchange";
  return { address: best.addr, label: best.label, kind };
}

function buildTrail(
  g: ValueGraph,
  sink: string | null,
  ethPrice: number,
  opts: TraceOptions
): TrailHop[] {
  if (!sink) return [];
  if (sink === g.seed) {
    // the seed itself is the sink (e.g. a sanctioned wallet) — show its top dirty outflow as hop 1
    const outs = g
      .outEdges(g.seed)
      .slice()
      .sort((a, b) => (b.value > a.value ? 1 : -1))
      .slice(0, 1);
    const seedNode = g.nodes.get(g.seed)!;
    const hops: TrailHop[] = [];
    if (outs.length) {
      const e = outs[0];
      hops.push(makeHop(g, 1, e.from, e.to, e, ethPrice, false));
    }
    // terminal "hop" is the seed itself (its sanction)
    hops.push(terminalSelfHop(g, hops.length + 1, ethPrice));
    return hops;
  }
  const path = dirtiestPath(g, sink, opts.depth + 2) || [g.seed, sink];
  const hops: TrailHop[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const from = path[i];
    const to = path[i + 1];
    const e = g.edge(from, to) || synthEdge(g, from, to);
    hops.push(makeHop(g, i + 1, from, to, e, ethPrice, i === path.length - 2));
  }
  return hops;
}

function makeHop(
  g: ValueGraph,
  index: number,
  from: string,
  to: string,
  e: ReturnType<ValueGraph["edge"]> | undefined,
  ethPrice: number,
  isTerminal: boolean
): TrailHop {
  const value = e?.value ?? 0n;
  const tainted = e?.tainted ?? 0n;
  const taintedPct = Math.round(ratio(tainted, value) * 100);
  const rep = e?.txs?.slice().sort((a, b) => (b.value > a.value ? 1 : -1))[0];
  const fromNode = g.nodes.get(from);
  const toNode = g.nodes.get(to);
  const valueEth = weiToEth(value);
  return {
    index,
    from,
    to,
    fromLabel: nodeLabelText(g, from),
    toLabel: nodeLabelText(g, to),
    value: value.toString(),
    valueEth,
    valueUsd: valueEth * ethPrice,
    taintedPct: isFinite(taintedPct) ? taintedPct : 0,
    block: rep?.block ?? e?.lastBlock ?? 0,
    timeStamp: rep?.ts ?? toNode?.lastSeen ?? 0,
    txHash: rep?.hash ?? "",
    isTerminal,
    sinkLabel: isTerminal ? topLabel(toNode?.labels ?? []) : undefined,
  };
}

function terminalSelfHop(g: ValueGraph, index: number, ethPrice: number): TrailHop {
  const node = g.nodes.get(g.seed)!;
  const valueEth = weiToEth(node.totalIn > 0n ? node.totalIn : node.totalOut);
  return {
    index,
    from: g.seed,
    to: g.seed,
    fromLabel: "this wallet",
    toLabel: nodeLabelText(g, g.seed),
    value: (node.totalIn > 0n ? node.totalIn : node.totalOut).toString(),
    valueEth,
    valueUsd: valueEth * ethPrice,
    taintedPct: 100,
    block: node.lastSeen ? 0 : 0,
    timeStamp: node.lastSeen,
    txHash: "",
    isTerminal: true,
    sinkLabel: topLabel(node.labels),
  };
}

function synthEdge(g: ValueGraph, from: string, to: string) {
  return { from, to, value: 0n, tainted: 0n, txs: [], firstBlock: 0, lastBlock: 0, count: 0 };
}

function nodeLabelText(g: ValueGraph, addr: string): string | undefined {
  const n = g.nodes.get(addr);
  if (!n) return undefined;
  if (n.ens) return n.ens;
  const lab = topLabel(n.labels);
  if (lab?.type === "sanctioned") return lab.name || "OFAC SDN";
  if (lab?.type === "mixer") return lab.source;
  if (lab?.type === "exchange") return lab.name;
  if (lab?.type === "bridge") return lab.name;
  return undefined;
}

function seedLabelText(input: TraceInput, labels: LabelHit[], ens?: string | null): string {
  if (ens) return ens;
  const lab = topLabel(labels);
  if (lab?.type === "sanctioned") return lab.name || "OFAC-sanctioned wallet";
  if (lab?.type === "mixer") return "Tornado Cash";
  return input.kind === "tx" ? "traced transaction" : "pasted wallet";
}

function countCounterparties(g: ValueGraph): number {
  const s = new Set<string>();
  for (const e of g.edges.values()) {
    if (e.from === g.seed) s.add(e.to);
    if (e.to === g.seed) s.add(e.from);
  }
  // also count distinct addresses overall for a meaningful number on deep graphs
  return Math.max(s.size, g.nodes.size - 1);
}

function countBenign(g: ValueGraph): number {
  let n = 0;
  for (const node of g.nodes.values())
    if (node.labels.some((l) => l.type === "exchange")) n++;
  return n;
}

function hasMixerOnPath(g: ValueGraph): boolean {
  return [...g.nodes.values()].some(
    (n) => n.labels.some((l) => l.type === "mixer") && (n.taintedIn > 0n || n.address === g.seed)
  );
}

function maxBlock(g: ValueGraph): number {
  let m = 0;
  for (const e of g.edges.values()) m = Math.max(m, e.lastBlock);
  return m;
}

function uniq<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

// ---- deterministic case file (engine-authored fallback prose) --------------
function buildCaseFile(args: {
  input: TraceInput;
  g: ValueGraph;
  kind: VerdictKind;
  sink: { address: string | null; label: LabelHit | null };
  counters: TraceCounters;
  clusterConfidence: number;
  entityMembers: number;
  benignSetAside: number;
  seedEns?: string;
}): CaseFile {
  const { kind, counters, sink, clusterConfidence, entityMembers, benignSetAside, g } = args;
  const tx = counters.txIngested.toLocaleString("en-US");
  const sinkAddr = sink.address || "";
  const sinkLab = sink.label;
  const prov = sinkAddr ? SDN_PROVENANCE[lc(sinkAddr)] : undefined;
  const seedLabels = g.nodes.get(g.seed)?.labels ?? [];
  const seedSanctioned = seedLabels.some((l) => l.type === "sanctioned");
  const seedMixer = seedLabels.some((l) => l.type === "mixer");
  const hopStr = (n: number) => `${n} hop${n === 1 ? "" : "s"}`;
  const pctv = counters.outflowTaintedPct;
  // a low-% mixer touch on an otherwise-unlabeled wallet is NOT an accusation
  const minorMixer = kind === "mixer" && sinkAddr !== g.seed && !seedSanctioned && !seedMixer && pctv < 6;

  let headline = "";
  const paragraphs: string[] = [];
  let whereCertaintyEnds: string | undefined;
  let tag = "—";

  if (kind === "sanctioned") {
    tag = "OFAC SDN";
    if (sinkAddr === g.seed) {
      headline = `This wallet is a U.S. Treasury–sanctioned ${sinkLab?.name || "address"}.`;
    } else if (seedSanctioned) {
      headline = `This wallet is OFAC-sanctioned — and ${pctv}% of its traced outflow reaches a second sanctioned ${sinkLab?.name || "Lazarus"} address in ${hopStr(counters.hopsToSink)}.`;
    } else {
      headline = `${pctv}% of the outflow reaches a U.S. Treasury–sanctioned ${sinkLab?.name || "Lazarus"} address in ${hopStr(counters.hopsToSink)}.`;
    }
    paragraphs.push(
      `Stain ingested ${tx} transactions from this thread and propagated haircut taint across the directed value graph. ${
        entityMembers >= 2
          ? `A ${entityMembers}-address co-spend cluster collapsed to one actor (confidence ${clusterConfidence.toFixed(
              2
            )}); `
          : ""
      }${benignSetAside} benign exchange deposit${benignSetAside === 1 ? " was" : "s were"} recognised and set aside.`
    );
    paragraphs.push(
      `${sinkAddr === g.seed ? "This address is" : `The trail terminates at ${truncAddr(sinkAddr)}, which is`} listed on the U.S. Treasury OFAC SDN list${
        prov ? ` as a ${prov.program} address${prov.sdnAddedDate ? `, designated ${prov.sdnAddedDate}` : ""}` : ""
      } — pulled live from the SDN feed, not hard-coded.`
    );
    whereCertaintyEnds =
      "Heuristic, not omniscient — every inference carries a confidence. A taint path is evidence to investigate, not a conviction. You can catch us being wrong: every hop links to Etherscan.";
  } else if (kind === "mixer") {
    if (minorMixer) {
      tag = "MOSTLY CLEAN";
      headline = `Largely clean — a small share (${pctv}%) of this wallet's traced outflow once entered Tornado Cash.`;
      paragraphs.push(
        `Stain ingested ${tx} transactions and found no path to a sanctioned address. A minor ${pctv}% of outflow reached a Tornado Cash mixer; the remainder is ordinary on-chain activity. Stain reports the touch without calling it laundering — that's your call to investigate.`
      );
      whereCertaintyEnds = "A mixer touch is a lead, not a verdict — and downstream of a mixer is unverifiable by design.";
    } else {
      tag = "MIXER";
      headline =
        sinkAddr === g.seed
          ? `This is a Tornado Cash mixer contract — value commingles here.`
          : `${pctv}% of the traced outflow runs ${hopStr(counters.hopsToSink)} into a Tornado Cash mixer.`;
      paragraphs.push(
        `Stain ingested ${tx} transactions and followed haircut taint to a mixer contract${sinkLab?.note ? ` (${sinkLab.note})` : ""}.`
      );
      paragraphs.push(
        `Inside a high-anonymity-set mixer the value is genuinely commingled. Downstream attribution is unverifiable, so Stain stops here rather than inventing an exit it cannot prove.`
      );
      whereCertaintyEnds = "Trail enters a mixer · downstream attribution unverifiable.";
    }
  } else if (kind === "exchange") {
    tag = "EXCHANGE";
    headline = `${pctv}% of the traced outflow reaches ${sinkLab?.name || "a known exchange"} in ${hopStr(counters.hopsToSink)}.`;
    paragraphs.push(
      `Stain ingested ${tx} transactions and traced haircut taint to a known exchange deposit address (${sinkLab?.name}). This is the off-ramp where on-chain attribution ends and the exchange's KYC records begin.`
    );
    whereCertaintyEnds = "Funds reach a custodial exchange — identity lives behind the exchange's records, not on-chain.";
  } else if (kind === "clean") {
    tag = "CLEAN";
    headline = `This wallet is clean — no tainted inflow found.`;
    paragraphs.push(
      `Stain ingested ${tx} transactions from this thread and found no path from a sanctioned origin or mixer. Stain says so plainly — it does not cry wolf to look impressive.`
    );
    whereCertaintyEnds = "0% tainted · nothing to report.";
  } else {
    tag = "PROPAGATING";
    headline = `${tx} transactions collapse to ${counters.entities.toLocaleString("en-US")} entities — the fan-out runs past the traced depth.`;
    paragraphs.push(
      `Stain ingested ${tx} transactions across ${counters.counterparties.toLocaleString(
        "en-US"
      )} counterparties and clustered ${counters.addresses.toLocaleString(
        "en-US"
      )} addresses into ${counters.entities.toLocaleString("en-US")} entities — the messy ball of yarn pulled into actors.`
    );
    paragraphs.push(
      `The tainted thread keeps splitting beyond the traced depth; no sanctioned, mixer or exchange terminus was reached yet. Raise the trace depth in Settings to follow the peel chain to its exit — Stain won't invent one.`
    );
    whereCertaintyEnds = "No labeled sink reached at this depth — widen the trace to continue. Stain shows what it can prove, not what it can't.";
  }

  return {
    kind,
    headline,
    verdictLine: { taintedPct: counters.outflowTaintedPct, hops: counters.hopsToSink, tag },
    paragraphs,
    whereCertaintyEnds,
    clusterConfidence,
    sink:
      sink.address && sink.label
        ? { address: sink.address, label: sink.label, ensName: g.nodes.get(sink.address)?.ens }
        : undefined,
  };
}

export function fallbackPlan(input: TraceInput): CoordinationPlan {
  return {
    available: false,
    model: "asi1",
    sessionId: `stain-${input.address.slice(2, 10)}`,
    steps: [
      { n: 1, agent: "Chain-Reader", action: "pull txlist + internal + tokentx" },
      { n: 2, agent: "Cluster", action: "co-spend + deposit-reuse + change-address" },
      { n: 3, agent: "Label", action: "OFAC / mixer / exchange" },
      { n: 4, agent: "Bridge", action: "cross-chain · best-effort" },
    ],
    agents: [
      { role: "Chain-Reader", agentId: "chain-reader", status: "active" },
      { role: "Cluster", agentId: "cluster", status: "active" },
      { role: "Label", agentId: "label", status: "active" },
      { role: "Bridge", agentId: "bridge", status: "best-effort" },
    ],
    toolCalls: 0,
    note: "Set ASI_ONE_API_KEY to activate live ASI:ONE coordination.",
  };
}
