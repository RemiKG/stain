"use client";
import type { CaseFile } from "@/lib/engine/types";

// Centered note for the honest-limit resolutions that aren't a money-shot card:
// "This wallet is clean", or a failed trace. (mixer / sanctioned / exchange use
// the verdict card.)
export default function ResultNote({
  kind,
  caseFile,
  message,
  onAgain,
}: {
  kind: "clean" | "fail";
  caseFile?: CaseFile | null;
  message?: string;
  onAgain: () => void;
}) {
  if (kind === "clean") {
    return (
      <div className="resultnote">
        <svg className="ic" viewBox="0 0 100 100" aria-hidden="true">
          <path
            fill="url(#cleanBlot)"
            filter="url(#bleed)"
            d="M55 12 C70 10 81 20 82 34 C93 41 92 57 83 65 C88 78 76 88 63 85 C55 94 41 92 36 83 C21 84 12 70 19 59 C9 49 13 32 28 32 C32 18 44 14 55 12 Z"
          />
        </svg>
        <h3>This wallet is clean.</h3>
        <p>{caseFile?.paragraphs?.[0] || "No tainted inflow found. Stain says so plainly — it doesn't cry wolf to look impressive."}</p>
        <div className="tagm clean">● 0% tainted · nothing to report</div>
        <button className="btn btn-ink again" onClick={onAgain}>
          Trace another thread
        </button>
      </div>
    );
  }
  return (
    <div className="resultnote">
      <svg className="ic" viewBox="0 0 100 100" aria-hidden="true">
        <path
          fill="none"
          stroke="#978E7A"
          strokeWidth="3.4"
          d="M50 16 C68 16 80 33 80 50 C80 69 64 81 50 104 C36 81 20 69 20 50 C20 33 32 16 50 16 Z"
        />
        <text x="50" y="62" fontFamily="'Fraunces',serif" fontSize="38" fontWeight="700" fill="#6E6655" textAnchor="middle">
          !
        </text>
      </svg>
      <h3>Trace hit a snag.</h3>
      <p>{message || "The public data source didn't answer in time. This is a degradation, not a fake — try again or paste another thread."}</p>
      <div className="tagm warn">● honest failure · nothing fabricated</div>
      <button className="btn btn-ink again" onClick={onAgain}>
        Try again
      </button>
    </div>
  );
}
