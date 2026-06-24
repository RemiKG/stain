"use client";
import type { TraceCounters } from "@/lib/engine/types";
import { fmtInt, fmtUsd } from "@/lib/engine/format";

export default function Counters({
  c,
  done,
  statusLine,
}: {
  c: Partial<TraceCounters>;
  done: boolean;
  statusLine?: string;
}) {
  const hasEntities = c.addresses != null && c.entities != null;
  const secs = c.timeToVerdictMs != null ? (c.timeToVerdictMs / 1000).toFixed(1) : null;
  return (
    <>
      <div className="counters">
        <div className="counter">
          <span className="n">{c.txIngested != null ? fmtInt(c.txIngested) : "—"}</span>
          <span className="k">tx ingested</span>
        </div>
        <div className="counter">
          <span className="n">
            {hasEntities ? `${fmtInt(c.addresses!)}→${fmtInt(c.entities!)}` : c.counterparties != null ? fmtInt(c.counterparties) : "—"}
          </span>
          <span className="k">{hasEntities ? "addresses→entities" : "counterparties"}</span>
        </div>
        <div className="counter">
          <span className="n">{c.hopsToSink != null && (c.hopsToSink > 0 || done) ? c.hopsToSink : "—"}</span>
          <span className="k">hops to sink</span>
        </div>
        <div className="counter">
          <span className="n taintnum">{c.outflowTaintedPct != null && done ? `${c.outflowTaintedPct}%` : "—"}</span>
          <span className="k">outflow tainted</span>
        </div>
        <div className="counter">
          <span className="n">{c.usdOnThread != null ? fmtUsd(c.usdOnThread) : "—"}</span>
          <span className="k">usd on thread</span>
        </div>
        <div className={`live ${done ? "done" : ""}`}>
          <span className="dot" /> {done ? `trace complete${secs ? ` · ${secs}s` : ""}` : "tracing · live"}
        </div>
      </div>
      {statusLine && <div className="statusline">{statusLine}</div>}
    </>
  );
}
