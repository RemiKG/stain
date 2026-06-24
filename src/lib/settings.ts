import type { TraceOptions } from "./engine/types";

export interface Settings {
  depth: number; // 1-8
  direction: "out" | "in" | "both";
  taintModel: "haircut" | "poison" | "fifo";
  coSpend: boolean;
  depositReuse: boolean;
  confFloor: number; // 0.5-0.95
  model: "asi1-ultra" | "asi1" | "asi1-mini";
  showPlan: boolean;
  hopLinks: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  depth: 5,
  direction: "out",
  taintModel: "haircut",
  coSpend: true,
  depositReuse: true,
  confFloor: 0.7,
  model: "asi1",
  showPlan: true,
  hopLinks: true,
};

export function toEngineOptions(s: Settings): Partial<TraceOptions> {
  return {
    depth: s.depth,
    direction: s.direction,
    taintModel: s.taintModel,
    coSpend: s.coSpend,
    depositReuse: s.depositReuse,
    confFloor: s.confFloor,
  };
}
