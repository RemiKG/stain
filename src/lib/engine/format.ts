// Pure formatting helpers. No external state.

export function lc(a: string): string {
  return (a || "").toLowerCase();
}

export function isAddress(s: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(s.trim());
}

export function isTxHash(s: string): boolean {
  return /^0x[0-9a-fA-F]{64}$/.test(s.trim());
}

export function isEns(s: string): boolean {
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*\.eth$/i.test(s.trim());
}

// wei (bigint) -> ETH (number). Safe for display sizes.
export function weiToEth(wei: bigint): number {
  // keep 6 decimals of precision via integer math, then to float
  const whole = wei / 1_000_000_000_000n; // 1e12
  return Number(whole) / 1_000_000; // => ETH with 6dp
}

export function fmtEth(wei: bigint): string {
  const eth = weiToEth(wei);
  if (eth === 0) return "0 ETH";
  if (eth >= 1000) return `${Math.round(eth).toLocaleString("en-US")} ETH`;
  if (eth >= 1) return `${eth.toLocaleString("en-US", { maximumFractionDigits: 2 })} ETH`;
  return `${eth.toLocaleString("en-US", { maximumFractionDigits: 4 })} ETH`;
}

export function fmtUsd(n: number): string {
  if (!isFinite(n) || n === 0) return "$0";
  const abs = Math.abs(n);
  if (abs >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

export function fmtUsdFull(n: number): string {
  if (!isFinite(n)) return "$0";
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export function truncAddr(a: string, head = 6, tail = 4): string {
  if (!a) return "";
  if (a.length <= head + tail + 2) return a;
  return `${a.slice(0, head)}…${a.slice(-tail)}`;
}

export function truncHash(h: string, head = 6, tail = 4): string {
  return truncAddr(h, head, tail);
}

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function fmtCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(n);
}

export function pct(n: number): string {
  return `${Math.round(n)}%`;
}

export function fmtBlock(b: number): string {
  return b ? b.toLocaleString("en-US") : "—";
}

export function fmtTime(unix: number): string {
  if (!unix) return "—";
  const d = new Date(unix * 1000);
  // YYYY-MM-DD HH:MM UTC
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(
    d.getUTCHours()
  )}:${p(d.getUTCMinutes())} UTC`;
}
