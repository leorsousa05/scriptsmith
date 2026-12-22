import { expect, test } from "bun:test";
import { parseSteps } from "../src/steps";

const code = [
  "#!/usr/bin/env python3",
  "# step[input]: Read args | paths",
  "a",
  "    # step[weird]: Add",
  "    # stop: bad row",
  "    b",
  "# step[output]: Print",
  "c",
].join("\n");

test("markers become steps with line ranges and stops", () => {
  expect(parseSteps(code)).toEqual([
    { kind: "input", title: "Read args", note: "paths", start: 2, end: 3, stops: [] },
    { kind: "process", title: "Add", note: "", start: 4, end: 6, stops: [{ line: 6, reason: "bad row" }] },
    { kind: "output", title: "Print", note: "", start: 7, end: 8, stops: [] },
  ]);
});

test("unmarked, CRLF, trailing newline and early stop", () => {
  expect(parseSteps("echo hi\n")).toEqual([]);
  expect(parseSteps(code.replace(/\n/g, "\r\n") + "\r\n")).toEqual(parseSteps(code));
  expect(parseSteps("# stop: early\n# step[read]: R\n")[0].stops).toEqual([]);
});

test("a hostile marker line parses fast", () => {
  const pad = " ".repeat(120);
  const line = `# step[a]:${pad}|${pad}\u2028`;
  const started = performance.now();
  parseSteps(`${line}\n# stop:${pad.repeat(20)}\u2028\n`);
  expect(performance.now() - started).toBeLessThan(100);
});
