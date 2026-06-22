// Chain-Reader — pulls & normalises live transactions.
//
// PRIMARY source is KEYLESS: Blockscout's Etherscan-compatible REST API, so a
// stranger gets a real live trace with NO key beyond ASI:ONE. If an optional
// ETHERSCAN_API_KEY is provided, Stain prefers Etherscan V2 (same response
// shape, higher limits). Public JSON-RPC (via viem) backs ENS + tx-by-hash.

import { createPublicClient, http, fallback, type PublicClient } from "viem";
import { mainnet } from "viem/chains";
import { normalize } from "viem/ens";
import type { Transfer, Address } from "./types";
import { lc } from "./format";

const BLOCKSCOUT =
  process.env.BLOCKSCOUT_BASE_URL?.replace(/\/$/, "") || "https://eth.blockscout.com";
const ETHERSCAN_KEY = process.env.ETHERSCAN_API_KEY || "";
const RPC_URLS = (
  process.env.ETH_RPC_URLS ||
  "https://ethereum-rpc.publicnode.com,https://eth.llamarpc.com,https://cloudflare-eth.com"
)
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export const dataSourceName = ETHERSCAN_KEY ? "Etherscan V2" : "Blockscout (keyless)";

let _client: PublicClient | null = null;
export function rpc(): PublicClient {
  if (!_client) {
    _client = createPublicClient({
      chain: mainnet,
      transport: fallback(RPC_URLS.map((u) => http(u, { timeout: 12_000 }))),
    });
  }
  return _client;
}

// ---- low level fetch with timeout + one retry ------------------------------
async function getJson(url: string, timeoutMs = 15_000): Promise<any> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        headers: { "User-Agent": "Stain-Forensics/1.0 (+on-chain tracer)" },
      });
      clearTimeout(t);
      if (!res.ok) {
        if (attempt === 0 && (res.status === 429 || res.status >= 500)) {
          await sleep(450);
          continue;
        }
        throw new Error(`HTTP ${res.status}`);
      }
      return await res.json();
    } catch (e) {
      clearTimeout(t);
      if (attempt === 0) {
        await sleep(400);
        continue;
      }
      throw e;
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// build an Etherscan-compatible endpoint (Blockscout keyless OR Etherscan V2)
function apiUrl(params: Record<string, string | number>): string {
  const q = new URLSearchParams();
  for (const k in params) q.set(k, String(params[k]));
  if (ETHERSCAN_KEY) {
    q.set("chainid", "1");
    q.set("apikey", ETHERSCAN_KEY);
    return `https://api.etherscan.io/v2/api?${q.toString()}`;
  }
  return `${BLOCKSCOUT}/api?${q.toString()}`;
}

// ---- paginated account fetch -----------------------------------------------
async function fetchAction(
  action: "txlist" | "txlistinternal" | "tokentx",
  address: string,
  cap: number
): Promise<any[]> {
  const out: any[] = [];
  const pageSize = Math.min(cap, 1000);
  for (let page = 1; out.length < cap && page <= 6; page++) {
    let data: any;
    try {
      data = await getJson(
        apiUrl({
          module: "account",
          action,
          address,
          page,
          offset: pageSize,
          sort: "asc",
          startblock: 0,
          endblock: 99999999,
        })
      );
    } catch {
      break;
    }
    const result = Array.isArray(data?.result) ? data.result : [];
    out.push(...result);
    if (result.length < pageSize) break; // last page
  }
  return out.slice(0, cap);
}

function toBig(s: any): bigint {
  try {
    return BigInt(String(s ?? "0").split(".")[0] || "0");
  } catch {
    return 0n;
  }
}

function normalizeNormal(rows: any[]): Transfer[] {
  return rows.map((r) => ({
    hash: r.hash,
    from: lc(r.from),
    to: lc(r.to || ""),
    value: toBig(r.value),
    asset: "ETH",
    decimals: 18,
    blockNumber: Number(r.blockNumber),
    timeStamp: Number(r.timeStamp),
    kind: "normal" as const,
    isError: r.isError === "1" || r.txreceipt_status === "0",
  }));
}
function normalizeInternal(rows: any[]): Transfer[] {
  return rows.map((r) => ({
    hash: r.hash || r.transactionHash,
    from: lc(r.from),
