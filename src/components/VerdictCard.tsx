"use client";
import type { CaseFile } from "@/lib/engine/types";

function tagClass(tag: string): string {
  if (/OFAC|SDN/i.test(tag)) return "h";
  return "";
}

export default function VerdictCard({
  caseFile,
  narrating,
  onExpand,
  verifyUrl,
}: {
  caseFile: CaseFile;
  narrating: boolean;
  onExpand: () => void;
  verifyUrl?: string;
}) {
  const v = caseFile.verdictLine;
  const hops = `${v.hops} hop${v.hops === 1 ? "" : "s"}`;
  const model = caseFile.agent?.model || "asi1";
  return (
    <div className="verdict">
      <div className="eyebrow">
        Verdict · case file · {model}
        {narrating && <span style={{ color: "var(--taint-mid)" }}> · writing…</span>}
      </div>
      <h2 dangerouslySetInnerHTML={{ __html: highlight(caseFile.headline) }} />
      <div className="vline">
        <span className="t">{v.taintedPct}%&nbsp;tainted</span>
        <span className="sep">·</span>
        <span>{hops}</span>
        <span className="sep">·</span>
        <span className={tagClass(v.tag)}>{v.tag}</span>
      </div>
      {caseFile.paragraphs[0] && <div className="vsub">{caseFile.paragraphs[0]}</div>}
      {caseFile.clusterConfidence > 0 && (
        <div className="conf-row">
          <span>cluster confidence</span>
          <span className="conf">
            <i style={{ width: `${Math.round(caseFile.clusterConfidence * 100)}%` }} />
          </span>
          <span>{caseFile.clusterConfidence.toFixed(2)}</span>
        </div>
      )}
      <div className="vbtns">
        <button className="btn btn-ink" onClick={onExpand}>
          Expand the trail
        </button>
        {verifyUrl && (
          <a className="btn btn-ghost" href={verifyUrl} target="_blank" rel="noreferrer">
            Verify on Etherscan ↗
          </a>
        )}
      </div>
    </div>
  );
}

// emphasise the sanctioned phrase + percentages without trusting raw HTML input
function highlight(s: string): string {
  const esc = s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return esc
    .replace(/(U\.S\. Treasury[–-]sanctioned|OFAC-sanctioned)/gi, '<em>$1</em>')
    .replace(/(Lazarus Group|Lazarus)/g, '<span class="h">$1</span>');
}
