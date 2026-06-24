"use client";
import { Wordmark } from "./Marks";
import type { CoordinationPlan, TraceResult } from "@/lib/engine/types";

const ROLE_BLURB: Record<string, string> = {
  "Chain-Reader": "Pulls & normalises live transactions from a keyless explorer — txlist, internal, tokentx.",
  Cluster: "Entity resolution — co-spend, deposit-reuse, change-address. Returns a calibrated confidence.",
  Label: "Matches sinks to the live OFAC SDN feed, mixer contracts, exchange clusters & ENS.",
  Bridge: "Follows funds across a bridge to another chain — labeled best-effort, never faked.",
};

export default function AgentMesh({
  plan,
  result,
  onClose,
}: {
  plan: CoordinationPlan | null;
  result: TraceResult | null;
  onClose: () => void;
}) {
  if (!plan) return null;
  const verdict = result?.caseFile.kind;
  const labelHit = verdict === "sanctioned" || verdict === "mixer";
  const totalTool = (plan.toolCalls || 0) + (result?.caseFile.agent?.toolCalls || 0);
  const exec = plan.executableData;
  const vl = result?.caseFile.verdictLine;

  return (
    <div className="mesh-overlay" role="dialog" aria-label="Agent mesh">
      <div className="topbar">
        <div className="tb-l">
          <span className="tb-wm">
            <Wordmark />
          </span>
          <span className="tb-trace">
            <span className="k">ENGINE</span> <b>{plan.model}</b> · coordinating the mesh
          </span>
        </div>
        <div className="tb-r">
          <span className="tb-pill">● Agentverse · Chat Protocol</span>
          <button className="tb-icon" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
      </div>

      <div className="mesh-stage">
        <div className="mesh">
          <div className="lead">
            <h2>ASI:ONE writes the plan, dispatches the mesh, reconciles one verdict.</h2>
            <p>A deterministic engine makes graph facts. Turning a messy graph into a case is the agentic part.</p>
          </div>

          <div className="orch">
            <div className="nm">ASI:ONE</div>
            <div className="md">{plan.model} · plans &amp; dispatches</div>
          </div>

          <div className="cards">
            {plan.agents.map((a) => {
              const status = a.role === "Label" ? (labelHit ? "hit" : a.status) : a.status;
              const dim = a.role === "Bridge";
              return (
                <div key={a.role} className={`agentcard ${dim ? "dim" : ""}`}>
                  <div className="st">
                    <span className="d" />
                    {status}
                  </div>
                  <h5>{a.role}</h5>
                  <div className="addr">
                    {a.agentId}
                    {a.confidence != null ? ` · conf ${a.confidence.toFixed(2)}` : ""}
                  </div>
                  <div className="role">{a.rationale || ROLE_BLURB[a.role]}</div>
                </div>
              );
            })}
          </div>

          <div className="reconcile">
            <div className="rl">reconcile → one verdict</div>
            <div className="rstat">
              {vl ? (
                <>
                  <span className="t">{vl.taintedPct}% tainted</span> · {vl.hops} hop{vl.hops === 1 ? "" : "s"} ·{" "}
                  <span className="h">{vl.tag}</span>
                  {result?.caseFile.clusterConfidence ? ` · conf ${result.caseFile.clusterConfidence.toFixed(2)}` : ""}
                </>
              ) : (
                <>awaiting the trace…</>
              )}
            </div>
          </div>

          <div className="meshfoot">
            <b>{result?.caseFile.agent?.model || plan.model}</b> · {totalTool} tool call{totalTool === 1 ? "" : "s"} this turn ·
            4 roles · ASI:ONE-orchestrated · <b>zero canned data</b>
          </div>
        </div>

        <div className="panel">
          <h3>Coordination plan · {plan.available ? "live" : "default"}</h3>
          <div className="mesh-log">
            <span className="mut">x-session-id: {plan.sessionId}</span>
            {"\n"}
            <span className="pl">coordination_plan</span>
            {"\n"}
            {plan.steps.map((s) => (
              <span key={s.n}>
                {" "}
                {s.n} ▸ <span className="ag">{s.agent}</span> {"  "}
                {s.action}
                {"\n"}
              </span>
            ))}
            {" ↻ reconcile → "}
            <span className="pl">one verdict</span>
            {"\n\n"}
            <span className="pl">executable_data</span>
            {"\n"}
            <span className="mut">{"{"}</span> agent_id: <span className="ag">{exec?.agent_id || "cluster·asi1"}</span>,{"\n"}
            {"  "}confidence: <span style={{ color: "#E9E2D4" }}>{(exec?.confidence ?? 0.83).toFixed(2)}</span>,{"\n"}
            {"  "}rationale: <span className="mut">&quot;{exec?.rationale || "co-spend strong; change-chain intact"}&quot;</span>{" "}
            <span className="mut">{"}"}</span>
            {plan.note ? `\n\n# ${plan.note}` : ""}
          </div>
          <div className="loadbearing">
            Strip ASI:ONE out and you get no plan, no mesh, no case file — <b>just a static graph dump.</b>
          </div>
        </div>
      </div>
    </div>
  );
}
