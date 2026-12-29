// Made-up scripts for the public demo. Steps and sizes come from the same code the real page uses.
import { codeTokens, parseSteps } from "../../src/steps";

const script = (name: string, description: string, scope: "project" | "global", body: string[], extra: object) => {
  const code = ["#!/usr/bin/env python3", "# ---", `# name: ${name}`, `# description: ${description}`, `# usage: ${name}.py <file>`, "# ---", ...body, ""].join("\n");
  const steps = parseSteps(code);
  return {
    item: {
      name, description, scope, path: `${scope === "global" ? "/home/you" : "/home/you/shop"}/.claude/scripts/${name}.py`, usage: `${name}.py <file>`, replaces: "",
      failures: 0, broken: false, lastError: "", steps: steps.length, tokens: codeTokens(code), ...extra,
    },
    detail: { code, steps },
  };
};

const scripts = [
  script("total-by-status", "Total amount and row count per status in an orders CSV", "project", [
    "import collections, csv, sys", "",
    "# step[input]: Read arguments | one or more CSV files", "files = sys.argv[1:]",
    "# step[read]: Read rows | one file at a time", "# stop: a column is missing",
    "rows = [row for name in files for row in csv.DictReader(open(name))]",
    "# step[process]: Add up | total and count per status", "totals, counts = collections.Counter(), collections.Counter()",
    "for row in rows:", '    totals[row["status"]] += float(row["amount"])', '    counts[row["status"]] += 1',
    "# step[output]: Print table | total and count per status", "for status, total in totals.most_common():", "    print(status, counts[status], total)",
  ], { count: 41, rhythm: 7 }),
  script("count-log-errors", "Count error codes in a service's JSONL log", "project", [
    "import collections, json, pathlib, sys", "",
    "# step[input]: Read arguments | service name", "service = sys.argv[1]",
    "# step[read]: Read the log | one JSON object per line", "# stop: no log for that service",
    'lines = pathlib.Path("logs", f"{service}.jsonl").read_text().splitlines()',
    "# step[output]: Print counts | errors by code",
    'print(collections.Counter(e["code"] for e in map(json.loads, lines) if e["level"] == "error"))',
  ], { count: 23, rhythm: 5 }),
  script("release-notes", "Group commits since the last tag by type", "global", [
    "import subprocess", "",
    "# step[read]: Read commits | since the last tag",
    'log = subprocess.check_output(["git", "log", "--format=%s"], text=True)',
    "# step[output]: Print notes | features first", 'print("\\n".join(sorted(log.splitlines())))',
  ], { count: 6, rhythm: 2, failures: 1, broken: true, lastError: "fatal: not a git repository" }),
];

export const demo = {
  scripts: scripts.map(({ item }) => item),
  details: Object.fromEntries(scripts.map(({ item, detail }) => [`${item.scope}/${item.name}`, detail])),
  playbooks: [{
    name: "release", description: "Use when the user asks to release a version.",
    steps: [
      { kind: "script", title: "Run the tests", note: "ci-local" },
      { kind: "judge", title: "Write the changelog", note: "from the commits since the last tag" },
      { kind: "stop", title: "Ask before publishing", note: "show the diff" },
    ],
  }],
  projects: [{
    root: "/home/you/blog",
    scripts: [{ name: "check-links", description: "Find broken links in the built site", scope: "project", path: "/home/you/blog/.claude/scripts/check-links.py", count: 9, lastRun: null, broken: false }],
  }],
};
