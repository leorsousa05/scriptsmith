# Scriptsmith dashboard: design

Replaces the web page described in `2026-12-22-scriptsmith-design.md`. Everything else there stands.

## Intent

The user wants to see what each saved script does in a visual way, like n8n, in a dashboard that looks professional. Reading code alone is not enough.

## Goals

- Show each script as a workflow of connected nodes. Selecting a node shows its lines of code.
- An overview of all scripts: what is used, what is not, what has no steps.
- Keep what the page does today: search, read, edit description, delete, move to global.
- One visual identity, light and dark.

## Non-goals

- Editing the workflow or code, or running scripts.
- Run history, charts over time, or per-step run results.
- Showing real control flow. Nodes follow the order of the markers; loops are not drawn.

## Anti-goals

- A diagram that claims something the code does not do on its face.
- Anything loaded from the internet, or packages a plugin user has to install.

## Approaches

| Where nodes come from | Trade-off |
|---|---|
| **Step comments in the code (chosen)** | Plain words, stays with the code when lines move. Claude must write them; old scripts have none. |
| Step list in the header with line numbers | Tidy, but numbers go wrong after any edit. |
| Parsing the code | Covers old scripts, but nodes are technical and shell scripts parse badly. |

## Step markers

```python
# step[input]: Read arguments | CSV file paths
...
# step[read]: Read rows | one file at a time
...
# step[process]: Add amounts | grouped by status
# stop: bad amount or missing column
...
# step[output]: Print table
```

- `# step[<kind>]: <title> | <note>`; the note is optional. Kinds: `input`, `read`, `process`, `output`. An unknown kind shows as `process`.
- A step covers the lines from its marker to the next step marker or the end of the file. Markers may be indented.
- `# stop: <reason>` inside a step adds a failure node under it, pointing at the line after the comment.
- A script with no markers shows one node, "Whole script".
- `scriptsmith check` fails when a script has no step marker. The template stays without markers, so Claude has to write them.
- The skill tells Claude to mark every block, and to add markers to an old script when it next changes it.

## Page

Changed after the first build was seen as too plain: a dashboard with a dark sidebar, in React, TypeScript and Tailwind.

- **Sidebar:** Overview, Scripts, a list of scripts by scope, theme.
- **Overview:** script count, runs, never run, share with steps marked; runs per script; last run; scripts needing attention.
- **Scripts:** searchable, filterable, sortable table.
- **Script page:** n8n-style workflow (React Flow) on top; highlighted code and details (step, description, usage, file) below; move to global and delete in the header.
- **Routes:** `#overview`, `#scripts`, `#script/<scope>/<name>/<node>`. Theme follows the system until toggled, then is kept in a cookie because the port changes each launch.
- Delete asks for confirmation. Empty, loading and error states say what to do. System fonts. No sideways scroll at 390px.

## Parts

- `src/steps.ts`: `parseSteps(code)`, the only place that reads markers.
- `src/server.ts`: script detail returns `steps` with the code; the list returns a step count; serves `web/dist`.
- `web/src/`: `pages/`, `components/`, `lib/`. `build.ts` writes `web/dist`, which is committed.
- `src/scripts.ts` (`check`), `skills/scriptsmith/SKILL.md`, `README.md`.
- Dev packages: react, react-dom, @xyflow/react, lucide-react, tailwindcss, typescript.

## Constraints

- The page keeps `Content-Security-Policy: default-src 'self'`: no inline scripts or style elements.
- Script names, titles, notes and code are untrusted: rendered as text only, never as HTML.
- The existing token, Host check and name validation stay.

## Checks

`bun test` for the marker parser (no markers, indented, unknown kind, stop, a marker-like line inside a string), the `check` rule and the API. In a browser: both views, both themes, keyboard only, 390px width, a script whose title contains HTML, and one with 15 steps.

## Left to the builder

Exact spacing, node sizes, icons, and file split in `web/`.
