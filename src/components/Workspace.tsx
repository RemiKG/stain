"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Topbar, { type TraceLabel } from "./Topbar";
import Landing from "./Landing";
import Counters from "./Counters";
import InkCanvas from "./InkCanvas";
import VerdictCard from "./VerdictCard";
import ResultNote from "./ResultNote";
import CaseFileDrawer from "./CaseFileDrawer";
import SettingsDrawer from "./SettingsDrawer";
import AgentMesh from "./AgentMesh";
import { streamTrace } from "@/lib/sse";
import { DEFAULT_SETTINGS, toEngineOptions, type Settings } from "@/lib/settings";
import { PRESETS, ETHERSCAN_TX, ETHERSCAN_ADDR } from "@/lib/engine/constants";
import { truncAddr, truncHash } from "@/lib/engine/format";
import type {
  CaseFile,
  CoordinationPlan,
  TraceCounters,
  TraceEvent,
  TraceInput,
  TraceResult,
  TrailHop,
  VisualGraph,
} from "@/lib/engine/types";

type Phase = "landing" | "tracing" | "done";

export default function Workspace() {
  const [phase, setPhase] = useState<Phase>("landing");
  const [busy, setBusy] = useState(false);
  const [landingErr, setLandingErr] = useState<string | null>(null);
  const [failMsg, setFailMsg] = useState<string | null>(null);

  const [traceInput, setTraceInput] = useState<TraceInput | null>(null);
  const [visual, setVisual] = useState<VisualGraph | null>(null);
  const [counters, setCounters] = useState<Partial<TraceCounters>>({});
  const [statusLine, setStatusLine] = useState("");
  const [caseFile, setCaseFile] = useState<CaseFile | null>(null);
  const [trail, setTrail] = useState<TrailHop[]>([]);
  const [plan, setPlan] = useState<CoordinationPlan | null>(null);
  const [result, setResult] = useState<TraceResult | null>(null);
  const [narrating, setNarrating] = useState(false);

  const [caseOpen, setCaseOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [meshOpen, setMeshOpen] = useState(false);

  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [health, setHealth] = useState<{ asi: boolean; asiModel: string; dataSource: string }>({
    asi: false,
    asiModel: "asi1",
    dataSource: "Blockscout (keyless)",
  });
  const [ofac, setOfac] = useState<{ count: number; source: string; syncedAt: string; live: boolean } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const startRef = useRef<(raw: string) => void>(() => {});

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((h) => setHealth({ asi: !!h.asi, asiModel: h.asiModel || "asi1", dataSource: h.dataSource || "Blockscout (keyless)" }))
      .catch(() => {});
    fetch("/api/ofac")
      .then((r) => r.json())
      .then((o) => setOfac(o))
      .catch(() => {});
    // shareable link: a stranger opening /?q=<input> gets the same live trace
    const q = new URLSearchParams(window.location.search).get("q");
    if (q && q.trim()) startRef.current(q.trim());
    return () => abortRef.current?.abort();
  }, []);

  const patchSettings = useCallback((p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p })), []);

  const onEvent = useCallback((e: TraceEvent) => {
    switch (e.phase) {
      case "seed":
        setTraceInput(e.input);
        break;
      case "plan":
        setPlan(e.plan);
        break;
      case "ingest":
        setCounters((c) => ({ ...c, ...e.counters }));
        if (e.statusLine) setStatusLine(e.statusLine);
        if (e.visual) setVisual(e.visual);
        break;
      case "collapse":
        setCounters((c) => ({ ...c, ...e.counters }));
        if (e.statusLine) setStatusLine(e.statusLine);
        break;
      case "bloom":
        setVisual(e.visual);
        setCounters(e.counters);
        setStatusLine(e.statusLine);
        setCaseFile(e.caseFile);
        setTrail(e.trail);
        setPlan(e.plan);
        setPhase("done");
        setBusy(false);
        // a sink-bearing verdict is still awaiting the ASI prose upgrade
        setNarrating(e.caseFile.kind !== "clean");
        break;
      case "verdict":
        setResult(e.result);
        setCaseFile(e.result.caseFile);
        setTrail(e.result.trail);
        setPlan(e.result.plan);
        setCounters(e.result.counters);
        setStatusLine((s) => s);
        setNarrating(false);
        setBusy(false);
        setPhase("done");
        break;
      case "error":
        setBusy(false);
        setNarrating(false);
        if (e.kind === "invalid") {
          setPhase("landing");
          setLandingErr(e.message);
        } else {
          setPhase("done");
          setFailMsg(e.message);
        }
        break;
    }
  }, []);

