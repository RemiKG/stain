// The directed value graph: nodes = addresses, edges = aggregated ETH transfers.
// Built from real, normalized transfers. Clustering and taint operate on this.

import type { Transfer, LabelHit } from "./types";

export interface VNode {
  address: string;
  hop: number; // BFS depth from seed (Infinity until reached)
  fetched: boolean; // did we pull this address's own txs?
  terminal: boolean; // a labeled sink / exchange we don't expand past
  totalIn: bigint; // ETH received across all known edges
  totalOut: bigint; // ETH sent across all known edges
  taintedIn: bigint; // tainted ETH received (haircut result)
  labels: LabelHit[];
  ens?: string;
  entityId?: string; // cluster membership
  firstSeen: number; // earliest ts involving this node
  lastSeen: number;
}

export interface VEdge {
  from: string;
  to: string;
  value: bigint; // summed ETH value
  tainted: bigint; // tainted portion (haircut result)
  txs: { hash: string; value: bigint; block: number; ts: number }[];
  firstBlock: number;
  lastBlock: number;
  count: number;
}

export class ValueGraph {
  nodes = new Map<string, VNode>();
  edges = new Map<string, VEdge>();
  seed = "";
  txHashes = new Set<string>(); // distinct tx hashes seen (for "tx ingested")
  ingested = 0; // raw transfer count ingested (incl. tokens)
  private seenEth = new Set<string>(); // distinct ETH transfers already booked to an edge

  ensureNode(addr: string): VNode {
    let n = this.nodes.get(addr);
    if (!n) {
      n = {
        address: addr,
        hop: Infinity,
        fetched: false,
        terminal: false,
        totalIn: 0n,
        totalOut: 0n,
        taintedIn: 0n,
        labels: [],
        firstSeen: 0,
        lastSeen: 0,
      };
      this.nodes.set(addr, n);
    }
    return n;
  }

  // add an ETH-valued transfer as a directed edge (ignores zero-value / errors / self)
  addEth(t: Transfer): void {
    if (t.isError) return;
    if (!t.from || !t.to) return;
    if (t.from === t.to) return;
    if (t.value <= 0n) return;
    // The same on-chain transfer surfaces in BOTH endpoints' fetches during BFS
    // (once as the sender's outflow, once as the recipient's inflow). Book each
    // distinct transfer to its edge exactly once so values aren't double-counted.
    const id = `${t.hash}|${t.from}|${t.to}|${t.value}`;
    if (this.seenEth.has(id)) return;
    this.seenEth.add(id);
    const a = this.ensureNode(t.from);
    const b = this.ensureNode(t.to);
    a.totalOut += t.value;
    b.totalIn += t.value;
    this.touchTime(a, t.timeStamp);
    this.touchTime(b, t.timeStamp);

    const key = `${t.from}->${t.to}`;
    let e = this.edges.get(key);
    if (!e) {
      e = {
        from: t.from,
        to: t.to,
        value: 0n,
        tainted: 0n,
        txs: [],
        firstBlock: t.blockNumber,
        lastBlock: t.blockNumber,
        count: 0,
      };
      this.edges.set(key, e);
    }
    e.value += t.value;
    e.count += 1;
    if (e.txs.length < 12)
      e.txs.push({ hash: t.hash, value: t.value, block: t.blockNumber, ts: t.timeStamp });
    e.firstBlock = Math.min(e.firstBlock, t.blockNumber);
    e.lastBlock = Math.max(e.lastBlock, t.blockNumber);
  }

  private touchTime(n: VNode, ts: number) {
    if (!ts) return;
    n.firstSeen = n.firstSeen ? Math.min(n.firstSeen, ts) : ts;
    n.lastSeen = Math.max(n.lastSeen, ts);
  }

  // ingest a full address fetch (counts everything; edges only from ETH movements)
  ingestTransfers(transfers: Transfer[]): void {
    for (const t of transfers) {
      this.ingested += 1;
      if (t.hash) this.txHashes.add(t.hash);
      if (t.asset === "ETH" && (t.kind === "normal" || t.kind === "internal")) {
        this.addEth(t);
      }
    }
  }

  outEdges(addr: string): VEdge[] {
    const out: VEdge[] = [];
    for (const e of this.edges.values()) if (e.from === addr) out.push(e);
    return out;
  }
  inEdges(addr: string): VEdge[] {
    const out: VEdge[] = [];
    for (const e of this.edges.values()) if (e.to === addr) out.push(e);
    return out;
  }
  edge(from: string, to: string): VEdge | undefined {
    return this.edges.get(`${from}->${to}`);
  }
}

export function sum(arr: bigint[]): bigint {
  let s = 0n;
  for (const x of arr) s += x;
  return s;
}

// ratio of two bigints as a float in [0,1]
export function ratio(num: bigint, den: bigint): number {
  if (den <= 0n) return 0;
  // scale for precision
  const scaled = (num * 1_000_000n) / den;
  return Math.min(1, Number(scaled) / 1_000_000);
}
