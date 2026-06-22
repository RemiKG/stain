// Stain forensic engine — shared types.
// The engine is the deterministic, un-fakeable core: real transactions in,
// a directed value graph + haircut taint + clustering + ground-truth labels out.

export type Address = string; // always lowercased 0x... when used as a key

export type SeedKind = "address" | "tx" | "ens";

export interface TraceInput {
  raw: string; // exactly what the user pasted
  kind: SeedKind;
  address: Address; // resolved seed address (lowercased)
  ens?: string; // resolved ENS name if any
  txHash?: string; // present when kind === 'tx'
  chainId: number;
}

export interface TraceOptions {
  depth: number; // bounded BFS hops
  maxFetch: number; // total addresses to pull txns for
  maxNormalSeed: number; // ingest cap for the seed
  maxNormalNode: number; // ingest cap per counterparty
  topKPerNode: number; // how many outflows to follow per node
  direction: "out" | "in" | "both";
  confFloor: number; // merge confidence floor
  coSpend: boolean;
  depositReuse: boolean;
  minTaint: number; // min taint fraction to keep following
  dustThreshold: number; // ignore flows below this share of seed outflow
  taintModel: "haircut" | "poison" | "fifo";
}

// A single normalized value movement pulled from the chain.
export interface Transfer {
  hash: string;
  from: Address;
  to: Address; // "" for contract creation
  value: bigint; // wei for ETH, base units for tokens
  asset: string; // "ETH" or token symbol
  decimals: number;
  blockNumber: number;
  timeStamp: number; // unix seconds
  kind: "normal" | "internal" | "token";
  isError: boolean;
}

export type LabelType = "sanctioned" | "mixer" | "exchange" | "bridge" | "contract";

export interface LabelHit {
  type: LabelType;
  source: string; // e.g. "OFAC SDN (live feed)", "Tornado Cash", "Exchange deposit"
  name?: string; // e.g. "Lazarus Group"
  // provenance for the un-fakeable receipt (sanctioned only)
  sdnAddedDate?: string; // e.g. "2022-04-14"
  program?: string; // e.g. "DPRK / Lazarus Group"
  note?: string; // e.g. "formerly sanctioned · delisted 2025-03-21"
  delisted?: boolean;
}

// A node in the value graph (one address or, after clustering, an entity head).
export interface GraphNode {
  address: Address;
  hop: number; // BFS depth from the seed (0 = seed)
  isSeed: boolean;
  totalIn: bigint; // total ETH value received (within the traced subgraph)
  totalOut: bigint; // total ETH value sent
  taintedIn: bigint; // tainted ETH value received (haircut)
  ensName?: string;
  labels: LabelHit[];
  entityId?: string; // cluster membership
  fetched: boolean; // did we pull this address's own transactions?
}

export interface GraphEdge {
  from: Address;
  to: Address;
  value: bigint; // summed ETH value across the txs on this edge
  tainted: bigint; // tainted portion (haircut)
  txs: string[]; // tx hashes (real, clickable on Etherscan)
  firstBlock: number;
  lastBlock: number;
  count: number;
}

export interface Entity {
  id: string;
  members: Address[];
  head: Address; // representative address
  confidence: number; // 0..1 merge confidence
  method: string; // which heuristic merged them
  label?: string; // e.g. "9 addresses → 1 entity"
  tainted: boolean;
}

// One hop on the verdict trail (a real, clickable on-chain step).
export interface TrailHop {
  index: number;
  from: Address;
  to: Address;
  fromLabel?: string;
  toLabel?: string;
  value: string; // wei, decimal string (JSON-safe)
  valueEth: number;
  valueUsd: number;
  taintedPct: number; // 0..100
  block: number;
  timeStamp: number;
  txHash: string; // the representative tx for this hop (clickable)
  isTerminal: boolean;
  sinkLabel?: LabelHit;
}

export type VerdictKind =
  | "sanctioned" // terminal sink is OFAC-sanctioned (the money shot)
  | "mixer" // trail enters a mixer; downstream unverifiable
  | "exchange" // funds cash out at a known exchange
  | "clean" // no tainted inflow found
  | "unresolved"; // tainted but no labeled terminus within depth

export interface TraceCounters {
