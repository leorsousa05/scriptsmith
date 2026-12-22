# Scriptsmith Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the web page with a dashboard that shows each script as an n8n-style workflow, plus an overview.

**Architecture:** One parser reads `# step` and `# stop` comments. The server adds its result to the existing API. A plain HTML/CSS/JS page draws HTML nodes and SVG edges.

**Tech Stack:** Bun + TypeScript, `bun test`, plain HTML/CSS/JS. No dependencies.

**Spec:** `docs/superpowers/specs/2026-12-22-scriptsmith-dashboard-design.md`

**Visual reference:** `.superpowers/brainstorm/19032-1797976667/content/dashboard-v3.html`

> **Changed during execution:** Task 3 was rebuilt in React, TypeScript and Tailwind at the user's request. The spec's Page and Parts sections are current; the Task 3 text and the dependency constraint below are history.

## Global Constraints

- No npm packages, nothing loaded from the internet, system fonts.
- `Content-Security-Policy: default-src 'self'`: no inline scripts, styles or `style` attributes; set positions through `element.style`.
- Script names, titles, notes and code go into `textContent` only.
- The existing token, Host check and name validation stay.
- Look only: no editing of code or workflow, no running scripts.
- Commits: none until the user has seen the diff and said ok. No `Co-Authored-By`. Author stays the repo's noreply address.

## Review Focus

1. CRLF file: markers still parse, titles have no `\r`.
2. A `# stop:` before the first step, or two in one step: no crash; the first is ignored, both of the second show without overlapping.
3. Very long title or 30 steps: node text is cut with an ellipsis, canvas still pans to the last node.
4. A script deleted outside the page while open: an error message, not a blank page.
5. A URL hash naming a missing script or step: the page shows the first script.

---

### Task 1: Step parser and `check` rule

**Files:** Create `src/steps.ts`, `test/steps.test.ts`. Modify `src/scripts.ts` (`checkScript`), `test/scripts.test.ts`, `test/review.test.ts`.

**Interfaces (Produces):**

```ts
export type Stop = { line: number; reason: string };   // line = the one after the comment
export type Step = { kind: "input" | "read" | "process" | "output"; title: string; note: string; start: number; end: number; stops: Stop[] };
export function parseSteps(code: string): Step[];      // 1-based lines, marker order; [] when unmarked
```

- [ ] **Step 1: Write failing tests:**

```ts
const code = ["#!/usr/bin/env python3", "# step[input]: Read args | paths", "a", "    # step[weird]: Add", "    # stop: bad row", "    b", "# step[output]: Print", "c"].join("\n");
expect(parseSteps(code)).toEqual([
  { kind: "input", title: "Read args", note: "paths", start: 2, end: 3, stops: [] },
  { kind: "process", title: "Add", note: "", start: 4, end: 6, stops: [{ line: 6, reason: "bad row" }] },
  { kind: "output", title: "Print", note: "", start: 7, end: 8, stops: [] },
]);
expect(parseSteps("echo hi\n")).toEqual([]);
expect(parseSteps(code.replace(/\n/g, "\r\n"))).toEqual(parseSteps(code));
expect(parseSteps("# stop: early\n# step[read]: R\n")[0].stops).toEqual([]);
```

  Also in `test/scripts.test.ts`: `check fails when a script has no step marker` (throws `step`), and add a marker to every script that existing tests expect to pass `check` (run them to find these).
- [ ] **Step 2:** `bun test` fails for the new tests.
- [ ] **Step 3: Implement.** Markers match at line start after optional whitespace. A trailing newline does not count as a line. In `checkScript`, test for steps after the syntax check, with the message `no step markers: add "# step[read]: Title" above each block`.
- [ ] **Step 4:** `bun test` passes.

---

### Task 2: API

**Files:** Modify `src/server.ts`, `test/server.test.ts`.

**Interfaces:**
- Consumes: `parseSteps`.
- Produces: `GET /api/scripts` items gain `steps: number`; `GET /api/scripts/:scope/:name` returns `{ code: string; steps: Step[] }`. `FILES` gains `/canvas.js`.

- [ ] **Step 1: Write failing tests:** the list item of a two-marker script has `steps: 2`, an unmarked one `0`; the detail returns the same `Step[]` as `parseSteps`; `/canvas.js` is served with the CSP header.
- [ ] **Step 2:** `bun test test/server.test.ts` fails.
- [ ] **Step 3: Implement.** A file that cannot be read gives `steps: 0` in the list and a JSON error in the detail.
- [ ] **Step 4:** Tests pass (create an empty `web/canvas.js` here).

---

### Task 3: The page

**Files:** Rewrite `web/index.html`, `web/app.js`, `web/style.css`; write `web/canvas.js`. Invoke `frontend-design` first.

**Interfaces:**
- Consumes: the API above and the existing PATCH, DELETE and promote calls, `X-Token` header.
- Produces: `canvas.js` is a plain script that defines `createCanvas(root: HTMLElement, onSelect: (id: string) => void): { draw(steps: Step[]): void; select(id: string): void; fit(): void }`. Node ids are `"2"` for a step and `"2.0"` for its first failure node; a failure node highlights its one line.

- [ ] **Step 1: Workflow view** from the mockup, on real data: script list with search; canvas; side panel with step detail, highlighted code, description form, Move to global, Delete with `confirm`. A script with no steps shows one "Whole script" node with a line saying how to get steps ("Ask Claude to add step markers to <name>").
- [ ] **Step 2: Overview view:** script count, total runs, never run; bars by run count; list of never-run or unmarked scripts with an Open button.
- [ ] **Step 3: State:** hash `#flow/<scope>/<name>/<node id>` or `#over`; the token stays in the query string; theme in `localStorage`, default from `prefers-color-scheme`.
- [ ] **Step 4: Keyboard and narrow screens:** arrows, `+`, `-`, `0` on the canvas; skip link; no sideways scroll at 390px.
- [ ] **Step 5:** `bun test` passes.

---

### Task 4: Skill, docs, browser and live check

**Files:** Modify `skills/scriptsmith/SKILL.md`, `README.md`.

- [ ] **Step 1: Skill:** add the marker syntax from the spec; rule "mark every block, add `# stop:` where the script gives up"; add markers when changing an old script or when the user asks for them. Put markers into the example script.
- [ ] **Step 2: README:** describe the two views and the markers.
- [ ] **Step 3: Browser check** with `playwright-cli` and a temp `HOME` holding: a marked script, an unmarked one, one with 15 steps and a long title, one whose step title is `<img src=x onerror=alert(1)>`. Check both views, both themes, keyboard only, 390px, edit, promote, delete, the five Review Focus cases, and no console errors. Screenshot and look at each.
- [ ] **Step 4: Live check:** in a temp project, ask Claude with `--plugin-dir` for totals from a CSV; confirm the saved script has markers and shows as a workflow.
- [ ] **Step 5:** `bun test` passes. Show the user the diff and screenshots, wait for ok before committing.
