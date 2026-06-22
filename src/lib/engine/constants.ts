// Public, author-uncontrollable label constants.
// These are well-documented public addresses (mixer contracts, exchange hot
// wallets, bridges) used to recognise sinks. Membership in OFAC is fetched LIVE
// (see labels.ts); these constants only cover mixers/exchanges/bridges + provide
// human-readable provenance for already-public sanctioned addresses.

export const ETHERSCAN_TX = (hash: string) => `https://etherscan.io/tx/${hash}`;
export const ETHERSCAN_ADDR = (a: string) => `https://etherscan.io/address/${a}`;
export const OFAC_SEARCH = "https://sanctionssearch.ofac.treas.gov";

const lc = (s: string) => s.toLowerCase();
const set = (arr: string[]) => new Set(arr.map(lc));

// --- Tornado Cash (mixer) — public contract addresses -----------------------
export const TORNADO_CASH = set([
  "0x722122dF12D4e14e13Ac3b6895a86e84145b6967", // Router / proxy
  "0x8589427373D6D84E98730D7795D8f6f8731FDA16", // Tornado.Cash: Donations / proxy
  "0xd90e2f925DA726b50C4Ed8D0Fb90Ad053324F31b", // Tornado.Cash 0.1 ETH (alt)
  "0x12D66f87A04A9E220743712cE6d9bB1B5616B8Fc", // 0.1 ETH pool
  "0x47CE0C6eD5B0Ce3d3A51fdb1C52DC66a7c3c2936", // 1 ETH pool
  "0x910Cbd523D972eb0a6f4cAe4618aD62622b39DbF", // 10 ETH pool
  "0xA160cdAB225685dA1d56aa342Ad8841c3b53f291", // 100 ETH pool
  "0x07687e702b410Fa43f4cB4Af7FA097918ffD2730", // 0.1 ERC pool
  "0x23773E65ed146A459791799d01336DB287f25334", // 100 DAI etc.
  "0xb541fc07bC7619fD4062A54d96268525cBC6FfEF", // mixer router (legacy)
]);

export const TORNADO_NOTE =
  "formerly OFAC-sanctioned 2022-08-08 · delisted 2025-03-21 (5th Cir.)";

// --- Known mixers (besides Tornado) -----------------------------------------
export const OTHER_MIXERS = set([
  "0x07687e702b410Fa43f4cB4Af7FA097918ffD2730",
  "0x169AD27A470D064DEDE56a2D3ff727986b15D52B", // Tornado old
]);

// --- Major exchange hot/deposit wallets (benign · set aside) ----------------
// Public, widely-tagged. Used to recognise ordinary cash-outs / set-aside flows.
export const EXCHANGES: Record<string, string> = {
  "0x28c6c06298d514db089934071355e5743bf21d60": "Binance",
  "0x21a31ee1afc51d94c2efccaa2092ad1028285549": "Binance",
  "0xdfd5293d8e347dfe59e90efd55b2956a1343963d": "Binance",
  "0x56eddb7aa87536c09ccc2793473599fd21a8b17f": "Binance",
  "0x9696f59e4d72e237be84ffd425dcad154bf96976": "Binance",
  "0x4976a4a02f38326660d17bf34b431dc6e2eb2327": "Binance",
  "0xbe0eb53f46cd790cd13851d5eff43d12404d33e8": "Binance",
  "0xf977814e90da44bfa03b6295a0616a897441acec": "Binance",
  "0x71660c4005ba85c37ccec55d0c4493e66fe775d3": "Coinbase",
  "0x503828976d22510aad0201ac7ec88293211d23da": "Coinbase",
  "0xddfabcdc4d8ffc6d5beaf154f18b778f892a0740": "Coinbase",
  "0x3cd751e6b0078be393132286c442345e5dc49699": "Coinbase",
  "0xeb2629a2734e272bcc07bda959863f316f4bd4cf": "Coinbase",
  "0x2910543af39aba0cd09dbb2d50200b3e800a63d2": "Kraken",
  "0xa83b11093c858c86321fbc4c20fe82cdbd58e09e": "Kraken",
  "0xe853c56864a2ebe4576a807d26fdc4a0ada51919": "Kraken",
  "0x267be1c1d684f78cb4f6a176c4911b741e4ffdc0": "Kraken",
  "0x6cc5f688a315f3dc28a7781717a9a798a59fda7b": "OKX",
  "0x236f9f97e0e62388479bf9e5ba4889e46b0273c3": "OKX",
  "0xa7efae728d2936e78bda97dc267687568dd593f3": "OKX",
  "0x1151314c646ce4e0efd76d1af4760ae66a9fe30f": "Bitfinex",
  "0x77134cbc06cb00b66f4c7e623d5fdbf6777635ec": "Bitfinex",
  "0x46340b20830761efd32832a74d7169b29feb9758": "Crypto.com",
  "0x6262998ced04146fa42253a5c0af90ca02dfd2a3": "Crypto.com",
  "0x0d0707963952f2fba59dd06f2b425ace40b492fe": "Gate.io",
  "0x1c4b70a3968436b9a0a9cf5205c787eb81bb558c": "Gate.io",
  "0xdfd5293d8e347dfe59e90efd55b2956a1343963c": "Huobi",
  "0xab5c66752a9e8167967685f1450532fb96d5d24f": "Huobi",
};

