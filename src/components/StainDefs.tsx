// The procedural-ink SVG filter defs — ported verbatim from the design package's
// stain.js so the ink physics are pixel-identical. feTurbulence + feDisplacementMap
// make real ink wick into paper fibres; this is what keeps it from looking AI.
// Injected once, globally, so every canvas + the wordmark can reference them.

const DEFS = `
<defs>
  <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .05 0"/></filter>
  <filter id="soak" x="-25%" y="-25%" width="150%" height="150%"><feTurbulence type="fractalNoise" baseFrequency="0.018 0.022" numOctaves="2" seed="7" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="4" xChannelSelector="R" yChannelSelector="G"/></filter>
  <filter id="bleed" x="-60%" y="-60%" width="220%" height="220%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.016" numOctaves="3" seed="11" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="13" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="0.35"/></filter>
  <filter id="bloom" x="-95%" y="-95%" width="290%" height="290%"><feTurbulence type="fractalNoise" baseFrequency="0.010 0.014" numOctaves="4" seed="3" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="19" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="0.5"/></filter>
  <filter id="capillary" x="-40%" y="-40%" width="180%" height="180%"><feTurbulence type="fractalNoise" baseFrequency="0.02 0.05" numOctaves="2" seed="5" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="6" xChannelSelector="R" yChannelSelector="G"/></filter>
  <filter id="wick" x="-50%" y="-50%" width="200%" height="200%"><feTurbulence type="fractalNoise" baseFrequency="0.014 0.02" numOctaves="3" seed="13" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="11" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="0.5"/></filter>
  <filter id="nib" x="-45%" y="-45%" width="190%" height="190%"><feTurbulence type="fractalNoise" baseFrequency="0.022 0.03" numOctaves="3" seed="17" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="3.4" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="0.18"/></filter>
  <filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3.2"/></filter>
  <filter id="aura" x="-130%" y="-130%" width="360%" height="360%"><feGaussianBlur stdDeviation="9"/></filter>
  <linearGradient id="taintGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D98A2B"/><stop offset=".38" stop-color="#C2541E"/><stop offset=".72" stop-color="#9E2017"/><stop offset="1" stop-color="#771410"/></linearGradient>
  <radialGradient id="taintBlot" cx=".42" cy=".4" r=".72"><stop offset="0" stop-color="#E3982F"/><stop offset=".42" stop-color="#C2541E"/><stop offset=".78" stop-color="#8E1B14"/><stop offset="1" stop-color="#5E110D"/></radialGradient>
  <radialGradient id="cleanBlot" cx=".4" cy=".38" r=".72"><stop offset="0" stop-color="#3A362B"/><stop offset="1" stop-color="#221F18"/></radialGradient>
  <radialGradient id="hazardHalo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#C7E03A" stop-opacity=".6"/><stop offset=".55" stop-color="#C7E03A" stop-opacity=".16"/><stop offset="1" stop-color="#C7E03A" stop-opacity="0"/></radialGradient>
  <radialGradient id="soakHalo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient>
</defs>`;

export default function StainDefs() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      style={{ position: "absolute", width: 0, height: 0 }}
      dangerouslySetInnerHTML={{ __html: DEFS }}
    />
  );
}
