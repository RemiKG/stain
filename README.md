# Stain

> **You can launder the money. You can't wash the ledger.**

A live, agentic on-chain forensics engine. Paste any wallet, transaction hash or ENS name; Stain watches dirty money **bloom across the public ledger like an ink stain**, follows it through the peel chains and the mixers, and comes to rest on the exchange cash-out or the **U.S. Treasury–sanctioned** address where it tries to disappear — then hands you the receipts: **every hop is a real link you click and verify on Etherscan yourself.**

The non-negotiable money shot: **paste an address → a live trace → an OFAC‑sanctioned sink flares chartreuse → click the hop and Etherscan confirms it, live.** Try it cold on the **Ronin Bridge** preset.

---

## Why it can't be faked

- **The judge supplies the input** — any address or tx hash; the same engine runs on all of them.
- **The judge verifies against records they already trust** — every hop deep‑links to **Etherscan** (a third party Stain doesn't control) and the sanction is checkable on **sanctionssearch.ofac.treas.gov**. Truth is pinned to an external, immutable record the author cannot fabricate.
- **The hard core is load‑bearing** — no regex, template or LLM‑alone reproduces *"this wallet is N verified hops from an OFAC‑sanctioned address via a cluster of M co‑spending addresses, X% of outflow tainted."* Strip the deterministic engine → an LLM hallucinates flows. Strip ASI:ONE → no plan, no mesh, no case file. **Both are required.**

---

## Architecture

Stain is a **Next.js (App Router) app on Vercel**. It has two halves that are mutually load‑bearing:

```
                         ┌──────────────────────────────────────────────┐
  paste a thread ──────► │  /api/trace  (SSE, server-side, Node runtime) │
                         └──────────────────────────────────────────────┘
                                  │  streams: plan → ingest → collapse → bloom → verdict
        ┌─────────────────────────┼──────────────────────────────────────────────┐
        ▼                         ▼                                                ▼
  ASI:ONE brain            Deterministic engine                         Ground truth (live)
  (load-bearing)           (the un-fakeable core)                       ┌───────────────────┐
  ┌───────────────┐        ┌──────────────────────────┐                 │ Blockscout (keyless)│ tx history
  │ plan.ts       │ writes │ chain.ts   Chain-Reader   │◄── txns ────────│ public JSON-RPC     │ tx/ens/price
  │ coordination_ │ plan   │ cluster.ts Cluster        │                 │ OFAC SDN feed (live)│ sanctions
  │ plan + mesh   │        │ taint.ts   Taint (haircut)│                 │ Tornado/CEX consts  │ mixer/exch
  ├───────────────┤        │ labels.ts  Label          │                 └───────────────────┘
  │ narrate.ts    │ writes │ trace.ts   orchestrator   │ produces the graph facts,
  │ tool-calling  │◄─tools─│ visual.ts  ink graph      │ the clickable trail, the verdict,
  │ case file     │ facts  └──────────────────────────┘ and EVERY shipped number — live.
  └───────────────┘
```

### The deterministic engine — `src/lib/engine/`
The hard core. Real transactions in, a directed value graph + clustering + haircut taint + ground‑truth labels out. **Independent of the LLM**, so the money shot works even if ASI:ONE is slow or absent.

- **`chain.ts` — Chain‑Reader.** Pulls live transactions. **PRIMARY source is keyless** (Blockscout's Etherscan‑compatible REST: `txlist` + `txlistinternal` + `tokentx`); public JSON‑RPC (via `viem`) backs ENS resolution + tx‑by‑hash + ETH price. An optional `ETHERSCAN_API_KEY` is preferred when present (same shape, higher limits) — **the core needs no key.**
- **`cluster.ts` — Cluster.** Entity resolution on an account ledger: forwarding / peel‑chain pass‑through, co‑funded fan‑out siblings, consolidation / deposit‑reuse — each merge carries a **calibrated confidence** (union‑find).
- **`taint.ts` — Taint.** **Haircut** taint propagation over the value graph (a $‑weighted share of dirtiness flows to every output; clean inflows dilute), bounded BFS to depth *D*, peel‑chain aware, stops at a labeled sink (downstream of a mixer is unverifiable). A **poison** model is also implemented.
- **`labels.ts` — Label.** Ground truth the author can't fake: **OFAC SDN membership fetched LIVE** from the public Treasury crypto‑address feed (0xB10C nightly mirror, CDN + raw fallback, cached) — never hard‑coded; plus public Tornado Cash / exchange / bridge constants (`constants.ts`).
- **`trace.ts`** orchestrates: resolve → BFS‑expand (follow the money) → cluster → taint → label → pick the real sink → build the clickable trail + counters, streaming each phase.
- **`visual.ts`** maps the real trace skeleton onto the ink‑canvas layout (real addresses/labels on the seed, every trail hop and the sink; positions are aesthetic + seeded).

### The ASI:ONE brain (load‑bearing) — `src/lib/asi/`
[ASI:ONE](https://asi1.ai) is the agentic engine — OpenAI‑compatible, server‑side only.

- **`plan.ts`** — a real ASI:ONE call writes the `coordination_plan` and per‑agent `executable_data` that drive the **Agent Mesh**: the four roles (Chain‑Reader, Cluster, Label, Bridge) are ASI:ONE‑orchestrated modules.
- **`narrate.ts` + `tools.ts`** — a real **multi‑turn tool‑calling loop**: ASI:ONE inspects the deterministic trace through engine tools (`get_trace_summary`, `get_hop`, `get_cluster_evidence`, `check_ofac`), adjudicates ambiguous cluster confidence, and writes the plain‑English case file. **It plans and narrates over real graph facts — it never invents flows, and never transcribes addresses (the engine owns every ground‑truth string).**
- **`client.ts`** — OpenAI‑compatible client with **honest model fallback** (`asi1` / `asi1‑mini`; if `asi1‑ultra` is tier‑gated it falls back and reports the model actually used).

### Frontend — `src/components/`, `src/app/`
One workspace, two drawers, one overlay. The ink is **procedural vector** (`src/lib/ink/render.ts` — seeded Catmull‑Rom blobs + SVG `feTurbulence`/`feDisplacementMap`), not a diffusion model — that's *why it doesn't look AI*. `Workspace.tsx` is the SSE state machine (landing → tracing → verdict); `CaseFileDrawer`, `SettingsDrawer`, `AgentMesh` are the depth.

---

## What is real (works cold, for a stranger, no seeding)

| Claim | Reality |
|---|---|
| Live transactions | Fetched at trace time from **keyless Blockscout** + public JSON‑RPC. |
| Sanctions ground truth | **Live OFAC SDN feed** — labels are whatever the feed says today, never hard‑coded. |
| Clustering | Real co‑spend / deposit‑reuse / change‑address heuristics, with a confidence per merge. |
| Taint | Real haircut propagation over the live value graph. |
| ASI:ONE | Real `coordination_plan` + a real tool‑calling case‑file loop over the computed facts. |
| Every shipped number | Computed live: tx ingested · addresses→entities · hops to sink · % outflow tainted · USD on thread · time‑to‑verdict. |
| Every hop | A real on‑chain transaction with an **Etherscan deep‑link** you verify yourself. |
| Shareable link | `/?q=<address>` re‑runs the same live trace for anyone. |

The three **famous‑thread** presets pre‑fill *real, public* addresses into the *same field* and run the *same live engine* (Bybit, Ronin Bridge, Tornado Cash) — not canned outputs. Delete the address and paste any other.

---

## Run it

Requirements: Node 18+ (built on Node 24).

```bash
npm install
cp .env.example .env.local      # add your ASI_ONE_API_KEY (free at https://asi1.ai)
npm run dev                     # http://localhost:3000
```

The forensic trace + the money shot work **without any key** (keyless chain data + live OFAC). Set `ASI_ONE_API_KEY` to activate the agentic plan + the written case file (the app degrades honestly without it).

```bash
npm run build && npm start      # production
```

### Environment

| Var | Required | Purpose |
|---|---|---|
| `ASI_ONE_API_KEY` | for the agentic brain | ASI:ONE plan + case‑file narration. Server‑side only, never committed. |
| `ASI_ONE_MODEL` | no | default model (`asi1`). |
| `ETHERSCAN_API_KEY` | no | optional tx‑source enhancement; core works keyless without it. |
| `NEXT_PUBLIC_REPO_URL` | no | shown as the GitHub link in the topbar. |

---

## Project structure

```
src/
  app/
    layout.tsx · page.tsx · globals.css
    api/trace/route.ts    # SSE pipeline (Node runtime)
    api/ofac/route.ts     # live OFAC feed status
    api/health/route.ts   # capability flags (no secrets)
  lib/
    engine/   chain · cluster · taint · labels · trace · visual · valuegraph · constants · format · types
    asi/      client · plan · tools · narrate
    ink/render.ts · sse.ts · settings.ts · site.ts
  components/ Workspace · Landing · Topbar · Counters · InkCanvas · VerdictCard
              CaseFileDrawer · SettingsDrawer · AgentMesh · ResultNote · Marks · StainDefs
  styles/     tokens.css · components.css · app.css
public/       manifest.webmanifest · sw.js · icons (PWA)
```

---

## Honest limitations (stated in the UI, not hidden)

- **Heuristic, not omniscient.** Clustering is probabilistic; a confidence rides on every inference. Every hop links to Etherscan so *you can catch us being wrong.*
- **Cross‑chain is best‑effort.** Single‑chain EVM tracing + OFAC/mixer labeling is rock‑solid; following funds across a bridge is genuinely hard and labeled best‑effort.
- **Privacy mixers can break the trail.** When funds are genuinely commingled, Stain says *"downstream attribution unverifiable"* instead of inventing an exit.
- **Not legal advice / not an accusation.** A taint path is evidence to investigate, not a conviction.

---

## Stack

Next.js 16 · React 19 · TypeScript · `viem` (keyless RPC/ENS) · ASI:ONE API · procedural SVG ink. Fonts: Fraunces · IBM Plex Mono · Inter. PWA‑installable. Deployed on Vercel.

*On‑chain forensics, pinned to an immutable ledger and a Treasury ground‑truth list. Depth first. Un‑fakeable by construction.*
