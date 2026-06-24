// The wordmark + ink marks, ported from the design package's stain.js.
// The wordmark is the product: "Sta" + a dotless ı whose tittle is a drop of
// ink mid-bleed + "n". The drop reaches down to kiss the stem with a soak-halo.

import * as React from "react";

const TITTLE = (
  <svg viewBox="0 0 100 150" width="100%" height="100%" preserveAspectRatio="xMidYMin meet">
    <ellipse cx="51" cy="118" rx="30" ry="17" fill="currentColor" opacity="0.2" filter="url(#glow)" />
    <path
      filter="url(#nib)"
      fill="currentColor"
      d="M50 6 C73 6 88 27 88 50 C88 77 67 110 50 142 C33 110 12 77 12 50 C12 27 27 6 50 6 Z"
    />
  </svg>
);

export function Wordmark({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <span className={`wordmark ${className}`} style={style} aria-label="Stain">
      <span>S</span>
      <span>t</span>
      <span>a</span>
      <span className="iw">
        <span>&#x131;</span>
        <span className="drop">{TITTLE}</span>
      </span>
      <span>n</span>
    </span>
  );
}

// the standalone ink drop (favicon / pin), feathering a touch more at the rim
export function Drop({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 150" width="100%" height="100%" preserveAspectRatio="xMidYMin meet">
      <ellipse cx="51" cy="119" rx="33" ry="18" fill="currentColor" opacity="0.22" filter="url(#glow)" />
      <path
        filter="url(#bleed)"
        fill="currentColor"
        d="M50 5 C74 5 89 28 89 52 C89 78 66 112 50 144 C34 112 11 78 11 52 C11 28 26 5 50 5 Z"
      />
    </svg>
  );
}

// the logomark blot (avatar) — an irregular ink stain caught spreading
export function Blot({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" width="100%" height="100%">
      <g filter="url(#bleed)" fill="currentColor">
        <path d="M55 9 C71 7 83 18 84 33 C96 40 95 58 85 66 C90 80 77 91 63 87 C55 97 39 95 34 85 C18 85 9 70 17 58 C6 48 11 30 27 30 C31 15 43 11 55 9 Z" />
        <circle cx="86.5" cy="74" r="2.7" />
        <circle cx="20" cy="73" r="2.1" />
      </g>
    </svg>
  );
}
