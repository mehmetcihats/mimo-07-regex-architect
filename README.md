# 07 — Regex Architect

A regex engine written from scratch with a parser, AST view, NFA visualization, and a
step-through simulator. Type a pattern, type a test string, and watch the active state set
move through the NFA one input character at a time.

## What's interesting

- **Recursive-descent parser** in `lib/regex.ts` for a meaningful subset:
  literals, escapes (`\d \w \s` and their negations), `.`, character classes `[abc]`, ranges,
  alternation `|`, grouping `()`, and the quantifiers `* + ?`.
- **Thompson NFA construction** with explicit ε transitions. Each AST node compiles to a
  `{start, accept}` fragment that is then linked together.
- **Subset-style simulation** with epsilon-closure on every step — the visualizer highlights
  the entire active state set, not just one path.
- **Layered NFA layout** computed from BFS distance from the start state, rendered in pure SVG
  with curved edges and an arrow marker.
- **Find-all matcher** scans the input for non-overlapping matches and highlights them inline.
