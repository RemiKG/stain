// Label + ground truth — the part the author cannot fake.
//
// OFAC membership is fetched LIVE from the public Treasury crypto-address feed
// (0xB10C nightly mirror, served over a CDN with a raw-GitHub fallback). It is
// NEVER hard-coded — labels are whatever the live list says today. Mixer /
// exchange / bridge recognition uses the public constants in constants.ts.

import type { Address, LabelHit } from "./types";
import { lc } from "./format";
import {
  TORNADO_CASH,
  OTHER_MIXERS,
  TORNADO_NOTE,
  EXCHANGES,
  BRIDGES,
  SDN_PROVENANCE,
} from "./constants";

export interface OfacFeed {
  set: Set<string>;
  count: number;
  syncedAt: string; // ISO or "unavailable"
  source: string;
  live: boolean;
}

const OFAC_SOURCES = [
  "https://cdn.jsdelivr.net/gh/0xB10C/ofac-sanctioned-digital-currency-addresses@lists/sanctioned_addresses_ETH.txt",
  "https://raw.githubusercontent.com/0xB10C/ofac-sanctioned-digital-currency-addresses/lists/sanctioned_addresses_ETH.txt",
];

const OFAC_TTL_MS = 6 * 60 * 60 * 1000;
let _feed: OfacFeed | null = null;
let _at = 0;

export async function loadOfac(): Promise<OfacFeed> {
  if (_feed && Date.now() - _at < OFAC_TTL_MS) return _feed;
  for (const url of OFAC_SOURCES) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 9000);
      const res = await fetch(url, {
        signal: ctrl.signal,
        // let the platform data cache hold it ~6h between cold invocations
        next: { revalidate: 21600 },
        headers: { "User-Agent": "Stain-Forensics/1.0" },
      } as RequestInit);
      clearTimeout(t);
      if (!res.ok) continue;
      const text = await res.text();
      const set = new Set<string>();
      for (const line of text.split(/\r?\n/)) {
        const a = line.trim().toLowerCase();
        if (/^0x[0-9a-f]{40}$/.test(a)) set.add(a);
      }
      if (set.size > 0) {
        _feed = {
          set,
          count: set.size,
          syncedAt: new Date().toISOString(),
          source: "OFAC SDN · 0xB10C mirror (00:00 UTC)",
          live: true,
        };
        _at = Date.now();
        return _feed;
      }
    } catch {
      /* try next source */
    }
  }
  if (_feed) return _feed; // stale-but-present beats nothing
  _feed = {
    set: new Set(),
    count: 0,
    syncedAt: "unavailable",
    source: "OFAC feed (temporarily unreachable)",
    live: false,
  };
  return _feed;
}

// Synchronous classification against an already-loaded feed + public constants.
export function classify(address: string, ofac: OfacFeed): LabelHit[] {
  const a = lc(address);
  const hits: LabelHit[] = [];

  if (ofac.set.has(a)) {
    const prov = SDN_PROVENANCE[a];
    hits.push({
      type: "sanctioned",
      source: "OFAC SDN (live feed)",
      name: prov?.name,
      sdnAddedDate: prov?.sdnAddedDate,
      program: prov?.program,
      note: prov?.note,
    });
  }
  if (TORNADO_CASH.has(a)) {
    hits.push({ type: "mixer", source: "Tornado Cash", note: TORNADO_NOTE, delisted: true });
  } else if (OTHER_MIXERS.has(a)) {
    hits.push({ type: "mixer", source: "Mixer contract" });
  }
  if (EXCHANGES[a]) {
    hits.push({ type: "exchange", source: "Exchange deposit", name: EXCHANGES[a] });
  }
  if (BRIDGES[a]) {
    hits.push({ type: "bridge", source: "Cross-chain bridge", name: BRIDGES[a] });
  }
  return hits;
}

// priority for choosing the "most significant" label on a node
export function labelRank(hit: LabelHit): number {
  switch (hit.type) {
    case "sanctioned":
      return 5;
    case "mixer":
      return 4;
    case "bridge":
      return 3;
    case "exchange":
      return 2;
    default:
      return 1;
  }
}

export function topLabel(hits: LabelHit[]): LabelHit | undefined {
  if (!hits.length) return undefined;
  return [...hits].sort((x, y) => labelRank(y) - labelRank(x))[0];
}

export function isSink(hits: LabelHit[]): boolean {
  return hits.some((h) => h.type === "sanctioned" || h.type === "mixer");
}
export function isExchange(hits: LabelHit[]): boolean {
  return hits.some((h) => h.type === "exchange");
}
