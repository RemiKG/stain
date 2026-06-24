// Ink canvas renderer — turns a forensic VisualGraph into organic ink on the
// ledger sheet. Ported from the design package's canvas.js so the look is
// identical: clean value = crisp neutral ink; taint = amber→crimson
// chromatography bloom; sanctioned sink = toxic-chartreuse hazard halo.
// Deterministic (seeded). Adds a left-to-right staggered reveal so the stain
// visibly "spreads" as the trace completes.

import type { VisualGraph, VisualNode } from "../engine/types";

const SVGNS = "http://www.w3.org/2000/svg";

function el(n: string, a?: Record<string, string | number>): SVGElement {
  const e = document.createElementNS(SVGNS, n);
  for (const k in a || {}) e.setAttribute(k, String(a![k]));
  return e;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// organic closed blob (Catmull-Rom through a seeded-jittered ring)
function blob(cx: number, cy: number, r: number, seed: number, irr = 0.16, pts = 16): string {
  const rnd = rng(seed);
  const P: [number, number][] = [];
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const rr = r * (1 - irr + rnd() * irr * 2);
    P.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
  for (let i = 0; i < pts; i++) {
    const p0 = P[(i - 1 + pts) % pts];
    const p1 = P[i];
    const p2 = P[(i + 1) % pts];
    const p3 = P[(i + 2) % pts];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + "Z";
}

function chan(a: { x: number; y: number }, b: { x: number; y: number }, bow: number, seed: number): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const sgn = rng(seed)() > 0.5 ? 1 : -1;
  const cx = mx + nx * bow * len * sgn;
  const cy = my + ny * bow * len * sgn;
  return `M${a.x} ${a.y} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`;
}

function label(
  g: SVGElement,
  x: number,
  y: number,
  text: string,
  sub: string | undefined,
  anchor: "start" | "mid" | "end",
  onDark: boolean
) {
  const pad = 8;
  const ch = 7.2;
  const w = Math.max(text.length, (sub || "").length) * ch + pad * 2;
  const h = sub ? 34 : 21;
  const lx = anchor === "end" ? x - w : anchor === "mid" ? x - w / 2 : x;
  const chip = el("rect", {
    x: lx.toFixed(1),
    y: (y - 15).toFixed(1),
    width: w.toFixed(1),
    height: h,
    rx: 5,
    fill: onDark ? "rgba(20,18,12,.55)" : "rgba(243,239,228,.82)",
    stroke: onDark ? "rgba(233,226,212,.10)" : "rgba(33,30,23,.10)",
  });
  g.appendChild(chip);
  const t = el("text", {
    x: (lx + pad).toFixed(1),
    y: (y - 1).toFixed(1),
    "font-family": "'IBM Plex Mono',monospace",
    "font-size": 12.5,
    "font-weight": 600,
    fill: onDark ? "#E9E2D4" : "#211E17",
  });
  t.textContent = text;
  g.appendChild(t);
  if (sub) {
    const s = el("text", {
      x: (lx + pad).toFixed(1),
      y: (y + 14).toFixed(1),
      "font-family": "'IBM Plex Mono',monospace",
      "font-size": 10.5,
      fill: onDark ? "#9a937f" : "#6E6655",
    });
    s.textContent = sub;
    g.appendChild(s);
  }
}

const KIND: Record<string, { grad?: string; flt: string; fill?: string }> = {
  source: { grad: "url(#taintBlot)", flt: "url(#bloom)" },
  taint: { grad: "url(#taintBlot)", flt: "url(#bloom)" },
  clean: { grad: "url(#cleanBlot)", flt: "url(#bleed)" },
  benign: { fill: "rgba(70,66,53,.30)", flt: "url(#bleed)" },
  mixer: { grad: "url(#cleanBlot)", flt: "url(#bleed)" },
  sink: { grad: "url(#taintBlot)", flt: "url(#bloom)" },
};

export function renderInk(svg: SVGSVGElement, graph: VisualGraph, opts: { reveal?: boolean } = {}) {
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  const reveal = opts.reveal ?? true;

  const N: Record<string, VisualNode> = {};
  graph.nodes.forEach((n) => (N[n.id] = n));

  const gClusters = el("g", {});
  const gChanClean = el("g", { filter: "url(#capillary)", "stroke-linecap": "round", fill: "none" });
  const gChanTaint = el("g", { filter: "url(#wick)", "stroke-linecap": "round", fill: "none" });
  const gAura = el("g", { filter: "url(#aura)" });
  const gBenign = el("g", { filter: "url(#bleed)" });
  const gClean = el("g", { filter: "url(#bleed)" });
  const gTaint = el("g", { filter: "url(#bloom)" });
  const gHalo = el("g", {});
  const gLabels = el("g", {});
  [gClusters, gChanClean, gChanTaint, gAura, gHalo, gBenign, gClean, gTaint, gLabels].forEach((g) => svg.appendChild(g));

  // reveal stagger keyed on x (left → right), so the stain races down the chain
  const xs = graph.nodes.map((n) => n.x);
  const minX = Math.min(...xs, 0);
  const maxX = Math.max(...xs, 1390);
  const delayFor = (x: number) => (reveal ? ((x - minX) / (maxX - minX || 1)) * 1.1 : 0);
  const animate = (node: SVGElement, x: number, dur = 0.7) => {
    if (!reveal) return;
    node.setAttribute(
      "style",
      `opacity:0;animation:inkIn ${dur}s ease forwards;animation-delay:${delayFor(x).toFixed(2)}s`
    );
  };

  // cluster membranes
  (graph.clusters || []).forEach((c, i) => {
    const ns = c.members.map((id) => N[id]).filter(Boolean);
    if (!ns.length) return;
    const cx = ns.reduce((s, n) => s + n.x, 0) / ns.length;
    const cy = ns.reduce((s, n) => s + n.y, 0) / ns.length;
    const rr = Math.max(...ns.map((n) => Math.hypot(n.x - cx, n.y - cy) + n.r)) + 22;
    gClusters.appendChild(
      el("path", {
        d: blob(cx, cy, rr, 900 + i, 0.1, 18),
        fill: c.taint ? "rgba(190,82,31,.07)" : "rgba(120,108,86,.08)",
        stroke: c.taint ? "rgba(158,32,23,.40)" : "rgba(33,30,23,.22)",
        "stroke-width": 1.5,
        "stroke-dasharray": "2 7",
      })
    );
    if (c.label) label(gLabels, cx, cy - rr - 2, c.label, c.sub, "mid", false);
  });

  // edges
  graph.edges.forEach((e, i) => {
    const a = N[e.from];
    const b = N[e.to];
    if (!a || !b) return;
    const d = chan(a, b, e.bow ?? 0.16, 100 + i);
    if (e.taint) {
      const p = el("path", { d, stroke: "url(#taintGrad)", "stroke-width": e.w ?? 5, opacity: e.op ?? 0.95 });
      animate(p, Math.max(a.x, b.x), 0.6);
      gChanTaint.appendChild(p);
    } else {
      gChanClean.appendChild(el("path", { d, stroke: "#2B2820", "stroke-width": e.w ?? 2.4, opacity: e.op ?? 0.34 }));
    }
  });

  // blots
  graph.nodes.forEach((n, i) => {
    const k = KIND[n.kind] || KIND.clean;
    const path = blob(n.x, n.y, n.r, 7 + i * 13, n.kind === "source" ? 0.22 : 0.17, 16);
    if ((n.kind === "source" || n.kind === "taint" || n.kind === "sink") && n.r >= 16) {
      gAura.appendChild(
        el("path", {
          d: blob(n.x, n.y, n.r * 1.6, 5000 + i * 7, 0.26, 14),
          fill: "url(#taintBlot)",
          opacity: n.kind === "source" ? 0.26 : 0.2,
        })
      );
    }
    let blotEl: SVGElement;
    if (n.kind === "benign") {
      blotEl = el("path", { d: path, fill: k.fill! });
      gBenign.appendChild(blotEl);
    } else if (n.kind === "taint" || n.kind === "source" || n.kind === "sink") {
      blotEl = el("path", { d: path, fill: k.grad! });
      animate(blotEl, n.x, 0.7);
      gTaint.appendChild(blotEl);
    } else {
      blotEl = el("path", { d: path, fill: k.grad! });
      gClean.appendChild(blotEl);
    }

    if (n.kind === "sink") {
      const ring = el("circle", { cx: n.x, cy: n.y, r: n.r + 10, fill: "none", stroke: "#C7E03A", "stroke-width": 2.5, opacity: 0.85 });
      ring.setAttribute("class", "halo-ring");
      gHalo.appendChild(el("circle", { cx: n.x, cy: n.y, r: n.r * 2.6, fill: "url(#hazardHalo)" }));
      gHalo.appendChild(ring);
      gHalo.appendChild(el("circle", { cx: n.x, cy: n.y, r: n.r + 18, fill: "none", stroke: "#C7E03A", "stroke-width": 1, opacity: 0.4 }));
    }
  });

  // labels last (legible on top)
  graph.nodes.forEach((n) => {
    if (!n.label) return;
    const anchor = n.lanchor || "start";
    const lx = anchor === "end" ? n.x - n.r - 10 : anchor === "mid" ? n.x : n.x + n.r + 12;
    const ly = n.ly != null ? n.ly : n.y + 4;
    label(gLabels, lx, ly, n.label, n.sub, anchor, false);
  });
}
