"use client";
import { Wordmark } from "./Marks";
import { SITE } from "@/lib/site";

export interface TraceLabel {
  k: string; // "TRACED" / "TRACING" / "CASE FILE"
  name: string;
  short: string;
}

export default function Topbar({
  traceLabel,
  asiLive,
  busy,
  onHome,
  onSettings,
  onMesh,
}: {
  traceLabel?: TraceLabel | null;
  asiLive: boolean;
  busy: boolean;
  onHome: () => void;
  onSettings: () => void;
  onMesh: () => void;
}) {
  return (
    <div className="topbar">
      <div className="tb-l">
        <span className="tb-wm" onClick={onHome} role="button" tabIndex={0} title="New trace">
          <Wordmark />
        </span>
        {traceLabel && (
          <span className="tb-trace">
            <span className="k">{traceLabel.k}</span> <b>{traceLabel.name}</b> · {traceLabel.short}
          </span>
        )}
      </div>
      <div className="tb-r">
        <span className={`tb-pill ${busy ? "live" : asiLive ? "on" : ""}`} title="ASI:ONE agentic engine">
          <span className="dot" />
          {busy ? "tracing" : asiLive ? "ASI:ONE live" : "engine ready"}
        </span>
        <button className="tb-icon" onClick={onMesh} title="Agent mesh (ASI:ONE)" aria-label="Agent mesh">
          ⊞
        </button>
        <button className="tb-icon" onClick={onSettings} title="Settings" aria-label="Settings">
          ⚙
        </button>
        {SITE.repo ? (
          <a className="tb-icon" href={SITE.repo} target="_blank" rel="noreferrer" title="Source on GitHub" aria-label="GitHub">
            ↗
          </a>
        ) : null}
      </div>
    </div>
  );
}
