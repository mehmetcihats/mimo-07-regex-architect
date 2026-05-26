"use client";

import type { Nfa } from "@/lib/types";

interface Props {
  nfa: Nfa;
  active: number[];
}

export default function NfaView({ nfa, active }: Props) {
  // Layered layout: BFS distance from start
  const dist: Record<number, number> = {};
  const queue: number[] = [nfa.start];
  dist[nfa.start] = 0;
  while (queue.length) {
    const id = queue.shift()!;
    for (const t of nfa.states[id].trans) {
      if (dist[t.to] === undefined) {
        dist[t.to] = dist[id] + 1;
        queue.push(t.to);
      }
    }
  }
  // unreachable states
  for (const s of nfa.states) if (dist[s.id] === undefined) dist[s.id] = 0;

  // group by distance
  const layers: number[][] = [];
  for (const s of nfa.states) {
    const d = dist[s.id];
    if (!layers[d]) layers[d] = [];
    layers[d].push(s.id);
  }

  const W = Math.max(420, layers.length * 90);
  const H = Math.max(160, Math.max(...layers.map((l) => l.length)) * 50);
  const positions: Record<number, { x: number; y: number }> = {};
  layers.forEach((layer, d) => {
    const x = 30 + d * ((W - 60) / Math.max(1, layers.length - 1));
    layer.forEach((id, i) => {
      const y = 30 + i * ((H - 60) / Math.max(1, layer.length));
      positions[id] = { x, y };
    });
  });

  const activeSet = new Set(active);

  const labelEdge = (t: { ch: string | null; classChars?: string; classNegate?: boolean; any?: boolean }): string => {
    if (t.any) return ".";
    if (t.classChars) return `[${t.classNegate ? "^" : ""}${t.classChars.length > 4 ? t.classChars.slice(0, 4) + "…" : t.classChars}]`;
    if (t.ch === null) return "ε";
    return JSON.stringify(t.ch);
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#475569" />
        </marker>
      </defs>
      {nfa.states.map((s) =>
        s.trans.map((t, i) => {
          const a = positions[s.id];
          const b = positions[t.to];
          if (!a || !b) return null;
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2 - 12;
          return (
            <g key={`${s.id}-${i}`}>
              <path
                d={`M ${a.x + 14} ${a.y} Q ${mx} ${my}, ${b.x - 14} ${b.y}`}
                fill="none"
                stroke={t.ch === null && !t.any && !t.classChars ? "#475569" : "#94a3b8"}
                strokeDasharray={t.ch === null && !t.any && !t.classChars ? "3 3" : undefined}
                markerEnd="url(#arr)"
              />
              <text x={mx} y={my} textAnchor="middle" fontSize={10} fill="#cbd5e1">
                {labelEdge(t)}
              </text>
            </g>
          );
        })
      )}
      {nfa.states.map((s) => {
        const p = positions[s.id];
        if (!p) return null;
        const isActive = activeSet.has(s.id);
        return (
          <g key={s.id}>
            {s.accept && <circle cx={p.x} cy={p.y} r={18} fill="none" stroke="#14b8a6" strokeWidth={1} />}
            <circle
              cx={p.x}
              cy={p.y}
              r={14}
              fill={isActive ? "#14b8a6" : s.id === 0 ? "#1e293b" : "#0f172a"}
              stroke={isActive ? "#2dd4bf" : "#334155"}
              strokeWidth={2}
            />
            <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize={11} fill="#e2e8f0">
              {s.id}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
