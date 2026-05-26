"use client";

import { useEffect, useMemo, useState } from "react";
import type { Nfa } from "@/lib/types";
import { compile, findAll, parseRegex, simulate } from "@/lib/regex";
import { load, save } from "@/lib/storage";
import AstView from "@/components/AstView";
import NfaView from "@/components/NfaView";

const STORAGE_KEY = "regex-architect-v1";

interface Persisted {
  pattern: string;
  input: string;
}

const DEFAULT: Persisted = {
  pattern: "(a|b)+c?",
  input: "abbabac",
};

const PRESETS: { label: string; pattern: string; input: string }[] = [
  { label: "alternation", pattern: "(cat|dog|fox)", input: "the dog and the fox" },
  { label: "digits", pattern: "\\d+", input: "order 42 for 7 items" },
  { label: "word", pattern: "\\w+@\\w+", input: "ping me at hi@xiao mi.com" },
  { label: "kleene", pattern: "a(bc)*d", input: "abcbcd and ad" },
];

export default function Page() {
  const [pattern, setPattern] = useState(DEFAULT.pattern);
  const [input, setInput] = useState(DEFAULT.input);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    const p = load<Persisted | null>(STORAGE_KEY, null);
    if (p) { setPattern(p.pattern); setInput(p.input); }
  }, []);

  useEffect(() => { save<Persisted>(STORAGE_KEY, { pattern, input }); }, [pattern, input]);

  const compiled = useMemo(() => {
    try {
      const ast = parseRegex(pattern);
      const nfa = compile(ast);
      return { ast, nfa, error: null as string | null };
    } catch (e) {
      return { ast: null, nfa: null, error: (e as Error).message };
    }
  }, [pattern]);

  const trace = useMemo(() => {
    if (!compiled.nfa) return null;
    return simulate(compiled.nfa, input);
  }, [compiled.nfa, input]);

  const matches = useMemo(() => {
    if (!compiled.nfa) return [];
    return findAll(compiled.nfa, input);
  }, [compiled.nfa, input]);

  const safeStep = trace ? Math.min(stepIndex, trace.steps.length - 1) : 0;
  const activeStates = trace?.steps[safeStep]?.states ?? [];

  const segments = useMemo(() => {
    const segs: { text: string; matched: boolean }[] = [];
    let cursor = 0;
    for (const m of matches) {
      if (m.start > cursor) segs.push({ text: input.slice(cursor, m.start), matched: false });
      segs.push({ text: input.slice(m.start, m.end), matched: true });
      cursor = m.end;
    }
    if (cursor < input.length) segs.push({ text: input.slice(cursor), matched: false });
    return segs;
  }, [matches, input]);

  return (
    <main className="mx-auto max-w-6xl p-6 space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-slate-100">Regex Architect</h1>
        <p className="text-sm text-slate-400">
          Hand-rolled parser → AST → Thompson NFA → simulator. Step through a match below.
        </p>
      </header>

      <section className="tool-card space-y-3">
        <label className="block text-xs text-slate-400">
          pattern
          <input
            value={pattern}
            onChange={(e) => { setPattern(e.target.value); setStepIndex(0); }}
            className="tool-input mt-1 font-mono text-base"
            spellCheck={false}
          />
        </label>
        <label className="block text-xs text-slate-400">
          test string
          <input
            value={input}
            onChange={(e) => { setInput(e.target.value); setStepIndex(0); }}
            className="tool-input mt-1 font-mono"
            spellCheck={false}
          />
        </label>
        <div className="flex gap-2 flex-wrap">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              onClick={() => { setPattern(p.pattern); setInput(p.input); setStepIndex(0); }}
              className="tool-btn-ghost"
            >
              {p.label}
            </button>
          ))}
        </div>
        {compiled.error && (
          <p className="text-rose-400 text-xs font-mono">parse error: {compiled.error}</p>
        )}
      </section>

      {!compiled.error && compiled.nfa && trace && (
        <>
          <section className="tool-card space-y-3">
            <h2 className="text-sm font-semibold text-slate-200">All matches</h2>
            <div className="font-mono text-base leading-relaxed break-words">
              {segments.map((s, i) => (
                <span key={i} className={s.matched ? "bg-teal-500/30 text-teal-200 rounded px-0.5" : "text-slate-300"}>
                  {s.text || "·"}
                </span>
              ))}
            </div>
            <p className="text-xs text-slate-500">{matches.length} non-overlapping match{matches.length === 1 ? "" : "es"}</p>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6">
            <section className="tool-card">
              <h2 className="text-sm font-semibold text-slate-200 mb-2">AST</h2>
              {compiled.ast && <AstView root={compiled.ast} />}
            </section>

            <section className="tool-card space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="text-sm font-semibold text-slate-200">NFA — step {safeStep} of {trace.steps.length - 1}</h2>
                <div className="flex gap-2">
                  <button onClick={() => setStepIndex((i) => Math.max(0, i - 1))} className="tool-btn-ghost">prev</button>
                  <button onClick={() => setStepIndex((i) => Math.min((trace.steps.length - 1), i + 1))} className="tool-btn-ghost">next</button>
                  <button onClick={() => setStepIndex(0)} className="tool-btn-ghost">reset</button>
                </div>
              </div>
              <div className="font-mono text-sm">
                <span className="text-slate-300">{trace.steps[safeStep].consumed}</span>
                <span className="text-slate-500">{input.slice(trace.steps[safeStep].consumed.length)}</span>
              </div>
              <NfaView nfa={compiled.nfa as Nfa} active={activeStates} />
              <p className="text-xs text-slate-500">
                active states: <span className="font-mono text-teal-300">{activeStates.join(", ") || "—"}</span>
              </p>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
