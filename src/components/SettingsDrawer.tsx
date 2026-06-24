"use client";
import type { Settings } from "@/lib/settings";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import type { TraceResult } from "@/lib/engine/types";
import { ETHERSCAN_TX } from "@/lib/engine/constants";

function Tog({ on, onClick, haz }: { on: boolean; onClick?: () => void; haz?: boolean }) {
  return (
    <button className={`tog ${haz ? "haz" : ""} ${on ? "on" : ""}`} onClick={onClick} aria-pressed={on}>
      <i />
    </button>
  );
}
function Chips<T extends string>({ value, opts, onPick }: { value: T; opts: [T, string][]; onPick: (v: T) => void }) {
  return (
    <span className="segchips">
      {opts.map(([v, label]) => (
        <span key={v} className={v === value ? "on" : ""} onClick={() => onPick(v)} role="button">
          {label}
        </span>
      ))}
    </span>
  );
}

function download(name: string, mime: string, content: string) {
  const blob = new Blob([content], { type: mime });
  const u = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}

export default function SettingsDrawer({
  s,
  set,
  asiLive,
  asiModel,
  dataSource,
  ofac,
  result,
  onClose,
}: {
  s: Settings;
  set: (patch: Partial<Settings>) => void;
  asiLive: boolean;
  asiModel: string;
  dataSource: string;
  ofac: { count: number; source: string; syncedAt: string; live: boolean } | null;
  result: TraceResult | null;
  onClose: () => void;
}) {
  const slug = result ? result.input.address.slice(0, 10) : "stain";

  const exportJSON = () => result && download(`stain-${slug}.json`, "application/json", JSON.stringify(result, null, 2));
  const exportCSV = () => {
    if (!result) return;
    const head = ["hop", "from", "to", "eth", "usd", "tainted_pct", "block", "tx_hash", "etherscan"];
    const rows = result.trail.map((h) => [
      h.index,
      h.from,
      h.to,
      h.valueEth,
      Math.round(h.valueUsd),
      h.taintedPct,
      h.block,
      h.txHash,
      h.txHash ? ETHERSCAN_TX(h.txHash) : "",
    ]);
    const csv = [head, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    download(`stain-${slug}.csv`, "text/csv", csv);
  };

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label="Settings">
        <div className="drawer-h">
          <div className="dt">
            <span style={{ letterSpacing: ".12em" }}>SETTINGS</span> <b>power user</b>
          </div>
          <button className="x" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="drawer-b">
          <div className="set-head">
            <h1>The depth is yours.</h1>
            <div className="sub">Few controls on the surface — every dial of the engine underneath. Defaults are tuned for a forensic analyst.</div>
          </div>

          <div className="settings-grid">
            {/* TRACE */}
            <div className="seg">
              <div className="seg-h">◇ Trace</div>
              <div className="seg-sub">how far and which way the thread is pulled</div>
              <div className="ctl">
                <span className="lab">
                  Trace depth <small>bounded BFS, hops</small>
                </span>
                <span className="slider">
                  <input type="range" min={1} max={8} step={1} value={s.depth} onChange={(e) => set({ depth: +e.target.value })} />
                  <span className="num">{s.depth}</span>
                </span>
              </div>
              <div className="ctl">
                <span className="lab">Follow direction</span>
                <Chips
                  value={s.direction}
                  opts={[
                    ["out", "Outflow"],
                    ["in", "Inflow"],
                    ["both", "Both"],
                  ]}
                  onPick={(v) => set({ direction: v })}
                />
              </div>
            </div>

            {/* TAINT */}
            <div className="seg">
              <div className="seg-h">◇ Taint model</div>
              <div className="seg-sub">how dirtiness is shared through a transaction</div>
              <div className="ctl">
                <span className="lab">Accounting method</span>
                <Chips
                  value={s.taintModel}
                  opts={[
                    ["haircut", "Haircut"],
                    ["poison", "Poison"],
                    ["fifo", "FIFO"],
                  ]}
                  onPick={(v) => set({ taintModel: v })}
                />
              </div>
            </div>

            {/* CLUSTERING */}
            <div className="seg">
              <div className="seg-h">◇ Clustering</div>
              <div className="seg-sub">which addresses are secretly one hand</div>
              <div className="ctl">
                <span className="lab">
                  Common-input-ownership <small>co-spend</small>
                </span>
                <Tog on={s.coSpend} onClick={() => set({ coSpend: !s.coSpend })} />
              </div>
              <div className="ctl">
                <span className="lab">Deposit-reuse + change-address</span>
                <Tog on={s.depositReuse} onClick={() => set({ depositReuse: !s.depositReuse })} />
              </div>
              <div className="ctl">
                <span className="lab">Merge confidence floor</span>
                <span className="slider">
                  <input
                    type="range"
                    min={0.5}
                    max={0.95}
                    step={0.01}
                    value={s.confFloor}
                    onChange={(e) => set({ confFloor: +e.target.value })}
                  />
                  <span className="num">{s.confFloor.toFixed(2)}</span>
                </span>
              </div>
            </div>

            {/* AGENT */}
            <div className="seg">
              <div className="seg-h">◇ Agent · ASI:ONE</div>
              <div className="seg-sub">the planner that turns graph facts into a case</div>
              <div className="ctl">
                <span className="lab">
                  Model <small>asi1-ultra is tier-gated → falls back to asi1</small>
                </span>
                <Chips
                  value={s.model}
                  opts={[
                    ["asi1-ultra", "ultra"],
                    ["asi1", "asi1"],
                    ["asi1-mini", "mini"],
                  ]}
                  onPick={(v) => set({ model: v })}
                />
              </div>
              <div className="ctl">
                <span className="lab">Show coordination plan</span>
                <Tog on={s.showPlan} onClick={() => set({ showPlan: !s.showPlan })} />
              </div>
            </div>

            {/* LABELS */}
            <div className="seg">
              <div className="seg-h">◇ Labels &amp; ground truth</div>
              <div className="seg-sub">the records the author cannot fake</div>
              <div className="ctl">
                <span className="lab">OFAC SDN sanctions</span>
                <Tog on haz />
              </div>
              <div className="ctl">
                <span className="lab">
                  Mixer contracts <small>Tornado Cash pools</small>
                </span>
                <Tog on />
              </div>
              <div className="ctl">
                <span className="lab">Exchange clusters + ENS</span>
                <Tog on />
              </div>
              {ofac && (
                <div className="feedline">
                  ● {ofac.live ? "OFAC feed synced" : "OFAC feed"} · {ofac.source} · {ofac.count.toLocaleString("en-US")} addresses
                </div>
              )}
            </div>

            {/* CHAIN */}
            <div className="seg">
              <div className="seg-h">◇ Chain</div>
              <div className="seg-sub">which ledger to read</div>
              <div className="ctl">
                <span className="lab">Network</span>
                <span className="val">Ethereum · chainid 1</span>
              </div>
              <div className="ctl">
                <span className="lab">Source</span>
                <span className="val">{dataSource}</span>
              </div>
              <div className="note">
                Primary data is keyless (Blockscout public REST + public JSON-RPC). An optional Etherscan key is used only as
                an enhancement — the trace works fully without it.
              </div>
            </div>

            {/* KEYS + EXPORT */}
            <div className="seg">
              <div className="seg-h">◇ Keys &amp; export</div>
              <div className="seg-sub">your engine, your records</div>
              <div className="ctl">
                <span className="lab">ASI:ONE</span>
                <span className="keyfield" style={{ minWidth: 150 }}>
                  {asiLive ? (
                    <>
                      {asiModel} <span className="ok">✓ live</span>
                    </>
                  ) : (
                    <span className="miss">set ASI_ONE_API_KEY</span>
                  )}
                </span>
              </div>
              <div className="ctl">
                <span className="lab">Export case file</span>
                <span style={{ display: "inline-flex", gap: 8 }}>
                  <button className="sel" onClick={exportJSON} disabled={!result}>
                    JSON
                  </button>
                  <button className="sel" onClick={exportCSV} disabled={!result}>
                    CSV
                  </button>
                  <button className="sel" onClick={() => window.print()} disabled={!result}>
                    PDF
                  </button>
                </span>
              </div>
              <div className="ctl">
                <span className="lab">Reset to defaults</span>
                <button className="sel" onClick={() => set({ ...DEFAULT_SETTINGS })}>
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
