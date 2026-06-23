// ASI:ONE coordination — the mesh planner.
//
// A real ASI:ONE call writes the coordination_plan and the per-agent
// executable_data that drive the Agent Mesh overlay. The four roles
// (Chain-Reader, Cluster, Label, Bridge) are ASI:ONE-orchestrated modules that
// run in-process; live Agentverse uAgent registration is available behind a seam
// (see _NEEDS-agentverse.md) and is not required for the core to work.

import type { CoordinationPlan, TraceInput } from "../engine/types";
import { fallbackPlan } from "../engine/trace";
import { asiChat, hasAsi, extractJson } from "./client";

function shortHash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36).slice(0, 4);
}

const clamp01 = (x: any, d = 0.8): number => {
  const n = Number(x);
  return isFinite(n) ? Math.max(0, Math.min(1, n)) : d;
};

const ROLES = ["Chain-Reader", "Cluster", "Label", "Bridge"] as const;
type Role = (typeof ROLES)[number];

const DEFAULT_ACTIONS: Record<Role, string> = {
  "Chain-Reader": "pull txlist + internal + tokentx",
  Cluster: "co-spend + deposit-reuse + change-address",
  Label: "OFAC / mixer / exchange",
  Bridge: "cross-chain · best-effort",
};

export async function coordinationPlan(
  input: TraceInput,
  model = "asi1"
): Promise<CoordinationPlan> {
  const sessionId = `stain-${input.address.slice(2, 10)}-${shortHash(input.raw)}`;
  if (!hasAsi()) return { ...fallbackPlan(input), sessionId };

  const sys =
    "You are ASI:ONE, the orchestration brain of an on-chain forensics mesh. You coordinate four agents over Agentverse: Chain-Reader (pull live transactions), Cluster (entity resolution via co-spend / deposit-reuse / change-address), Label (OFAC SDN + mixer + exchange ground truth), and Bridge (best-effort cross-chain). Given a thread to trace, write the coordination plan and per-agent dispatch. Respond ONLY with strict JSON, no prose.";
  const user =
    `Thread to trace: ${input.raw} (kind=${input.kind}, chain=Ethereum mainnet). ` +
    `Return JSON exactly: {"steps":[{"n":1,"agent":"Chain-Reader","action":"..."},{"n":2,"agent":"Cluster","action":"..."},{"n":3,"agent":"Label","action":"..."},{"n":4,"agent":"Bridge","action":"..."}],` +
    `"agents":[{"role":"Chain-Reader","rationale":"...","confidence":0.0},{"role":"Cluster","rationale":"...","confidence":0.0},{"role":"Label","rationale":"...","confidence":0.0},{"role":"Bridge","rationale":"...","confidence":0.0}],` +
    `"lead_rationale":"one short phrase","lead_confidence":0.0}`;

  try {
    const r = await asiChat({
      model,
      messages: [
        { role: "system", content: sys },
        { role: "user", content: user },
      ],
      sessionId,
      max_tokens: 700,
      temperature: 0.3,
      timeoutMs: 30_000,
    });
    const j = extractJson(r.message.content || "") || {};

    const steps =
      Array.isArray(j.steps) && j.steps.length
        ? j.steps.slice(0, 4).map((s: any, i: number) => ({
            n: Number(s?.n) || i + 1,
            agent: ROLES.includes(s?.agent) ? s.agent : ROLES[i],
            action: String(s?.action || DEFAULT_ACTIONS[ROLES[i]]).slice(0, 80),
          }))
        : ROLES.map((role, i) => ({ n: i + 1, agent: role, action: DEFAULT_ACTIONS[role] }));

    const byRole = new Map<string, any>();
    if (Array.isArray(j.agents)) for (const a of j.agents) if (a?.role) byRole.set(a.role, a);

    const agents = ROLES.map((role) => {
      const a = byRole.get(role);
      return {
        role,
        agentId: `${role.toLowerCase().replace(/[^a-z]/g, "")}·asi1`,
        status: (role === "Bridge" ? "best-effort" : "active") as
          | "active"
          | "hit"
          | "best-effort"
          | "idle",
        confidence: a ? clamp01(a.confidence) : undefined,
        rationale: a?.rationale ? String(a.rationale).slice(0, 140) : undefined,
      };
    });

    const exec = {
      agent_id: "cluster·asi1",
      confidence: clamp01(j.lead_confidence ?? byRole.get("Cluster")?.confidence ?? 0.83),
      rationale: String(j.lead_rationale || "co-spend strong; change-chain intact").slice(0, 120),
    };

    return {
      available: true,
      model: r.model,
      sessionId,
      steps,
      agents,
      executableData: exec,
      toolCalls: 1,
    };
  } catch {
    return {
      ...fallbackPlan(input),
      sessionId,
      note: "ASI:ONE coordination unavailable right now; showing the default plan.",
    };
  }
}
