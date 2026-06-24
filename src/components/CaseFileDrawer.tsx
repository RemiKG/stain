"use client";
import type { CaseFile, TrailHop, TraceInput } from "@/lib/engine/types";
import { ETHERSCAN_TX, ETHERSCAN_ADDR, OFAC_SEARCH, SDN_PROVENANCE } from "@/lib/engine/constants";
import { truncAddr, truncHash, fmtUsd, fmtBlock, fmtTime } from "@/lib/engine/format";

function ethStr(n: number): string {
  if (n >= 1000) return `${Math.round(n).toLocaleString("en-US")} ETH`;
  if (n >= 1) return `${n.toLocaleString("en-US", { maximumFractionDigits: 2 })} ETH`;
  return `${n.toLocaleString("en-US", { maximumFractionDigits: 4 })} ETH`;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function highlight(s: string): string {
  return esc(s)
    .replace(/(U\.S\.&nbsp;Treasury|U\.S\. Treasury[–-]sanctioned|OFAC-sanctioned)/gi, "<em>$1</em>")
    .replace(/(Lazarus Group|Lazarus)/g, '<span class="h">$1</span>');
}

export default function CaseFileDrawer({
  caseFile,
  trail,
  input,
  narrating,
  onClose,
}: {
  caseFile: CaseFile;
  trail: TrailHop[];
  input: TraceInput;
  narrating: boolean;
  onClose: () => void;
}) {
  const agent = caseFile.agent;
  const model = agent?.model || "asi1";
  // the H2 verdict is ALWAYS the engine headline (numbers guaranteed correct);
  // the ASI:ONE prose is the written case body below it.
  const headline = caseFile.headline;
  const paragraphs = agent?.available && agent.paragraphs?.length ? agent.paragraphs : caseFile.paragraphs;
  const certainty = (agent?.available && agent.whereCertaintyEnds) || caseFile.whereCertaintyEnds;
  const v = caseFile.verdictLine;
  const sink = caseFile.sink;
  const terminal = trail.find((h) => h.isTerminal) || trail[trail.length - 1];
  const sinkName =
    sink?.address && (SDN_PROVENANCE[sink.address.toLowerCase()] || sink.ensName);
  const drawerTitle = sink
    ? `${input.ens || truncAddr(input.address)} → ${truncAddr(sink.address)}`
    : input.ens || truncAddr(input.address);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer wide" role="dialog" aria-label="Case file">
        <div className="drawer-h">
          <div className="dt">
            <span style={{ letterSpacing: ".12em" }}>CASE FILE</span> <b>{drawerTitle}</b>
          </div>
          <button className="x" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="drawer-b">
          <div className="cf">
            {/* LEFT — the written case */}
            <div className="cf-narr">
              <div className="eyebrow">Verdict · written by {model}</div>
              <h2 dangerouslySetInnerHTML={{ __html: highlight(headline) }} />
              <div className="vline">
                <span className="t">{v.taintedPct}%&nbsp;tainted</span>
                <span className="sep">·</span>
                <span>
                  {v.hops}&nbsp;hop{v.hops === 1 ? "" : "s"}
                </span>
                <span className="sep">·</span>
                <span className={/OFAC|SDN/i.test(v.tag) ? "h" : ""}>{v.tag}</span>
              </div>
              {paragraphs.map((p, i) => (
                <p key={i} dangerouslySetInnerHTML={{ __html: highlight(p) }} />
              ))}
              {narrating && (
                <p style={{ color: "var(--ink-30)", fontFamily: "var(--mono)", fontSize: 12 }}>
                  ● {model} is writing the case file over the live graph facts…
                </p>
              )}
              {agent && !agent.available && agent.note && (
                <p style={{ color: "var(--ink-30)", fontFamily: "var(--mono)", fontSize: 11.5 }}>{agent.note}</p>
              )}
              <div className="cf-foot">
                {certainty} <b>You can catch us being wrong: every hop links to Etherscan.</b>
              </div>
            </div>

            {/* RIGHT — the clickable trail */}
            <div className="cf-trail">
              <div className="th">
                <h3>The trail</h3>
                <span className="sub">every hop is a link you check yourself ↗</span>
              </div>
              <div className="hops">
                {trail.length === 0 && (
                  <p style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--ink-50)" }}>
                    No tainted hop to a labeled sink on this thread.
                  </p>
                )}
                {trail.map((h) =>
                  h.isTerminal ? (
                    <TerminalHop key={h.index} hop={h} caseFile={caseFile} />
                  ) : (
                    <a
                      key={h.index}
                      className="hoprow"
                      href={h.txHash ? ETHERSCAN_TX(h.txHash) : ETHERSCAN_ADDR(h.to)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span className="ix">{String(h.index).padStart(2, "0")}</span>
                      <div>
                        <div className="path">
                          {h.fromLabel || truncAddr(h.from)} <span className="ar">→</span> {h.toLabel || truncAddr(h.to)}
                        </div>
                        <div className="meta">
                          <span>{ethStr(h.valueEth)}</span>
                          <span className="pct">{h.taintedPct}% tainted</span>
                          <span>block {fmtBlock(h.block)}</span>
                        </div>
                      </div>
                      <span className="ev">Etherscan ↗</span>
                    </a>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

function TerminalHop({ hop, caseFile }: { hop: TrailHop; caseFile: CaseFile }) {
  const sink = caseFile.sink;
  const sanctioned = sink?.label.type === "sanctioned";
  const mixer = sink?.label.type === "mixer";
  const exchange = sink?.label.type === "exchange";
  const prov = sink?.address ? SDN_PROVENANCE[sink.address.toLowerCase()] : undefined;
  const verifyUrl = hop.txHash ? ETHERSCAN_TX(hop.txHash) : ETHERSCAN_ADDR(hop.to);

  return (
    <div className="hoprow exp">
      <div className="path" style={{ marginBottom: 8 }}>
        <span className="ix" style={{ color: "var(--hazard-deep)", marginRight: 10 }}>
          {String(hop.index).padStart(2, "0")}
        </span>
        {hop.fromLabel || truncAddr(hop.from)} <span className="ar">→</span>{" "}
        <b style={{ color: sanctioned ? "var(--hazard-deep)" : "var(--taint-crim)" }}>
          {sink ? truncAddr(sink.address) : truncAddr(hop.to)}
        </b>
      </div>
      <div className="kv">
        <span className="k">from</span>
        <span className="v">{truncAddr(hop.from)}</span>
        <span className="k">to</span>
        <span className={`v ${sanctioned ? "h" : "t"}`}>{sink?.address || hop.to}</span>
        <span className="k">value</span>
        <span className="v t">
          {ethStr(hop.valueEth)} · {fmtUsd(hop.valueUsd)} · {hop.taintedPct}% tainted
        </span>
        <span className="k">block</span>
        <span className="v">
          {fmtBlock(hop.block)}
          {hop.timeStamp ? ` · ${fmtTime(hop.timeStamp)}` : ""}
        </span>
        {hop.txHash && (
          <>
            <span className="k">tx hash</span>
            <span className="v">{truncHash(hop.txHash, 10, 8)}</span>
          </>
        )}
      </div>
      <a className="verifybtn" href={verifyUrl} target="_blank" rel="noreferrer">
        Verify this transaction on Etherscan ↗
      </a>
      {sanctioned && (
        <div className="prov">
          <b>Label source · OFAC SDN.</b> Matched on the U.S. Treasury SDN list
          {prov?.name ? ` · ${prov.name}` : ""}
          {prov?.sdnAddedDate ? ` · designated ${prov.sdnAddedDate}` : ""}. Pulled <b>live</b> from the OFAC feed — Stain
          cannot fabricate it. Independently checkable at{" "}
          <a href={OFAC_SEARCH} target="_blank" rel="noreferrer">
            sanctionssearch.ofac.treas.gov ↗
          </a>
          .
        </div>
      )}
      {mixer && (
        <div className="prov mix">
          <b>Label source · mixer.</b> {sink?.label.note || "Tornado Cash."} Inside a high-anonymity mixer the value is
          genuinely commingled — <b>downstream attribution is unverifiable</b>, so Stain stops here.
        </div>
      )}
      {exchange && (
        <div className="prov mix">
          <b>Label source · exchange deposit{sink?.label.name ? ` (${sink.label.name})` : ""}.</b> On-chain attribution
          ends here; the identity lives behind the exchange&rsquo;s KYC records.
        </div>
      )}
    </div>
  );
}
