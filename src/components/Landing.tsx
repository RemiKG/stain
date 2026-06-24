"use client";
import { useState } from "react";
import { Wordmark, Blot } from "./Marks";
import { PRESETS } from "@/lib/engine/constants";

export default function Landing({
  onTrace,
  busy,
  error,
}: {
  onTrace: (input: string) => void;
  busy: boolean;
  error?: string | null;
}) {
  const [value, setValue] = useState("");

  const submit = () => {
    const v = value.trim();
    if (v) onTrace(v);
  };

  return (
    <div className="sheet">
      <div className="sheet-grain" />
      {/* dormant neutral ink at the corners (no taint yet — the accent stays reserved) */}
      <svg className="corner tl" viewBox="0 0 100 100">
        <g filter="url(#bleed)" fill="url(#cleanBlot)" opacity="0.5">
          <path d="M55 9 C71 7 83 18 84 33 C96 40 95 58 85 66 C90 80 77 91 63 87 C55 97 39 95 34 85 C18 85 9 70 17 58 C6 48 11 30 27 30 C31 15 43 11 55 9 Z" />
        </g>
      </svg>
      <svg className="corner br" viewBox="0 0 100 100">
        <g filter="url(#bleed)" fill="url(#cleanBlot)" opacity="0.45">
          <path d="M55 9 C71 7 83 18 84 33 C96 40 95 58 85 66 C90 80 77 91 63 87 C55 97 39 95 34 85 C18 85 9 70 17 58 C6 48 11 30 27 30 C31 15 43 11 55 9 Z" />
        </g>
      </svg>

      <div className="land-wrap">
        <div className="hero">
          <div className="eyebrow">On-chain forensics · agentic · live</div>
          <div className="bigmark">
            <Wordmark />
          </div>
          <div className="tagline">You can launder the money. You can&rsquo;t wash the ledger.</div>
          <div className="subhead">
            Paste any wallet or transaction. Stain watches the dirty money bloom across the public ledger, follows it
            through the peel chains and the mixers, and comes to rest on the sanctioned address where it tries to
            disappear &mdash; and hands you every hop as a link you verify on Etherscan yourself.
          </div>

          <div className="field">
            <svg className="pin" viewBox="0 0 100 150" aria-hidden="true">
              <path
                fill="currentColor"
                d="M50 6 C73 6 88 28 88 52 C88 77 65 105 50 136 C35 105 12 77 12 52 C12 28 27 6 50 6 Z"
              />
            </svg>
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submit();
              }}
              placeholder="0x… address  ·  transaction hash  ·  ENS name"
              spellCheck={false}
              autoComplete="off"
              aria-label="Paste a wallet, transaction or ENS name"
            />
            <button className="btn btn-ink" onClick={submit} disabled={busy || !value.trim()}>
              {busy ? "Tracing…" : "Trace the stain"}
            </button>
          </div>

          <div className="land-err">{error || ""}</div>

          <div className="chips">
            <span className="lbl">or a famous thread →</span>
            {PRESETS.map((p) => (
              <button key={p.key} className="chip" onClick={() => onTrace(p.address)} disabled={busy} title={p.blurb}>
                <span className="blotmark">
                  <Blot />
                </span>
                <b>{p.name}</b>&nbsp;· {p.sub}
              </button>
            ))}
          </div>

          <div className="trust">
            <b>100% on-chain.</b> 100% verifiable. <b>0 trust required.</b>
          </div>
        </div>
        <div className="land-foot">
          No login · no wallet-connect · no money. Evidence to investigate — not a conviction, not legal advice.
        </div>
      </div>
    </div>
  );
}
