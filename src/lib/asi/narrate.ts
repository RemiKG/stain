// ASI:ONE case-file narration — the load-bearing adjudication + writing step.
//
// A real multi-turn tool-calling loop: ASI:ONE inspects the deterministic trace
// through the engine tools, adjudicates ambiguous cluster confidence, and writes
// the plain-English case file. It plans and narrates over real graph facts; it
// does not invent flows. All addresses/numbers shown in the UI come from the
// engine — the model supplies the prose and the calibrated confidence.

import type { NarrateContext, AgentNarrative } from "../engine/trace";
import { asiChat, hasAsi, extractJson, ASI_MODEL, type AsiMessage } from "./client";
import { NARRATE_TOOLS, runTool } from "./tools";

const SYSTEM = `You are Stain's lead on-chain forensics investigator, powered by ASI:ONE. A deterministic engine has ALREADY computed a real, verified trace — real transactions, real clustering, real OFAC labels pulled live. Your job is to inspect those computed facts with the tools, then write a short, sharp, plain-English case file.

RULES
- Never invent addresses, values, hops or labels. Cite ONLY what the tools return.
- Express value in ETH and percentages ONLY. NEVER state a USD/dollar figure — you miscompute them. Use the exact "eth" / "eth_on_thread" integers and the "tainted_pct" the tools return; do not multiply or estimate.
- Refer to addresses by the truncated form the tools give you (e.g. 0x098B71…2f96).
- Assign a calibrated confidence to ambiguous cluster merges; never launder a guess into a certainty. Use the cluster_confidence the tool returns.
- Be disarmingly honest about where certainty ends. A taint path is evidence to investigate, not a conviction; accuse no person.
- Voice: forensic, warm in craft, never hype. Short sentences. Mono facts.

WORKFLOW
1. Call get_trace_summary first.
2. Call check_ofac for the sink (and the seed if it is labeled), and get_hop for the terminal hop.
3. Optionally call get_cluster_evidence.
Then respond with ONLY strict JSON (no prose, no code fence):
{"headline":"one sentence verdict","paragraphs":["2-3 short paragraphs"],"whereCertaintyEnds":"one honest sentence","confidenceNote":"one short clause about the cluster confidence"}`;

export async function writeCaseFile(
  ctx: NarrateContext,
  modelPref = ASI_MODEL
): Promise<AgentNarrative> {
  if (!hasAsi()) {
    return {
      available: false,
      model: modelPref,
      toolCalls: 0,
      note: "Set ASI_ONE_API_KEY to activate the ASI:ONE case file.",
    };
  }

  const sessionId = `stain-narrate-${ctx.input.address.slice(2, 10)}`;
  const messages: AsiMessage[] = [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: `Investigate and write the case file for thread: ${ctx.input.raw} (engine verdict: ${ctx.kind}). Begin with get_trace_summary, gather the facts, then output the JSON.`,
    },
  ];

  let toolCalls = 0;
  let model = modelPref;
  const MAX_ROUNDS = 5;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const lastRound = round === MAX_ROUNDS - 1;
    let r;
    try {
      r = await asiChat({
        model: modelPref,
        messages,
        tools: NARRATE_TOOLS,
        tool_choice: lastRound ? "none" : "auto", // force a final answer on the last round
        max_tokens: 900,
        temperature: 0.45,
        sessionId,
        timeoutMs: 42_000,
      });
    } catch (e: any) {
      return {
        available: false,
        model,
        toolCalls,
        note: "ASI:ONE narration call failed; showing the deterministic verdict.",
      };
    }
    model = r.model;
    const msg = r.message;

    if (!lastRound && msg.tool_calls && msg.tool_calls.length) {
      messages.push({ role: "assistant", content: msg.content ?? "", tool_calls: msg.tool_calls });
      for (const tc of msg.tool_calls) {
        toolCalls++;
        let argsObj: any = {};
        try {
          argsObj = JSON.parse(tc.function?.arguments || "{}");
        } catch {
          /* tolerate */
        }
        const out = runTool(tc.function?.name, argsObj, ctx);
        messages.push({ role: "tool", tool_call_id: tc.id, name: tc.function?.name, content: out });
      }
      continue;
    }

    // a final (non-tool) message — parse the case file JSON
    const j = extractJson(msg.content || "");
    if (j && (j.headline || j.paragraphs)) {
      const paras = Array.isArray(j.paragraphs)
        ? j.paragraphs
        : j.paragraphs
        ? [j.paragraphs]
        : [];
      return {
        available: true,
        model,
        headline: j.headline ? String(j.headline).slice(0, 220) : undefined,
        paragraphs: paras.map((p: any) => String(p).slice(0, 600)).slice(0, 4),
        whereCertaintyEnds: j.whereCertaintyEnds ? String(j.whereCertaintyEnds).slice(0, 260) : undefined,
        confidenceNote: j.confidenceNote ? String(j.confidenceNote).slice(0, 180) : undefined,
        toolCalls,
      };
    }
    if (msg.content && msg.content.trim().length > 30) {
      // ASI answered in prose; keep it (still ASI-authored) as a single paragraph
      return { available: true, model, paragraphs: [msg.content.trim().slice(0, 700)], toolCalls };
    }
    // otherwise loop once more (it may have stopped without finishing)
  }

  return {
    available: false,
    model,
    toolCalls,
    note: "ASI:ONE did not return a final case file; showing the deterministic verdict.",
  };
}
