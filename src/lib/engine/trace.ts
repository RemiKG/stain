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
