export type AstNode =
  | { kind: "lit"; ch: string }
  | { kind: "any" }
  | { kind: "class"; chars: string; negate: boolean }
  | { kind: "concat"; nodes: AstNode[] }
  | { kind: "alt"; left: AstNode; right: AstNode }
  | { kind: "star"; child: AstNode }
  | { kind: "plus"; child: AstNode }
  | { kind: "opt"; child: AstNode }
  | { kind: "group"; child: AstNode };

export interface NfaState {
  id: number;
  trans: { ch: string | null; classChars?: string; classNegate?: boolean; any?: boolean; to: number }[];
  accept: boolean;
}

export interface Nfa {
  states: NfaState[];
  start: number;
  accept: number;
}
