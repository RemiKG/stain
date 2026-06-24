"use client";
import { useEffect, useRef } from "react";
import type { VisualGraph } from "@/lib/engine/types";
import { renderInk } from "@/lib/ink/render";

export default function InkCanvas({ graph, reveal = true }: { graph: VisualGraph | null; reveal?: boolean }) {
  const ref = useRef<SVGSVGElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    if (!graph) {
      while (ref.current.firstChild) ref.current.removeChild(ref.current.firstChild);
      return;
    }
    renderInk(ref.current, graph, { reveal });
  }, [graph, reveal]);

  return (
    <svg
      ref={ref}
      className="canvas"
      viewBox="0 0 1390 760"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    />
  );
}
