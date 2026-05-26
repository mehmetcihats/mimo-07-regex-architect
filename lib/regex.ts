import type { AstNode, Nfa, NfaState } from "./types";

// ---------- Parser (handles a small but expressive subset) ----------
// Supports: literals, '.', '\d' '\w' '\s' '\\' '\.' etc, character classes [abc] and [^abc],
// quantifiers * + ?, grouping (), alternation |.

class Parser {
  i = 0;
  s: string;
  constructor(s: string) {
    this.s = s;
  }
  peek(): string {
    return this.s[this.i] || "";
  }
  parse(): AstNode {
    const a = this.parseAlt();
    if (this.i !== this.s.length) throw new Error(`unexpected char at ${this.i}: ${this.peek()}`);
    return a;
  }
  parseAlt(): AstNode {
    let left = this.parseConcat();
    while (this.peek() === "|") {
      this.i++;
      const right = this.parseConcat();
      left = { kind: "alt", left, right };
    }
    return left;
  }
  parseConcat(): AstNode {
    const nodes: AstNode[] = [];
    while (this.i < this.s.length && this.peek() !== "|" && this.peek() !== ")") {
      nodes.push(this.parseQuant());
    }
    if (nodes.length === 0) return { kind: "concat", nodes: [] };
    if (nodes.length === 1) return nodes[0];
    return { kind: "concat", nodes };
  }
  parseQuant(): AstNode {
    const atom = this.parseAtom();
    const c = this.peek();
    if (c === "*") { this.i++; return { kind: "star", child: atom }; }
    if (c === "+") { this.i++; return { kind: "plus", child: atom }; }
    if (c === "?") { this.i++; return { kind: "opt", child: atom }; }
    return atom;
  }
  parseAtom(): AstNode {
    const c = this.peek();
    if (c === "(") {
      this.i++;
      const inner = this.parseAlt();
      if (this.peek() !== ")") throw new Error("missing )");
      this.i++;
      return { kind: "group", child: inner };
    }
    if (c === "[") {
      this.i++;
      let negate = false;
      if (this.peek() === "^") { negate = true; this.i++; }
      let chars = "";
      while (this.i < this.s.length && this.peek() !== "]") {
        if (this.peek() === "\\" && this.i + 1 < this.s.length) {
          const next = this.s[this.i + 1];
          if (next === "d") chars += "0123456789";
          else if (next === "w") chars += "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_";
          else if (next === "s") chars += " \t\n\r";
          else chars += next;
          this.i += 2;
        } else if (this.s[this.i + 1] === "-" && this.i + 2 < this.s.length && this.s[this.i + 2] !== "]") {
          // range a-z
          const a = this.s.charCodeAt(this.i);
          const b = this.s.charCodeAt(this.i + 2);
          for (let k = a; k <= b; k++) chars += String.fromCharCode(k);
          this.i += 3;
        } else {
          chars += this.s[this.i];
          this.i++;
        }
      }
      if (this.peek() !== "]") throw new Error("missing ]");
      this.i++;
      return { kind: "class", chars, negate };
    }
    if (c === ".") {
      this.i++;
      return { kind: "any" };
    }
    if (c === "\\") {
      const next = this.s[this.i + 1];
      this.i += 2;
      if (next === "d") return { kind: "class", chars: "0123456789", negate: false };
      if (next === "w") return { kind: "class", chars: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_", negate: false };
      if (next === "s") return { kind: "class", chars: " \t\n\r", negate: false };
      if (next === "D") return { kind: "class", chars: "0123456789", negate: true };
      if (next === "W") return { kind: "class", chars: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_", negate: true };
      if (next === "S") return { kind: "class", chars: " \t\n\r", negate: true };
      return { kind: "lit", ch: next || "" };
    }
    if (!c) throw new Error("unexpected end");
    if ("|)*+?".includes(c)) throw new Error(`unexpected ${c}`);
    this.i++;
    return { kind: "lit", ch: c };
  }
}

export function parseRegex(s: string): AstNode {
  return new Parser(s).parse();
}

// ---------- Thompson NFA compilation ----------
class Builder {
  states: NfaState[] = [];
  newState(): number {
    const id = this.states.length;
    this.states.push({ id, trans: [], accept: false });
    return id;
  }
  link(from: number, to: number, ch: string | null, classChars?: string, classNegate?: boolean, any?: boolean): void {
    this.states[from].trans.push({ ch, classChars, classNegate, any, to });
  }
  build(node: AstNode): { start: number; accept: number } {
    if (node.kind === "lit") {
      const a = this.newState();
      const b = this.newState();
      this.link(a, b, node.ch);
      return { start: a, accept: b };
    }
    if (node.kind === "any") {
      const a = this.newState();
      const b = this.newState();
      this.link(a, b, null, undefined, undefined, true);
      return { start: a, accept: b };
    }
    if (node.kind === "class") {
      const a = this.newState();
      const b = this.newState();
      this.link(a, b, null, node.chars, node.negate);
      return { start: a, accept: b };
    }
    if (node.kind === "group") return this.build(node.child);
    if (node.kind === "concat") {
      if (node.nodes.length === 0) {
        const s = this.newState();
        return { start: s, accept: s };
      }
      const fragments = node.nodes.map((n) => this.build(n));
      for (let i = 0; i < fragments.length - 1; i++) {
        this.link(fragments[i].accept, fragments[i + 1].start, null);
      }
      return { start: fragments[0].start, accept: fragments[fragments.length - 1].accept };
    }
    if (node.kind === "alt") {
      const start = this.newState();
      const accept = this.newState();
      const lf = this.build(node.left);
      const rf = this.build(node.right);
      this.link(start, lf.start, null);
      this.link(start, rf.start, null);
      this.link(lf.accept, accept, null);
      this.link(rf.accept, accept, null);
      return { start, accept };
    }
    if (node.kind === "star") {
      const start = this.newState();
      const accept = this.newState();
      const inner = this.build(node.child);
      this.link(start, inner.start, null);
      this.link(start, accept, null);
      this.link(inner.accept, inner.start, null);
      this.link(inner.accept, accept, null);
      return { start, accept };
    }
    if (node.kind === "plus") {
      const start = this.newState();
      const accept = this.newState();
      const inner = this.build(node.child);
      this.link(start, inner.start, null);
      this.link(inner.accept, inner.start, null);
      this.link(inner.accept, accept, null);
      return { start, accept };
    }
    // opt
    const start = this.newState();
    const accept = this.newState();
    const inner = this.build(node.child);
    this.link(start, inner.start, null);
    this.link(start, accept, null);
    this.link(inner.accept, accept, null);
    return { start, accept };
  }
}

export function compile(node: AstNode): Nfa {
  const b = new Builder();
  const { start, accept } = b.build(node);
  b.states[accept].accept = true;
  return { states: b.states, start, accept };
}

function epsilonClosure(nfa: Nfa, ids: number[]): number[] {
  const set = new Set(ids);
  const stack = ids.slice();
  while (stack.length) {
    const id = stack.pop()!;
    for (const t of nfa.states[id].trans) {
      if (t.ch === null && !t.any && !t.classChars && !set.has(t.to)) {
        set.add(t.to);
        stack.push(t.to);
      }
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

function step(nfa: Nfa, current: number[], ch: string): number[] {
  const next = new Set<number>();
  for (const id of current) {
    for (const t of nfa.states[id].trans) {
      if (t.ch === null && !t.any && !t.classChars) continue;
      let match = false;
      if (t.any) match = true;
      else if (t.classChars !== undefined) {
        const has = t.classChars.includes(ch);
        match = t.classNegate ? !has : has;
      } else if (t.ch !== null && t.ch !== undefined) match = t.ch === ch;
      if (match) next.add(t.to);
    }
  }
  return epsilonClosure(nfa, Array.from(next));
}

export interface Trace {
  steps: { input: string; states: number[]; consumed: string }[];
  accepted: boolean;
  fullMatch: boolean;
}

export function simulate(nfa: Nfa, input: string): Trace {
  const steps: Trace["steps"] = [];
  let states = epsilonClosure(nfa, [nfa.start]);
  steps.push({ input, states, consumed: "" });
  for (let i = 0; i < input.length; i++) {
    states = step(nfa, states, input[i]);
    steps.push({ input, states, consumed: input.slice(0, i + 1) });
    if (states.length === 0) break;
  }
  const accepted = states.some((s) => nfa.states[s].accept);
  return { steps, accepted, fullMatch: accepted && (steps[steps.length - 1].consumed.length === input.length) };
}

// Find all matches by anchored simulation at every starting position.
export function findAll(nfa: Nfa, input: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  for (let i = 0; i < input.length; i++) {
    let states = epsilonClosure(nfa, [nfa.start]);
    let bestEnd = -1;
    if (states.some((s) => nfa.states[s].accept)) bestEnd = i;
    for (let j = i; j < input.length; j++) {
      states = step(nfa, states, input[j]);
      if (states.length === 0) break;
      if (states.some((s) => nfa.states[s].accept)) bestEnd = j + 1;
    }
    if (bestEnd > i) {
      out.push({ start: i, end: bestEnd });
      i = bestEnd - 1; // skip ahead, non-overlapping
    }
  }
  return out;
}
