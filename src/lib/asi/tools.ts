// Engine tools exposed to ASI:ONE for the case-file narration loop.
//
// These executors return REAL facts from the already-computed deterministic
// trace (canonical truncated addresses, real values, real labels). The model
// inspects facts by calling tools — it never transcribes raw addresses itself
// (it mangles hex), so the ground truth always comes from the engine.

import type { NarrateContext } from "../engine/trace";
import type { AsiTool } from "./client";
import { truncAddr, truncHash } from "../engine/format";
import { OFAC_SEARCH } from "../engine/constants";

export const NARRATE_TOOLS: AsiTool[] = [
  {
    type: "function",
    function: {
      name: "get_trace_summary",
      description:
        "Get the engine's computed trace summary: verdict kind, all counters, seed labels and the terminal sink. Call this first.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_hop",
      description:
        "Get one hop on the verified trail by its 1-based index. Each hop is a real on-chain transaction with an Etherscan-checkable tx hash.",
      parameters: {
        type: "object",
        properties: { index: { type: "integer", description: "1-based hop index" } },
        required: ["index"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_cluster_evidence",
      description:
        "Get the clustering evidence for the dirty actor: how many addresses merged into one entity and the calibrated confidence.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "check_ofac",
      description:
        "Check the live OFAC SDN provenance for the seed or the terminal sink (membership, program, date if known).",
      parameters: {
        type: "object",
        properties: { which: { type: "string", enum: ["seed", "sink"] } },
        required: ["which"],
      },
    },
  },
];

export function runTool(name: string, args: any, ctx: NarrateContext): string {
  try {
    switch (name) {
      case "get_trace_summary": {
        const c = ctx.counters;
        return JSON.stringify({
          verdict: ctx.kind,
          tx_ingested: c.txIngested,
          counterparties: c.counterparties,
          addresses: c.addresses,
          entities_after_clustering: c.entities,
          hops_to_sink: c.hopsToSink,
          outflow_tainted_pct: c.outflowTaintedPct,
          eth_on_thread: Math.round(c.ethOnThread),
          time_to_verdict_s: +(c.timeToVerdictMs / 1000).toFixed(1),
          seed: truncAddr(ctx.graphFacts.seed),
          seed_labels: ctx.graphFacts.seedLabels.map((l) => ({ type: l.type, name: l.name, note: l.note })),
          sink: ctx.sink
            ? {
                address: truncAddr(ctx.sink.address),
                type: ctx.sink.label.type,
                name: ctx.sink.label.name,
                note: ctx.sink.label.note,
                ens: ctx.sink.ensName,
              }
            : null,
          mixer_on_path: ctx.mixerOnPath,
          benign_set_aside: ctx.benignSetAside,
          data_source: ctx.graphFacts.dataSource,
          ofac_feed_size: ctx.graphFacts.ofacCount,
        });
      }
      case "get_hop": {
        const i = Number(args?.index);
        const hop = ctx.trail.find((h) => h.index === i) || ctx.trail[i - 1];
        if (!hop) return JSON.stringify({ error: `no hop ${i}; trail has ${ctx.trail.length} hops` });
        return JSON.stringify({
          index: hop.index,
          from: truncAddr(hop.from),
          to: truncAddr(hop.to),
          from_label: hop.fromLabel,
          to_label: hop.toLabel,
          eth: Math.round(hop.valueEth),
          tainted_pct: hop.taintedPct,
          block: hop.block,
          tx_hash: hop.txHash ? truncHash(hop.txHash) : "(intra-entity)",
          is_terminal: hop.isTerminal,
          sink_label: hop.sinkLabel?.type,
        });
      }
      case "get_cluster_evidence": {
        return JSON.stringify({
          entity_member_count: ctx.entityMemberCount,
          cluster_confidence: +ctx.clusterConfidence.toFixed(2),
          note:
            ctx.entityMemberCount >= 2
              ? `${ctx.entityMemberCount} addresses behaved as one hand (co-spend / change-address / deposit-reuse).`
              : "no multi-address entity merged on this thread.",
        });
      }
      case "check_ofac": {
        const which = args?.which === "seed" ? "seed" : "sink";
        if (which === "seed") {
          const sdn = ctx.graphFacts.seedLabels.find((l) => l.type === "sanctioned");
          return JSON.stringify({
            address: truncAddr(ctx.graphFacts.seed),
            on_ofac_sdn: !!sdn,
            program: sdn?.program,
            name: sdn?.name,
            added: sdn?.sdnAddedDate,
            verify_at: OFAC_SEARCH,
            note: "Membership pulled live from the OFAC SDN feed; checkable independently.",
          });
        }
        if (!ctx.sink) return JSON.stringify({ error: "no sink on this trace" });
        const l = ctx.sink.label;
        return JSON.stringify({
          address: truncAddr(ctx.sink.address),
          label_type: l.type,
          on_ofac_sdn: l.type === "sanctioned",
          program: l.program,
          name: l.name,
          added: l.sdnAddedDate,
          note: l.note,
          verify_at: OFAC_SEARCH,
        });
      }
      default:
        return JSON.stringify({ error: `unknown tool ${name}` });
    }
  } catch (e: any) {
    return JSON.stringify({ error: String(e?.message || e) });
  }
}
