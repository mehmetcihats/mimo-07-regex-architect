"use client";

import type { AstNode } from "@/lib/types";

function label(n: AstNode): string {
  if (n.kind === "lit") return `lit "${n.ch}"`;
  if (n.kind === "any") return "any (.)";
  if (n.kind === "class") return `[${n.negate ? "^" : ""}${n.chars.length > 8 ? n.chars.slice(0, 8) + "…" : n.chars}]`;
  if (n.kind === "concat") return `concat (${n.nodes.length})`;
  if (n.kind === "alt") return "alt";
  if (n.kind === "star") return "*";
  if (n.kind === "plus") return "+";
  if (n.kind === "opt") return "?";
  return "group";
}

function children(n: AstNode): AstNode[] {
  if (n.kind === "concat") return n.nodes;
  if (n.kind === "alt") return [n.left, n.right];
  if (n.kind === "star" || n.kind === "plus" || n.kind === "opt" || n.kind === "group") return [n.child];
  return [];
}

function Tree({ node, depth = 0 }: { node: AstNode; depth?: number }): React.JSX.Element {
  const ch = children(node);
  return (
    <div className="font-mono text-xs">
      <div className="flex items-center gap-1" style={{ paddingLeft: depth * 14 }}>
        <span className="text-slate-500">{depth === 0 ? "•" : "└"}</span>
        <span className="text-teal-300">{label(node)}</span>
      </div>
      {ch.map((c, i) => (
        <Tree key={i} node={c} depth={depth + 1} />
      ))}
    </div>
  );
}

export default function AstView({ root }: { root: AstNode }) {
  return <Tree node={root} />;
}