// --- Bridges (cross-chain → best-effort) ------------------------------------
export const BRIDGES: Record<string, string> = {
  "0x3ee18b2214aff97000d974cf647e7c347e8fa585": "Wormhole",
  "0x40ec5b33f54e0e8a33a975908c5ba1c14e5bbbdf": "Polygon (PoS) Bridge",
  "0xa0c68c638235ee32657e8f720a23cec1bfc77c77": "Polygon (Plasma) Bridge",
  "0x8315177ab297ba92a06054ce80a67ed4dbd7ed3a": "Arbitrum Bridge",
  "0x99c9fc46f92e8a1c0dec1b1747d010903e884be1": "Optimism Gateway",
  "0xabea9132b05a70803a4e85094fd0e1800777fbef": "zkSync Bridge",
};

// --- Curated public provenance for already-public sanctioned addresses ------
// MEMBERSHIP is checked live (labels.ts). This map only enriches the receipt
// with the public-record date/program for well-known addresses. Any sanctioned
// address NOT in here still shows the live-membership fact + the OFAC link.
export const SDN_PROVENANCE: Record<
  string,
  { name: string; program: string; sdnAddedDate?: string; note?: string }
> = {
  // Verified provenance for the hero address.
  "0x098b716b8aaf21512996dc57eb0615e2383e2f96": {
    name: "Lazarus Group",
    program: "DPRK / Lazarus Group",
    sdnAddedDate: "2022-04-14",
    note: "Ronin Bridge exploiter",
  },
  // Direct recipient of the Ronin drain — on the live OFAC ETH feed (Lazarus
  // laundering cluster). Date intentionally omitted; live membership is the
  // load-bearing fact and is checkable on sanctionssearch.ofac.treas.gov.
  "0x35fb6f6db4fb05e6a4ce86f2c93691425626d4b1": {
    name: "Lazarus Group",
    program: "DPRK / Lazarus Group",
    note: "Ronin laundering cluster",
  },
  "0xa0e1c89ef1a489c9c7de96311ed5ce5d32c20e4b": {
    name: "Lazarus Group",
    program: "DPRK / Lazarus Group",
  },
  "0x3cffd56b47b7b41c56258d9c7731abadc360e073": {
    name: "Lazarus Group",
    program: "DPRK / Lazarus Group",
  },
  "0x53b6936513e738f44fb50d2b9476730c0ab3bfc1": {
    name: "Lazarus Group",
    program: "DPRK / Lazarus Group",
  },
};

// --- The three famous-thread presets (real, public addresses) ---------------
export interface Preset {
  key: string;
  name: string;
  short: string; // truncated for the chip
  sub: string; // "$1.46B" etc.
  address: string;
  blurb: string;
}
export const PRESETS: Preset[] = [
  {
    key: "bybit",
    name: "Bybit",
    short: "0x47666F…486E2",
    sub: "$1.46B",
    address: "0x47666Fab8bd0Ac7003bce3f5C3585383F09486E2",
    blurb: "$1.46B · Feb 2025 · the messy ball of yarn (401k ETH → ~40-way fan-out)",
  },
  {
    key: "ronin",
    name: "Ronin Bridge",
    short: "0x098B71…2f96",
    sub: "$612M",
    address: "0x098B716B8Aaf21512996dC57EB0615e2383E2f96",
    blurb: "$612M · the clean money shot → a still-OFAC-sanctioned Lazarus address",
  },
  {
    key: "tornado",
    name: "Tornado Cash",
    short: "0x722122…b6967",
    sub: "mixer",
    address: "0x722122dF12D4e14e13Ac3b6895a86e84145b6967",
    blurb: "the mixer / honest-limit case",
  },
];

export const CHAIN = { id: 1, name: "Ethereum", symbol: "ETH" } as const;
